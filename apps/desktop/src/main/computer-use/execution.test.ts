// Copyright The Open Forge contributors.

import type { ComputerUseRequest } from "@vetta/coding-agent/function-extensions";
import { describe, expect, it, vi } from "vitest";
import { deferred } from "../../test/deferred.js";
import { initAppLanguage } from "../i18n/index.js";
import type { ComputerBackend, ComputerBackendResult } from "./contracts.js";
import { ComputerUseExecution, computerUseFailure, type DesktopStatusEvent } from "./execution.js";

vi.mock("../config/desktop-config-store.js", () => ({ readConfigSync: () => ({ language: "zh" }) }));

const first = {
	sessionId: "first",
	turnId: "turn-1",
	scope: "scope-1",
	input: { action: "press", keys: "tab", target: "observed" },
} as const;
const second = { sessionId: "second", turnId: "turn-2", scope: "scope-2", input: { action: "observe" } } as const;

function fixture(backend: Partial<ComputerBackend> = {}, prepareStatus?: () => Promise<boolean>) {
	let visible = true;
	let recall: (() => void) | undefined;
	const dispatched: ComputerUseRequest["input"][] = [];
	const statuses: DesktopStatusEvent[] = [];
	const execution = new ComputerUseExecution(
		{
			async invoke(command) {
				if (command.op === "prepare_input") return { ok: true, needsYield: true };
				if (command.op === "execute") dispatched.push(command.input);
				return { ok: true, text: "observed", image: { data: "cG5n", mimeType: "image/png" } };
			},
			interrupt: async () => {},
			dispose: async () => {},
			...backend,
		},
		{
			yield: (onRecall) => {
				visible = false;
				recall = onRecall;
				return {
					release(mode) {
						const show = () => {
							visible = true;
						};
						if (mode === "restore") show();
						return mode === "keep" ? show : undefined;
					},
				};
			},
		},
		(event) => statuses.push(event),
		prepareStatus,
	);
	return { execution, visible: () => visible, dispatched, statuses, recall: () => recall?.() };
}

