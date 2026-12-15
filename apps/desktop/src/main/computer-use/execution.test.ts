// Copyright The Open Forge contributors.

import type { ComputerUseRequest } from "@vetta/coding-agent/function-extensions";
import { describe, expect, it, vi } from "vitest";
import { deferred } from "../../test/deferred.js";
import type { ComputerBackend, ComputerBackendResult } from "./contracts.js";
import { ComputerUseExecution, computerUseFailure } from "./execution.js";

const first = {
	sessionId: "first",
	turnId: "turn-1",
	scope: "scope-1",
	input: { action: "press", keys: "tab", target: "observed" },
} as const;
const second = { sessionId: "second", turnId: "turn-2", scope: "scope-2", input: { action: "observe" } } as const;

function fixture(backend: Partial<ComputerBackend> = {}) {
	let visible = true;
	const dispatched: ComputerUseRequest["input"][] = [];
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
			exclude: () => () => {},
			yield: () => {
				visible = false;
				return () => {
					visible = true;
				};
			},
		},
	);
	return { execution, visible: () => visible, dispatched };
}

describe("shared computer desktop execution", () => {
	it("rejects stale citations before yield and never repeats a dispatched action after a lost reply", async () => {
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
				exclude: () => () => {},
				yield: () => {
					phases.push("yield");
					return () => {
						phases.push("restore");
					};
				},
			},
		);
		const signal = new AbortController().signal;
		const click = (revision: string) =>
			execution.execute({ ...first, input: { action: "click", revision, x: 10, y: 20 } }, signal);
		await expect(click("stale")).resolves.toEqual(computerUseFailure("screenshot_expired"));
		expect(phases).toEqual(["prepare_input"]);
		await expect(click("current")).resolves.toEqual(computerUseFailure("action_outcome_unknown"));
		expect(phases).toEqual(["prepare_input", "prepare_input", "yield", "execute", "stop", "restore"]);
		await execution.endTurn(first);
	});
	it("ends an idle input yield at the deadline without injecting again in that turn", async () => {
		vi.useFakeTimers();
		try {
			const { execution, visible, dispatched } = fixture();
			const signal = new AbortController().signal;
			await execution.execute(first, signal);
			expect(visible()).toBe(false);
			await vi.advanceTimersByTimeAsync(30_000);
			expect(visible()).toBe(true);
			await expect(execution.execute(first, signal)).resolves.toEqual(computerUseFailure("input_yield_expired"));
			expect(dispatched).toEqual([first.input]);
			await execution.endTurn(first);
			await execution.execute(second, signal);
			expect(dispatched).toEqual([first.input, second.input]);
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
		const { execution, visible } = fixture({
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
		abort.abort();
		const release = execution.endTurn(first);
		const otherSignal = new AbortController().signal;
		await expect(execution.execute(second, otherSignal)).resolves.toEqual(computerUseFailure("busy"));
		if (confirmed) stopped.resolve();
		else stopped.reject(new Error("worker disconnected before stop reply"));
		await expect(pending).resolves.toEqual(computerUseFailure(confirmed ? "cancelled" : "stop_failed"));
		await release;
		expect(visible()).toBe(true);
		expect(execution.stopUnconfirmed).toBe(!confirmed);
		if (!confirmed)
			await expect(execution.execute(second, otherSignal)).resolves.toEqual(computerUseFailure("stop_failed"));
	});
});
