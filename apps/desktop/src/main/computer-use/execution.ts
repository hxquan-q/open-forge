// Copyright The Open Forge contributors.

import {
	type ComputerUseActionSent,
	ComputerUseInputError,
	type ComputerUseRequest,
	readComputerUseInput,
} from "@vetta/coding-agent/function-extensions";
import type { RuntimeToolResult } from "@vetta/runtime-core/kernel";
import type { ComputerBackend, ComputerDisplay } from "./contracts.js";

export type TurnOwner = Pick<ComputerUseRequest, "sessionId" | "turnId">;
export type DesktopStatus = "operating" | "waiting" | "interrupted" | "stopping" | "released" | "unconfirmed";
export interface DesktopStatusEvent {
	readonly owner: TurnOwner;
	readonly status: DesktopStatus;
	readonly reason?: string;
}
export interface ComputerUseProgress {
	readonly completed: number;
	readonly total: number;
}
export interface ComputerUseFailureOptions {
	readonly guidance?: string;
	readonly actionSent?: ComputerUseActionSent;
	readonly progress?: ComputerUseProgress;
}
type Input = ComputerUseRequest["input"];
const inputYieldMs = 30_000;
const readOnly = (input: Input) =>
	input.action === "observe" || input.action === "snapshot" || input.action === "list_windows";
const NO_SEND_CODES = new Set([
	"screenshot_expired",
	"stale_reference",
	"stale_target",
	"uia_pattern_unavailable",
	"uia_unavailable",
	"no_safe_keyboard_target",
	"unsafe_keyboard_shortcut",
	"coordinates_out_of_range",
	"invalid_scroll_amount",
	"invalid_input",
	"capture_unavailable",
	"focus_failed",
	"no_external_window",
	"shell_surface_unavailable",
	"window_access_denied",
	"unauthorized",
	"busy",
	"cancelled",
	"incomplete_locator",
	"conflicting_locators",
	"unexpected_field",
	"missing_field",
	"invalid_field_value",
]);
const recoveryHints: Readonly<Record<string, string>> = {
	screenshot_expired:
		"The screenshot is no longer safe to use. Get a fresh observation before choosing a point; no input was sent.",
	no_safe_keyboard_target:
		"No confirmed external keyboard focus. Observe the intended control again for a fresh keyboardTarget; do not guess or change windows automatically. No input was sent.",
	unsafe_keyboard_shortcut:
		"Global window-management shortcuts are not allowed by policy and no input was sent. Act on an explicit desktop, taskbar, element, or point target instead.",
	uia_unavailable:
		"This accessibility tree is unavailable. Use element tools with a fresh snapshot, or observe and use point tools if this model receives images; otherwise report the limitation.",
	uia_pattern_unavailable:
		"This control does not support the requested UIA action; no action was sent. Get a fresh observation and use point tools only if the selected model receives images; never guess coordinates, and otherwise report the limitation.",
	action_outcome_unknown:
		"The action may have taken effect. Observe the target again before any further input; do not repeat the input, switch execution methods, or substitute another action automatically.",
	capture_unavailable:
		"No screenshot is available. Use computer_snapshot (UIA) or report the limitation; there is no screenshot file to open and no input was sent.",
	input_yield_recalled: "The user recalled Vetta. No further input will be sent in this turn.",
	input_yield_expired: "The temporary input yield expired. No further input will be sent in this turn.",
	input_yield_target_changed: "The confirmed input target changed. No further input will be sent in this turn.",
	status_unavailable: "The desktop status bar could not open. No input was sent.",
	coordinates_out_of_range:
		"The point is outside the observed screenshot. Observe again for a fresh screenshot and use x/y inside its reported size; no input was sent.",
	invalid_scroll_amount: "amount must be a non-zero integer between -120 and 120; no input was sent.",
	stale_reference:
		"The element, snapshot, or window reference is stale. Observe the target again before acting; no input was sent.",
	stale_target: "The window instance changed or is gone. List and observe windows again; no input was sent.",
	invalid_input: "The input was rejected during validation before any desktop input was sent.",
	incomplete_locator:
		"Provide one complete locator: snapshotId and element for an element tool, or revision, x and y for a point tool. No input was sent.",
	conflicting_locators:
		"Use only one locator. Element tools take snapshotId and element; point tools take revision, x, y. Do not mix them. No input was sent.",
	unexpected_field: "Remove fields that the selected computer use tool does not declare. No input was sent.",
	missing_field:
		"Provide every required field; physical keyboard tools require target from a fresh observation. No input was sent.",
	invalid_field_value: "Check field types and ranges on the selected tool. No input was sent.",
	unauthorized: "This turn is no longer authorized to control the desktop. No input was sent.",
	cancelled:
		"The operation was cancelled. If an action had already been dispatched, its outcome may be unknown; observe before any further input.",
	busy: "Another computer use action is still running or stopping. Wait for it before acting.",
	focus_failed: "Windows did not bring the requested window to the foreground. No input was sent.",
	no_external_window: "No external foreground window is available to observe. No input was sent.",
	shell_surface_unavailable: "The requested Windows shell surface is unavailable. No input was sent.",
	window_access_denied: "Windows access to the target window or process was denied. No input was sent.",
	backend_failed: "The desktop backend failed before any input was sent. Report the limitation instead of retrying.",
	backend_not_bundled: "The bundled desktop backend is missing. This feature is unavailable.",
	backend_integrity_failed: "The bundled desktop backend failed integrity verification. This feature is unavailable.",
	stop_failed: "Desktop control could not be confirmed stopped. No further input will be sent in this turn.",
	input_release_failed:
		"Some injected input may not have been released. Stop and report the limitation; do not send more input.",
	unsupported_platform: "Computer use is only available on Windows x64.",
};