describe("shared computer desktop execution", () => {
	it("rejects incomplete, mixed, and zero-amount inputs before any backend call with explicit action status", async () => {
		const calls: string[] = [];
		const { execution } = fixture({
			async invoke(command) {
				calls.push(command.op);
				return { ok: true, text: "unexpected" };
			},
		});
		const signal = new AbortController().signal;
		const invalid = [
			[{ action: "click", revision: "r", x: 1 } as unknown as ComputerUseRequest["input"], "incomplete_locator"],
			[
				{
					action: "click",
					snapshotId: "tree",
					element: 1,
					revision: "r",
					x: 1,
					y: 2,
				} as unknown as ComputerUseRequest["input"],
				"conflicting_locators",
			],
			[
				{ action: "scroll", snapshotId: "tree", element: 1, amount: 0 } as unknown as ComputerUseRequest["input"],
				"invalid_scroll_amount",
			],
		] as const;
		for (const [input, code] of invalid) {
			const result = await execution.execute({ ...first, input }, signal);
			expect(result.isError).toBe(true);
			expect(result.details).toMatchObject({ code, actionSent: "no" });
			const payload = JSON.parse((result.content[0] as { text: string }).text);
			expect(payload).toMatchObject({ ok: false, code, actionSent: "no" });
			expect(typeof payload.guidance).toBe("string");
		}
		expect(calls).toEqual([]);
		await execution.endTurn(first);
	});
	it.each(["prepare_input", "execute"] as const)("reports a blocked click as not sent at %s", async (blockedAt) => {
		initAppLanguage();
		const dispatches: string[] = [];
		const { execution } = fixture({
			async invoke(command) {
				dispatches.push(command.op);
				return command.op === blockedAt
					? { ok: false, code: "point_blocked_by_vetta" }
					: { ok: true, needsYield: false };
			},
		});
		const result = await execution.execute(
			{ ...first, input: { action: "click", revision: "current", x: 5, y: 10 } },
			new AbortController().signal,
		);
		expect(result).toMatchObject({ isError: true, details: { code: "point_blocked_by_vetta", actionSent: "no" } });
		expect(result.content).toContainEqual({
			type: "text",
			text: JSON.stringify({
				ok: false,
				code: "point_blocked_by_vetta",
				actionSent: "no",
				guidance: "落点被 Vetta 窗口遮挡，未发送点击",
			}),
		});
		expect(dispatches).toEqual(blockedAt === "prepare_input" ? ["prepare_input"] : ["prepare_input", "execute"]);
		await execution.endTurn(first);
	});

	it("keeps pre-dispatch UIA failure distinct from a dispatched unknown outcome", async () => {
		const { execution } = fixture({
			async invoke(command) {
				if (command.op === "prepare_input") return { ok: true, needsYield: true };
				if (command.op === "execute" && command.input.action === "click" && "element" in command.input)
					return { ok: false, code: "uia_pattern_unavailable" };
				if (command.op === "execute")
					return { ok: false, code: "action_outcome_unknown", progress: { completed: 2, total: 8 } };
				return { ok: true };
			},
		});
		const signal = new AbortController().signal;
		const element = await execution.execute(
			{ ...first, input: { action: "click", snapshotId: "tree", element: 1 } },
			signal,
		);
		expect(element.details).toMatchObject({ code: "uia_pattern_unavailable", actionSent: "no" });
		const point = await execution.execute(
			{ ...first, input: { action: "click", revision: "r", x: 1, y: 2 } },
			signal,
		);
		expect(point.details).toMatchObject({
			code: "action_outcome_unknown",
			actionSent: "unknown",
			progress: { completed: 2, total: 8 },
		});
		await execution.endTurn(first);
	});

	it("reports a snapshot retired by an unknown outcome as not sent with re-observation guidance", () => {
		const failure = computerUseFailure("snapshot_consumed");
		expect(failure).toMatchObject({ isError: true, details: { code: "snapshot_consumed", actionSent: "no" } });
		const payload = JSON.parse((failure.content[0] as { text: string }).text);
		expect(payload).toMatchObject({ ok: false, code: "snapshot_consumed", actionSent: "no" });
		expect(payload.guidance).toContain("Observe the target again");
	});

	it("does not minimize or send input if the status surface cannot open", async () => {
		const { execution, visible, dispatched } = fixture({}, async () => false);
		const signal = new AbortController().signal;
		await expect(execution.execute({ ...first, input: { action: "observe" } }, signal)).resolves.toEqual(
			computerUseFailure("status_unavailable"),
		);
		await expect(execution.execute(first, signal)).resolves.toEqual(computerUseFailure("status_unavailable"));
		expect(visible()).toBe(true);
		expect(dispatched).toEqual([]);
		await execution.endTurn(first);
	});
	it("makes Stop visible and yields once before the first observation, then keeps the same surface through a click and verification", async () => {
		const { execution, visible, statuses, dispatched } = fixture();
		const signal = new AbortController().signal;
		await execution.execute({ ...first, input: { action: "observe" } }, signal);
		expect(statuses.map(({ status }) => status)).toEqual(["operating", "waiting"]);
		expect(visible()).toBe(false);
		await execution.execute({ ...first, input: { action: "click", revision: "r", x: 10, y: 20 } }, signal);
		await execution.execute({ ...first, input: { action: "observe" } }, signal);
		expect(dispatched.map(({ action }) => action)).toEqual(["observe", "click", "observe"]);
		expect(visible()).toBe(false);
		await execution.endTurn(first);
	});
	it.each([
		{ normal: true, stillFocused: true },
		{ normal: true, stillFocused: false },
		{ normal: false, stillFocused: true },
	])(
		"offers Return to chat only after normal completion with unchanged observed focus (%j)",
		async ({ normal, stillFocused }) => {
			const actionKinds: string[] = [];
			const { execution, visible, statuses } = fixture({
				async invoke(command) {
					if (command.op === "prepare_input") {
						if (command.input.action === "type") {
							actionKinds.push("verification");
							return stillFocused
								? { ok: true, needsYield: true }
								: { ok: false, code: "no_safe_keyboard_target" };
						}
						return { ok: true, needsYield: false };
					}
					if (command.op === "execute") actionKinds.push(command.input.action);
					return {
						ok: true,
						text: `Found an external app.\nkeyboardTarget=${"a".repeat(32)} (use as target for physical keyboard input).`,
						image: { data: "cG5n", mimeType: "image/png" },
					};
				},
				async interrupt() {
					actionKinds.push("stop");
				},
			});
			const signal = new AbortController().signal;
			await execution.execute({ ...first, input: { action: "observe" } }, signal);
			await execution.execute({ ...first, input: { action: "click", revision: "r", x: 10, y: 20 } }, signal);
			await execution.execute({ ...first, input: { action: "observe" } }, signal);
			await execution.endTurn(first, normal);
			const last = statuses.at(-1);
			expect(last?.status).toBe("released");
			expect(actionKinds).toEqual(["observe", "click", "observe", ...(normal ? ["verification"] : []), "stop"]);
			expect(visible()).toBe(!(normal && stillFocused));
			if (normal && stillFocused) {
				expect(last?.returnToChat).toBeTypeOf("function");
				last?.returnToChat?.();
				expect(visible()).toBe(true);
			} else {
				expect(last?.returnToChat).toBeUndefined();
			}
		},
	);
	it("automatically restores after an unverified click even when the runtime completes normally", async () => {
		const { execution, visible, statuses } = fixture();
		const signal = new AbortController().signal;
		await execution.execute({ ...first, input: { action: "observe" } }, signal);
		await execution.execute({ ...first, input: { action: "click", revision: "r", x: 10, y: 20 } }, signal);
		await execution.endTurn(first, true);
		expect(visible()).toBe(true);
		expect(statuses.at(-1)?.returnToChat).toBeUndefined();
	});
	it("blocks new input immediately after the user recalls Vetta and keeps it blocked through read-only calls", async () => {
		const { execution, statuses, visible, recall } = fixture();
		const signal = new AbortController().signal;
		await execution.execute({ ...first, input: { action: "observe" } }, signal);
		expect(visible()).toBe(false);
		expect(statuses.map((event) => event.status)).toEqual(["operating", "waiting"]);
		recall();
		const blocked = await execution.execute(
			{ ...first, input: { action: "click", revision: "current", x: 0, y: 0 } },
			signal,
		);
		expect(blocked).toEqual(computerUseFailure("input_yield_recalled"));
		expect(statuses.at(-1)).toMatchObject({ status: "interrupted", reason: "input_yield_recalled" });
		await execution.execute({ ...first, input: { action: "snapshot" } }, signal);
		expect(statuses.at(-1)?.status).toBe("interrupted");
		await execution.endTurn(first);
		expect(statuses.at(-1)?.status).toBe("released");
	});
	it("refuses input when the current keyboard target no longer matches and lets a fresh observation continue", async () => {
		let validTarget = "old";
		const dispatched: ComputerUseRequest["input"][] = [];
		const { execution, statuses } = fixture({
			async invoke(command) {
				if (command.op === "prepare_input") {
					if (command.input.action === "type" && "target" in command.input && command.input.target !== validTarget)
						return { ok: false, code: "no_safe_keyboard_target" };
					return { ok: true, needsYield: true };
				}
				if (command.op === "execute") dispatched.push(command.input);
				return { ok: true, text: "observed", image: { data: "cG5n", mimeType: "image/png" } };
			},
		});
		const signal = new AbortController().signal;
		await execution.execute({ ...first, input: { action: "observe" } }, signal);
		await execution.execute({ ...first, input: { action: "type", target: "old", text: "first" } }, signal);
		validTarget = "moved";
		await expect(
			execution.execute({ ...first, input: { action: "type", target: "new", text: "second" } }, signal),
		).resolves.toEqual(computerUseFailure("no_safe_keyboard_target"));
		expect(dispatched.filter(({ action }) => action === "type")).toHaveLength(1);
		await execution.execute({ ...first, input: { action: "observe" } }, signal);
		validTarget = "fresh";
		const resumed = await execution.execute(
			{ ...first, input: { action: "type", target: "fresh", text: "third" } },
			signal,
		);
		expect(resumed.isError).toBeUndefined();
		expect(
			dispatched.filter(({ action }) => action === "type").map((input) => ("text" in input ? input.text : "")),
		).toEqual(["first", "third"]);
		expect(statuses.some(({ status }) => status === "interrupted")).toBe(false);
		await execution.endTurn(first);
	});
	it("does not prepare a stop surface, minimize, or report desktop status for read-only UIA queries", async () => {
		let prepared = 0;
		const { execution, visible, statuses, dispatched } = fixture({}, async () => {
			prepared += 1;
			return true;
		});
		const signal = new AbortController().signal;
		await execution.execute({ ...first, input: { action: "snapshot" } }, signal);
		await execution.execute({ ...first, input: { action: "list_windows" } }, signal);
		expect(prepared).toBe(0);
		expect(visible()).toBe(true);
		expect(statuses).toEqual([]);
		expect(dispatched.map(({ action }) => action)).toEqual(["snapshot", "list_windows"]);
		await execution.execute({ ...first, input: { action: "observe" } }, signal);
		expect(prepared).toBe(1);
		expect(visible()).toBe(false);
		expect(statuses.map(({ status }) => status)).toEqual(["operating", "waiting"]);
		const input = await execution.execute(
			{ ...first, input: { action: "type", target: "observed", text: "hi" } },
			signal,
		);
		expect(input.isError).toBeUndefined();
		expect(visible()).toBe(false);
		expect(prepared).toBe(1);
		await execution.endTurn(first);
	});
	it("rejects stale citations before input and never repeats a dispatched action after a lost reply", async () => {
		const phases: string[] = [];
		const execution = new ComputerUseExecution(
			{
				async invoke(command) {
					phases.push(command.op);
					if (command.op === "prepare_input" && command.input.action === "click" && "revision" in command.input) {
						return command.input.revision === "stale"
							? { ok: false, code: "screenshot_expired" }
							: { ok: true, needsYield: true };
					}
					throw new Error("worker timed out after input was dispatched");
				},
				async interrupt() {
					phases.push("stop");
				},
				async dispose() {},
			},
			{
				yield: () => {
					phases.push("yield");
					return {
						release: () => {
							phases.push("restore");
							return undefined;
						},
					};
				},
			},
		);
		const signal = new AbortController().signal;
		const click = (revision: string) =>
			execution.execute({ ...first, input: { action: "click", revision, x: 10, y: 20 } }, signal);
		await expect(click("stale")).resolves.toEqual(computerUseFailure("screenshot_expired"));
		expect(phases).toEqual(["yield", "prepare_input"]);
		await expect(click("current")).resolves.toEqual(computerUseFailure("action_outcome_unknown"));
		expect(phases).toEqual(["yield", "prepare_input", "prepare_input", "execute", "stop"]);
		await execution.endTurn(first);
		expect(phases.at(-1)).toBe("restore");
	});
	it("keeps accepting valid input after waiting beyond the former 30 second input window", async () => {
		vi.useFakeTimers();
		try {
			const { execution, visible, dispatched, statuses } = fixture();
			const signal = new AbortController().signal;
			await execution.execute(first, signal);
			expect(visible()).toBe(false);
			await vi.advanceTimersByTimeAsync(30_000);
			await execution.execute({ ...first, input: { action: "observe" } }, signal);
			const resumed = await execution.execute(first, signal);
			expect(resumed.isError).toBeUndefined();
			expect(visible()).toBe(false);
			expect(dispatched.map(({ action }) => action)).toEqual(["press", "observe", "press"]);
			expect(statuses.every(({ status }) => status !== "interrupted")).toBe(true);
			await execution.endTurn(first);
			expect(visible()).toBe(true);
		} finally {
			vi.useRealTimers();
		}
	});
	it("does not automatically retry a failed action or resume desktop work after a user stop", async () => {
		vi.useFakeTimers();
		try {
			const calls: string[] = [];
			const { execution, recall } = fixture({
				async invoke(command) {
					calls.push(command.op);
					if (command.op === "prepare_input") return { ok: true, needsYield: true };
					if (command.op === "execute" && command.input.action === "click")
						return { ok: false, code: "uia_pattern_unavailable" };
					return { ok: true, text: "observed", image: { data: "cG5n", mimeType: "image/png" } };
				},
				async interrupt() {
					calls.push("interrupt");
				},
			});
			const signal = new AbortController().signal;
			const failed = await execution.execute(
				{ ...first, input: { action: "click", revision: "image", x: 1, y: 1 } },
				signal,
			);
			expect(failed).toMatchObject({
				isError: true,
				details: { code: "uia_pattern_unavailable", actionSent: "no" },
			});
			await vi.advanceTimersByTimeAsync(60_000);
			expect(calls.filter((op) => op === "execute")).toHaveLength(1);
			recall();
			const blocked = await execution.execute(first, signal);
			expect(blocked).toEqual(computerUseFailure("input_yield_recalled"));
			await vi.advanceTimersByTimeAsync(60_000);
			expect(calls.filter((op) => op === "execute")).toHaveLength(1);
			await execution.endTurn(first);
			expect(calls.filter((op) => op === "execute")).toHaveLength(1);
			expect(calls.filter((op) => op === "interrupt")).toHaveLength(1);
		} finally {
			vi.useRealTimers();
		}
	});

	it("keeps the desktop with the initiating turn between actions and releases it after cleanup", async () => {
		const { execution, dispatched, visible } = fixture();
		const signal = new AbortController().signal;
		expect((await execution.execute(first, signal)).isError).toBeUndefined();
		expect(visible()).toBe(false);
		await expect(execution.execute(second, signal)).resolves.toEqual(computerUseFailure("busy"));
		await execution.endTurn(first);
		expect(visible()).toBe(true);
		expect((await execution.execute(second, signal)).isError).toBeUndefined();
		expect(dispatched).toEqual([first.input, second.input]);
	});

	it.each([true, false])("blocks a new turn until an in-flight stop is confirmed (%s)", async (confirmed) => {
		const entered = deferred<void>();
		const stopped = deferred<void>();
		const { execution, visible, statuses } = fixture({
			async invoke(command, signal) {
				if (command.op === "prepare_input") return { ok: true, needsYield: true };
				return new Promise<ComputerBackendResult>((_resolve, reject) => {
					signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
					entered.resolve();
				});
			},
			interrupt: () => stopped.promise,
		});
		const abort = new AbortController();
		const pending = execution.execute(first, abort.signal);
		await entered.promise;
		expect(visible()).toBe(false);
		const competingInputs: Promise<unknown>[] = [];
		expect(
			execution.stop(first, () => {
				competingInputs.push(execution.execute(first, new AbortController().signal));
			}),
		).toBe(true);
		await expect(Promise.all(competingInputs)).resolves.toEqual([computerUseFailure("busy")]);
		expect(statuses.at(-1)?.status).toBe("stopping");
		const release = execution.endTurn(first);
		const otherSignal = new AbortController().signal;
		await expect(execution.execute(second, otherSignal)).resolves.toEqual(computerUseFailure("busy"));
		if (confirmed) stopped.resolve();
		else stopped.reject(new Error("worker disconnected before stop reply"));
		await expect(pending).resolves.toEqual(
			confirmed ? computerUseFailure("cancelled", { actionSent: "unknown" }) : computerUseFailure("stop_failed"),
		);
		await release;
		expect(visible()).toBe(confirmed);
		expect(execution.stopUnconfirmed).toBe(!confirmed);
		expect(statuses.at(-1)?.status).toBe(confirmed ? "released" : "unconfirmed");
		if (!confirmed)
			await expect(execution.execute(second, otherSignal)).resolves.toEqual(computerUseFailure("stop_failed"));
	});
});
