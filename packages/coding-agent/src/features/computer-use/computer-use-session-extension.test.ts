// Copyright The Open Forge contributors.
import type { RuntimeToolDefinition, SessionInputRequest } from "@vetta/runtime-core/kernel";
import { SessionExtensionComposition, SessionExtensionFunctionRegistry } from "@vetta/runtime-core/session-extensions";
import { describe, expect, it } from "vitest";
import { COMPUTER_USE_FUNCTION, COMPUTER_USE_SCOPE_FUNCTION } from "./computer-use-contract.js";
import { createComputerUseSessionExtension } from "./computer-use-session-extension.js";

const input: SessionInputRequest = { payload: {}, displayText: "Use the editor" };
const identity = { sessionId: "session-1", turnId: "turn-1" };

describe("computer use host function extension", () => {
	it("adds no feature without both Desktop host capabilities", async () => {
		const functions = new SessionExtensionFunctionRegistry();
		functions.register(COMPUTER_USE_FUNCTION, () => ({ content: [] }));
		const composition = await SessionExtensionComposition.create({
			functions,
			definitions: [createComputerUseSessionExtension()],
		});
		try {
			expect(composition.features).toEqual([]);
		} finally {
			await composition.dispose();
			functions.close();
		}
	});

	it("contributes exactly the scoped tools, passes identity and images, and clears the next logical input", async () => {
		const functions = new SessionExtensionFunctionRegistry();
		const abort = new AbortController();
		const signal = abort.signal;
		let issued = false;
		functions.register(COMPUTER_USE_SCOPE_FUNCTION, (request) => {
			if (request.action === "release") {
				issued = false;
				return undefined;
			}
			issued = request.requests.length === 1 && request.requests[0] === input;
			return issued ? "scope-1" : undefined;
		});
		functions.register(COMPUTER_USE_FUNCTION, (request, receivedSignal) => {
			expect(request).toEqual({ ...identity, scope: "scope-1", input: { action: "observe" } });
			expect(receivedSignal).toBe(signal);
			return { content: [{ type: "image" as const, data: "cG5n", mimeType: "image/png" }] };
		});
		const composition = await SessionExtensionComposition.create({
			functions,
			definitions: [createComputerUseSessionExtension()],
		});
		const feature = composition.features[0];
		if (!feature) throw new Error("Missing feature");
		const prepared = await feature.prepare({ signal });
		try {
			const offer = await prepared.contribute({ signal });
			expect(offer.tools).toBeUndefined();
			const provider = offer.modelCallProviders?.[0];
			const acquire = {
				sessionId: identity.sessionId,
				operationId: identity.turnId,
				signal,
				reason: "turn" as const,
			};
			const contribution = { ...identity, signal };
			const disabled = await provider?.bindForTurn?.({ ...acquire, request: structuredClone(input) });
			expect(await disabled?.contribute(contribution)).toEqual({});
			await disabled?.releaseTurnBinding?.();
			const active = await provider?.bindForTurn?.({ ...acquire, request: input });
			const tools = (await active?.contribute(contribution))?.tools ?? [];
			expect(tools.map(({ name }) => name)).toEqual([
				"computer_snapshot",
				"computer_observe",
				"computer_list_windows",
				"computer_focus_window",
				"computer_click",
				"computer_press",
				"computer_type",
				"computer_scroll",
			]);
			for (const tool of tools) expect(tool.inputSchema).toMatchObject({ type: "object" });
			const click = tools.find(({ name }) => name === "computer_click");
			expect(click?.validateInput?.({ snapshotId: "tree", element: 1 })).toEqual({
				action: "click",
				snapshotId: "tree",
				element: 1,
			});
			expect(click?.validateInput?.({ revision: "image", x: 30, y: 30 })).toEqual({
				action: "click",
				revision: "image",
				x: 30,
				y: 30,
			});
			expect(() =>
				click?.validateInput?.({ snapshotId: "tree", element: 1, revision: "image", x: 30, y: 30 }),
			).toThrow("Invalid computer_use input");
			const observe: RuntimeToolDefinition | undefined = tools.find(({ name }) => name === "computer_observe");
			if (!observe) throw new Error("Missing observe");
			const execution = { ...identity, signal, toolCallId: "call", input: { action: "observe" } };
			expect((await observe.execute(execution)).content).toEqual([
				{ type: "image", data: "cG5n", mimeType: "image/png" },
			]);
			await active?.onQueuedInputs?.({ ...contribution, requests: [undefined] });
			expect(await active?.contribute(contribution)).toEqual({});
			await active?.onQueuedInputs?.({ ...contribution, requests: [input] });
			expect(issued).toBe(true);
			await active?.releaseTurnBinding?.();
			expect(issued).toBe(false);
			abort.abort();
			await expect(observe.execute(execution)).rejects.toThrow();
		} finally {
			await prepared.dispose();
			await composition.dispose();
			functions.close();
		}
	});
});