export function computerUseFailure(code: string, options: ComputerUseFailureOptions = {}): RuntimeToolResult {
	const guidance = options.guidance ?? (Object.hasOwn(recoveryHints, code) ? recoveryHints[code] : undefined);
	const actionSent = options.actionSent ?? (code === "action_outcome_unknown" ? "unknown" : "no");
	const progress = options.progress;
	return {
		isError: true,
		content: [
			{
				type: "text",
				text: JSON.stringify({
					ok: false,
					code,
					actionSent,
					...(progress ? { progress } : {}),
					...(guidance ? { guidance } : {}),
				}),
			},
		],
		details: {
			code,
			actionSent,
			...(progress ? { progress } : {}),
		},
	};
}

/** Holds the shared desktop until the owning turn unwinds, not just during individual tool calls. */
export class ComputerUseExecution {
	private owner?: TurnOwner;
	private active?: { readonly abort: AbortController; readonly result: Promise<RuntimeToolResult> };
	private release?: Promise<void>;
	private closing = false;
	private unsafe = false;
	private halted?: string;
	private yielded = false;
	private inputYield?: { readonly target: string; readonly close: () => void };

	constructor(
		private readonly backend: ComputerBackend,
		private readonly display: Pick<ComputerDisplay, "exclude" | "yield">,
		private readonly report?: (event: DesktopStatusEvent) => void,
		private readonly prepareStatus?: () => Promise<boolean>,
	) {}

	get stopUnconfirmed(): boolean {
		return this.unsafe;
	}

