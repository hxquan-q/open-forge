// Copyright The Open Forge contributors.

import { type ComputerUseRequest, readComputerUseInput } from "@vetta/coding-agent/function-extensions";
import type { RuntimeToolResult } from "@vetta/runtime-core/kernel";
import type { ComputerBackend, ComputerDisplay } from "./contracts.js";

export type TurnOwner = Pick<ComputerUseRequest, "sessionId" | "turnId">;
export type DesktopStatus = "operating" | "waiting" | "interrupted" | "stopping" | "released" | "unconfirmed";
export interface DesktopStatusEvent {
	readonly owner: TurnOwner;
	readonly status: DesktopStatus;
	readonly reason?: string;
}
type Input = ComputerUseRequest["input"];
const inputYieldMs = 30_000;
const readOnly = (input: Input) =>
	input.action === "observe" || input.action === "snapshot" || input.action === "list_windows";
const recoveryHints: Readonly<Record<string, string>> = {
	screenshot_expired:
		"The screenshot is no longer safe to use. Get a new snapshot or screenshot before choosing a point.",
	no_safe_keyboard_target:
		"No confirmed external keyboard focus. Observe the intended control before sending keys; do not guess or change windows automatically.",
	unsafe_keyboard_shortcut:
		"Global window-management keys are not tied to the confirmed focus. Use an explicit desktop or taskbar target instead.",
	uia_unavailable:
		"This accessibility tree is unavailable. Use a fresh screenshot if the model can receive images, or report the limitation.",
	uia_pattern_unavailable:
		"This control does not support the requested UIA action. No action was sent; a new screenshot may be used if the model can receive images.",
	action_outcome_unknown:
		"The action may have taken effect. Observe the target again; do not repeat the input or switch execution methods automatically.",
	capture_unavailable:
		"No screenshot is available. Use computer_snapshot (UIA) or report the limitation; there is no screenshot file to open.",
	input_yield_recalled: "The user recalled Vetta. No further input will be sent in this turn.",
	input_yield_expired: "The temporary input yield expired. No further input will be sent in this turn.",
	input_yield_target_changed: "The confirmed input target changed. No further input will be sent in this turn.",
	status_unavailable: "The desktop status bar could not open. No input was sent.",
};

export function computerUseFailure(code: string): RuntimeToolResult {
	const guidance = Object.hasOwn(recoveryHints, code) ? recoveryHints[code] : undefined;
	return { isError: true, content: [{ type: "text", text: JSON.stringify({ ok: false, code, guidance }) }] };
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
		if (signal.aborted) return Promise.resolve(computerUseFailure("cancelled"));
		if (this.closing || this.unsafe) return Promise.resolve(computerUseFailure("stop_failed"));
		if (this.release || this.active || (this.owner && !this.owns(request)))
			return Promise.resolve(computerUseFailure("busy"));
		let input: Input;
		try {
			input = readComputerUseInput(request.input);
		} catch {
			if (this.inputYield) this.revokeYield("invalid_input");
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
		const physical = keyboard || ((input.action === "click" || input.action === "scroll") && !("element" in input));
		const query = readOnly(input);
		try {
			signal.throwIfAborted();
			if (this.inputYield && !query && (!keyboard || target !== this.inputYield.target)) {
				this.halt("input_yield_target_changed");
				return computerUseFailure("input_yield_target_changed");
			}
			if (physical) {
				const prepared = await this.backend.invoke({ op: "prepare_input", input }, signal);
				signal.throwIfAborted();
				if (!prepared.ok) {
					const code = prepared.code ?? "backend_failed";
					if (this.inputYield) this.halt(code);
					return computerUseFailure(code);
				}
				if (prepared.needsYield === undefined) throw new Error("backend_protocol_failed");
				if (!this.inputYield && (keyboard || prepared.needsYield) && this.prepareStatus) {
					const ready = await this.prepareStatus();
					signal.throwIfAborted();
					if (!ready) return computerUseFailure("status_unavailable");
				}
				if (keyboard) {
					if (!target) return computerUseFailure("no_safe_keyboard_target");
					if (!this.inputYield) this.startYield(target);
				} else if (prepared.needsYield) {
					restore = this.yieldDisplay();
				}
			} else if (input.action === "observe") {
				restore = this.display.exclude();
				if (!restore) return computerUseFailure("capture_unavailable");
			}
			signal.throwIfAborted();
			dispatched = !query;
			const result = await this.backend.invoke({ op: "execute", input }, signal);
			signal.throwIfAborted();
			if (!result.ok) {
				const code =
					result.code && result.code !== "backend_failed"
						? result.code
						: dispatched
							? "action_outcome_unknown"
							: "backend_failed";
				if (this.inputYield) this.halt(code);
				return computerUseFailure(code);
			}
			if (input.action === "observe" && !result.image) return computerUseFailure("capture_unavailable");
			return {
				content: [
					{ type: "text", text: result.text ?? "ok" },
					...(result.image ? [{ type: "image" as const, ...result.image }] : []),
				],
			};
		} catch (error) {
			if (this.inputYield) this.halt(signal.aborted ? "cancelled" : "backend_failed");
			if (error instanceof Error && error.message === "stop_failed") this.unsafe = true;
			if (this.unsafe || !(await this.confirmStop())) return computerUseFailure("stop_failed");
			if (signal.aborted) return computerUseFailure(this.halted ?? "cancelled");
			if (
				error instanceof Error &&
				(["backend_not_bundled", "backend_integrity_failed"].includes(error.message) ||
					(!dispatched && error.message === "backend_protocol_failed"))
			)
				return computerUseFailure(error.message);
			return computerUseFailure(dispatched ? "action_outcome_unknown" : "backend_failed");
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
