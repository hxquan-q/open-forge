// Copyright The Open Forge contributors.

import type { ComputerUseRequest } from "@vetta/coding-agent/function-extensions";
import { describe, expect, it } from "vitest";
import { deferred } from "../../test/deferred.js";
import type { ComputerBackend, ComputerBackendResult } from "./contracts.js";
import { ComputerUseExecution, computerUseFailure } from "./execution.js";

const first = {
	sessionId: "first",
	turnId: "turn-1",
	scope: "scope-1",
	input: { action: "press", keys: "tab" },
} as const;
const second = { sessionId: "second", turnId: "turn-2", scope: "scope-2", input: { action: "observe" } } as const;

function fixture(backend: Partial<ComputerBackend> = {}) {
	let visible = true;
	const dispatched: ComputerUseRequest["input"][] = [];
	const execution = new ComputerUseExecution(
		{
			async invoke(command) {
				if (command.op === "execute") dispatched.push(command.input);
				return { ok: true, text: "observed" };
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
	it("keeps the desktop with the initiating turn between actions and releases it after cleanup", async () => {
		const { execution, dispatched, visible } = fixture();
		const signal = new AbortController().signal;
		expect((await execution.execute(first, signal)).isError).toBeUndefined();
		expect(visible()).toBe(true);
		await expect(execution.execute(second, signal)).resolves.toEqual(computerUseFailure("busy"));
		await execution.endTurn(first);
		expect((await execution.execute(second, signal)).isError).toBeUndefined();
		expect(dispatched).toEqual([first.input, second.input]);
	});

	it.each([true, false])("blocks a new turn until an in-flight stop is confirmed (%s)", async (confirmed) => {
		const entered = deferred<void>();
		const stopped = deferred<void>();
		const { execution, visible } = fixture({
			invoke: (_command, signal) =>
				new Promise<ComputerBackendResult>((_resolve, reject) => {
					signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
					entered.resolve();
				}),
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