	execute(request: ComputerUseRequest, signal: AbortSignal): Promise<RuntimeToolResult> {
		if (signal.aborted) return Promise.resolve(computerUseFailure("cancelled", { actionSent: "no" }));
		if (this.closing || this.unsafe) return Promise.resolve(computerUseFailure("stop_failed"));
		if (this.release || this.active || (this.owner && !this.owns(request)))
			return Promise.resolve(computerUseFailure("busy"));
		let input: Input;
		try {
			input = readComputerUseInput(request.input);
		} catch (error) {
			if (this.inputYield) this.revokeYield("invalid_input");
			if (error instanceof ComputerUseInputError) {
				return Promise.resolve(
					computerUseFailure(error.code, {
						guidance: error.message,
						actionSent: "no",
					}),
				);
			}
			return Promise.resolve(computerUseFailure("invalid_input"));
		}
		if (this.halted && !readOnly(input)) return Promise.resolve(computerUseFailure(this.halted));
		this.owner ??= { sessionId: request.sessionId, turnId: request.turnId };
		const abort = new AbortController();
		const actionSignal = AbortSignal.any([signal, abort.signal]);
		if (!this.halted) this.publish("operating");
		const result = this.perform(input, actionSignal)
			.then((receipt) => (this.unsafe ? computerUseFailure("stop_failed") : receipt))
			.finally(() => {
				this.active = undefined;
				if (this.unsafe) this.publish("unconfirmed");
				else if (!this.release && !this.halted) this.publish("waiting");
			});
		this.active = { abort, result };
		return result;
	}

	endTurn(identity: TurnOwner): Promise<void> {
		if (!this.owns(identity)) return Promise.resolve();
		if (this.release) return this.release;
		this.release = Promise.resolve()
			.then(() => this.releaseTurn())
			.catch(() => {
				this.unsafe = true;
				this.closeYield();
			})
			.finally(() => {
				this.publish(this.unsafe ? "unconfirmed" : "released");
				this.owner = undefined;
				this.release = undefined;
				this.halted = undefined;
				this.yielded = false;
			});
		this.active?.abort.abort();
		if (!this.unsafe) this.publish("stopping");
		return this.release;
	}

	/** Must be called before yielding to the runtime cancellation request. */
	stop(identity: TurnOwner, cancel: () => void): boolean {
		if (!this.owns(identity) || this.release || this.unsafe) return false;
		void this.endTurn(identity);
		cancel();
		return true;
	}

	async dispose(): Promise<void> {
		this.closing = true;
		if (this.owner) await this.endTurn(this.owner);
		await this.backend.dispose();
	}

	private owns(identity: TurnOwner): boolean {
		return this.owner?.sessionId === identity.sessionId && this.owner.turnId === identity.turnId;
	}

	private async releaseTurn(): Promise<void> {
		await this.active?.result;
		if (!this.unsafe) await this.confirmStop();
		this.closeYield();
	}

	private async confirmStop(): Promise<boolean> {
		try {
			await this.backend.interrupt();
			return true;
		} catch {
			this.unsafe = true;
			return false;
		}
	}

	private revokeYield(code: string): void {
		this.halt(code);
		this.active?.abort.abort();
		if (!this.active) this.closeYield();
	}

	private halt(code: string): void {
		if (this.halted) return;
		this.halted = code;
		if (!this.release && !this.unsafe) this.publish("interrupted", code);
	}

	private publish(status: DesktopStatus, reason?: string): void {
		if (this.owner && this.yielded) this.report?.({ owner: this.owner, status, reason });
	}

	private yieldDisplay(): () => void {
		return this.display.yield(
			() => this.revokeYield("input_yield_recalled"),
			() => {
				this.yielded = true;
				this.publish("operating");
			},
		);
	}

	private closeYield(): void {
		const lease = this.inputYield;
		this.inputYield = undefined;
		try {
			lease?.close();
		} catch {
			this.unsafe = true;
		}
	}

	private startYield(target: string): void {
		const restore = this.yieldDisplay();
		const timer = setTimeout(() => this.revokeYield("input_yield_expired"), inputYieldMs);
		timer.unref();
		this.inputYield = {
			target,
			close: () => {
				clearTimeout(timer);
				restore();
			},
		};
	}

	private async perform(input: Input, signal: AbortSignal): Promise<RuntimeToolResult> {
		let restore: (() => void) | undefined;
		let dispatched = false;
		const keyboard = input.action === "press" || (input.action === "type" && !("element" in input));
		const target = "target" in input ? input.target : undefined;
		const physical =
			keyboard ||
			((input.action === "click" || input.action === "scroll" || input.action === "drag") && !("element" in input));
		const query = readOnly(input);
		try {
			signal.throwIfAborted();
			if (this.inputYield && !query && (!keyboard || target !== this.inputYield.target)) {
				this.halt("input_yield_target_changed");
				return computerUseFailure("input_yield_target_changed", { actionSent: "no" });
			}
			if (physical) {
				const prepared = await this.backend.invoke({ op: "prepare_input", input }, signal);
				signal.throwIfAborted();
				if (!prepared.ok) {
					const code = prepared.code ?? "backend_failed";
					if (this.inputYield) this.halt(code);
					return computerUseFailure(code, { actionSent: "no" });
				}
				if (prepared.needsYield === undefined) throw new Error("backend_protocol_failed");
				if (!this.inputYield && (keyboard || prepared.needsYield) && this.prepareStatus) {
					const ready = await this.prepareStatus();
					signal.throwIfAborted();
					if (!ready) return computerUseFailure("status_unavailable", { actionSent: "no" });
				}
				if (keyboard) {
					if (!target) return computerUseFailure("no_safe_keyboard_target", { actionSent: "no" });
					if (!this.inputYield) this.startYield(target);
				} else if (prepared.needsYield) {
					restore = this.yieldDisplay();
				}
			} else if (input.action === "observe") {
				restore = this.display.exclude();
				if (!restore) return computerUseFailure("capture_unavailable", { actionSent: "no" });
			}
			signal.throwIfAborted();
			dispatched = !query;
			const result = await this.backend.invoke({ op: "execute", input }, signal);
			signal.throwIfAborted();
			if (!result.ok) {
				const specific = result.code && result.code !== "backend_failed";
				const code = specific ? result.code! : dispatched ? "action_outcome_unknown" : "backend_failed";
				const actionSent: ComputerUseActionSent =
					result.progress && result.progress.completed > 0
						? "unknown"
						: query || NO_SEND_CODES.has(code)
							? "no"
							: dispatched
								? "unknown"
								: "no";
				if (this.inputYield) this.halt(code);
				return computerUseFailure(code, {
					actionSent,
					...(result.progress ? { progress: result.progress } : {}),
				});
			}
			if (input.action === "observe" && !result.image)
				return computerUseFailure("capture_unavailable", { actionSent: "no" });
			return {
				content: [
					{ type: "text", text: result.text ?? "ok" },
					...(result.image ? [{ type: "image" as const, ...result.image }] : []),
				],
				details: {
					...(result.observationId ? { observationId: result.observationId } : {}),
					...(query ? {} : { actionSent: "yes", verified: false }),
				},
			};
		} catch (error) {
			if (this.inputYield) this.halt(signal.aborted ? "cancelled" : "backend_failed");
			if (error instanceof Error && error.message === "stop_failed") this.unsafe = true;
			if (this.unsafe || !(await this.confirmStop())) return computerUseFailure("stop_failed");
			if (signal.aborted)
				return computerUseFailure(this.halted ?? "cancelled", { actionSent: dispatched ? "unknown" : "no" });
			if (
				error instanceof Error &&
				(["backend_not_bundled", "backend_integrity_failed"].includes(error.message) ||
					(!dispatched && error.message === "backend_protocol_failed"))
			)
				return computerUseFailure(error.message, { actionSent: "no" });
			return computerUseFailure(dispatched ? "action_outcome_unknown" : "backend_failed", {
				actionSent: dispatched ? "unknown" : "no",
			});
		} finally {
			if (this.halted) this.closeYield();
			try {
				restore?.();
			} catch {
				this.unsafe = true;
			}
		}
	}
}
