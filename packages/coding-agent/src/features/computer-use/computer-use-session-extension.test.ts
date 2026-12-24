// Copyright The Open Forge contributors.
import { type AssistantMessage, AssistantMessageEventStream, type Context, type Model } from "@vetta/ai";
import {
	AgentCoreTurnEngine,
	type RuntimeSnapshot,
	type RuntimeToolDefinition,
	type RuntimeToolResult,
	type SessionInputRequest,
} from "@vetta/runtime-core/kernel";
import { createRuntimeObservationPublisher, type RuntimeObservationRecord } from "@vetta/runtime-core/observation";
import { SessionExtensionComposition, SessionExtensionFunctionRegistry } from "@vetta/runtime-core/session-extensions";
import { describe, expect, it } from "vitest";
import { CodingAgentModelCallMessageFinalizer } from "../../model-context/model-call-message-finalizer.js";
import { COMPUTER_USE_FUNCTION, COMPUTER_USE_SCOPE_FUNCTION, type ComputerUseInput } from "./computer-use-contract.js";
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
			const contribution = { ...identity, signal, modelBinding: { model: recordedModel } };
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
				"computer_click_element",
				"computer_click_point",
				"computer_press",
				"computer_type",
				"computer_set_value",
				"computer_scroll_element",
				"computer_scroll_point",
				"computer_drag_point",
			]);
			for (const tool of tools) expect(tool.inputSchema).toMatchObject({ type: "object" });
			const clickElement = tools.find(({ name }) => name === "computer_click_element");
			expect(clickElement?.validateInput?.({ snapshotId: "tree", element: 1 })).toEqual({
				action: "click",
				snapshotId: "tree",
				element: 1,
			});
			const clickPoint = tools.find(({ name }) => name === "computer_click_point");
			expect(clickPoint?.validateInput?.({ revision: "image", x: 30, y: 30 })).toEqual({
				action: "click",
				revision: "image",
				x: 30,
				y: 30,
			});
			expect(clickPoint?.validateInput?.({ revision: "image", x: 30, y: 30, count: 2 })).toEqual({
				action: "click",
				revision: "image",
				x: 30,
				y: 30,
				count: 2,
			});
			expect(() => clickPoint?.validateInput?.({ revision: "image", x: 30, y: 30, count: 3 })).toThrow(
				"Invalid computer_use input [invalid_field_value]",
			);
			expect(() =>
				clickElement?.validateInput?.({ snapshotId: "tree", element: 1, revision: "image", x: 30, y: 30 }),
			).toThrow("Invalid computer_use input [conflicting_locators]");
			expect(() => clickPoint?.validateInput?.({ revision: "image", x: 30 })).toThrow(
				"Invalid computer_use input [incomplete_locator]",
			);
			expect(() => clickPoint?.validateInput?.({})).toThrow("Invalid computer_use input [incomplete_locator]");
			expect(() => clickElement?.validateInput?.({ snapshotId: "tree", element: 1, count: 1 })).toThrow(
				"Invalid computer_use input [unexpected_field]",
			);
			expect(clickPoint?.inputSchema).toMatchObject({
				type: "object",
				required: ["revision", "x", "y"],
				additionalProperties: false,
			});
			expect(clickElement?.inputSchema).toMatchObject({
				type: "object",
				required: ["snapshotId", "element"],
				additionalProperties: false,
			});
			const press = tools.find(({ name }) => name === "computer_press");
			expect(press?.inputSchema).toMatchObject({ required: ["keys", "target"] });
			expect(() => press?.validateInput?.({ keys: "enter" })).toThrow("Invalid computer_use input [missing_field]");
			const observe: RuntimeToolDefinition | undefined = tools.find(({ name }) => name === "computer_observe");
			if (!observe) throw new Error("Missing observe");
			const execution = { ...identity, signal, toolCallId: "call", input: { action: "observe" } };
			expect((await observe.execute(execution)).content).toEqual([
				{ type: "image", data: "cG5n", mimeType: "image/png" },
			]);
			await active?.onQueuedInputs?.({ ...contribution, requests: [undefined] });
			expect(await active?.contribute(contribution)).toEqual({ onlyContributedTools: true });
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

	it("cannot execute Shell or a script tool after a GUI failure, while an ordinary Code input still runs Shell", async () => {
		const executed: string[] = [];
		const shellTools = ["bash", "write", "mcp__desktop_helper"].map(
			(name): RuntimeToolDefinition => ({
				name,
				label: name,
				description: name,
				inputSchema: { type: "object" },
				async execute() {
					executed.push(name);
					return { content: [{ type: "text", text: "ran" }] };
				},
			}),
		);
		await withDesktopProvider(
			(request) => {
				executed.push(request.action);
				return { isError: true, content: [{ type: "text", text: "action_outcome_unknown" }] };
			},
			async (snapshotFor) => {
				const contexts = await runRecordedTurn(snapshotFor(input, shellTools), [
					[
						["computer_click_point", { revision: "screen", x: 1, y: 2 }],
						["bash", {}],
					],
					[
						["bash", {}],
						["write", {}],
						["mcp__desktop_helper", {}],
					],
					[],
				]);
				expect(executed).toEqual(["click"]);
				expect(contexts.every(({ tools }) => tools?.every(({ name }) => name.startsWith("computer_")))).toBe(true);
				expect(contexts[1]?.messages).toContainEqual(
					expect.objectContaining({
						role: "toolResult",
						toolName: "computer_click_point",
						isError: true,
					}),
				);
				const ordinary = await runRecordedTurn(snapshotFor(structuredClone(input), shellTools), [
					[["bash", {}]],
					[],
				]);
				expect(ordinary[0]?.tools?.map(({ name }) => name)).toContain("bash");
				expect(executed).toEqual(["click", "bash"]);
			},
		);
	});

	it.each(["vision", "text-only", "globally blocked", "previously omitted"] as const)(
		"projects the current screenshot into the fake Provider request (%s)",
		async (mode) => {
			const data = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aGdUAAAAASUVORK5CYII=";
			const image = { type: "image" as const, data, mimeType: "image/png" };
			await withDesktopProvider(
				() => ({
					content: [
						{ type: "text", text: "Current screenshot; revision=current-test" },
						...(mode === "previously omitted" ? [] : [image]),
					],
				}),
				async (snapshotFor) => {
					const requests: unknown[] = [];
					const snapshot: RuntimeSnapshot = {
						...(await snapshotFor(input)),
						modelCallMessageFinalizer: new CodingAgentModelCallMessageFinalizer(
							{ getBlockImages: () => mode === "globally blocked" },
							{
								async resize(_data, mimeType) {
									return {
										failed: true,
										mimeType,
										message: "Screenshot dimensions must bypass the normalizer.",
									};
								},
							},
						),
					};
					const engine = new AgentCoreTurnEngine({
						model: { ...recordedModel, input: mode === "text-only" ? ["text"] : ["text", "image"] },
						streamOptions: {
							apiKey: "fixture-only",
							async fetch(_url, options) {
								if (typeof options?.body !== "string") throw new Error("Provider payload was not serialized");
								requests.push(JSON.parse(options.body));
								return fakeResponsesStream(requests.length === 1);
							},
						},
					});
					for await (const event of engine.execute({
						...identity,
						snapshot,
						messages: [{ role: "user", content: "Observe", timestamp: 1 }],
						signal: new AbortController().signal,
					})) {
						if (event.type === "completed") expect(event.stopReason).toBe("stop");
					}
					expect(requests).toHaveLength(2);
					const payload = JSON.stringify(requests[1]);
					expect(payload).toContain("current-test");
					if (mode === "vision") {
						expect(requests[1]).toMatchObject({
							input: expect.arrayContaining([
								expect.objectContaining({
									content: expect.arrayContaining([
										expect.objectContaining({
											type: "input_image",
											image_url: `data:image/png;base64,${data}`,
										}),
									]),
								}),
							]),
						});
					} else {
						expect(payload).not.toContain("input_image");
						expect(payload).toContain("screenshot was not sent");
						expect(payload).toContain("computer_snapshot");
						expect(payload).not.toContain("extract_text_from_img");
					}
				},
			);
		},
	);
	it("withholds point tools and image-oriented instructions from a non-vision model", async () => {
		await withDesktopProvider(
			() => ({ content: [{ type: "text", text: "Observed" }] }),
			async (snapshotFor) => {
				const snapshot = await snapshotFor(input);
				const provider = snapshot.modelCallProviders?.[0];
				const offer = await provider?.contribute({
					...identity,
					signal: new AbortController().signal,
					modelBinding: { model: { ...recordedModel, input: ["text"] } },
				});
				const names = (offer?.tools ?? []).map(({ name }) => name);
				expect(names).toContain("computer_click_element");
				expect(names).toContain("computer_snapshot");
				expect(names).not.toContain("computer_click_point");
				expect(names).not.toContain("computer_scroll_point");
				expect(names).not.toContain("computer_drag_point");
				const instructions = (offer?.instructions ?? []).map(({ content }) => content).join("\n");
				expect(instructions).toContain("cannot receive images");
				expect(instructions).not.toContain("call computer_observe and use point tools");
			},
		);
	});

	it("records sanitized diagnostics for whether the screenshot reached the provider request", async () => {
		const records: RuntimeObservationRecord[] = [];
		const publisher = createRuntimeObservationPublisher({
			port: { record: (record) => void records.push(record) },
		});
		const data = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aGdUAAAAASUVORK5CYII=";
		await withDesktopProvider(
			() => ({
				content: [
					{ type: "text", text: "Full desktop screenshot; revision=obs-123; secret-window-title" },
					{ type: "image", data, mimeType: "image/png" },
				],
			}),
			async (snapshotFor) => {
				await snapshotFor(input);
				const messages = [
					{
						role: "toolResult" as const,
						toolCallId: "call-observe",
						toolName: "computer_observe",
						content: [
							{ type: "text" as const, text: "Full desktop screenshot; revision=obs-123; secret-window-title" },
							{ type: "image" as const, data, mimeType: "image/png" },
						],
						details: { observationId: "obs-123" },
						isError: false,
						timestamp: 2,
					},
				];
				const finalizer = new CodingAgentModelCallMessageFinalizer(
					undefined,
					undefined,
					undefined,
					undefined,
					undefined,
					publisher,
				);
				await finalizer.finalize(
					{
						...identity,
						messages,
						modelBinding: { model: recordedModel },
					},
					new AbortController().signal,
				);
				expect(records).toHaveLength(1);
				const payload = records[0]?.payload as Record<string, unknown>;
				expect(payload).toMatchObject({
					toolName: "computer_observe",
					targetType: "desktop",
					observationId: "obs-123",
					imageInProviderRequest: true,
				});
				expect(JSON.stringify(payload)).not.toContain("secret-window-title");
				expect(JSON.stringify(payload)).not.toContain(data);
			},
		);
	});

	it("keeps the turn available after repeated rejections so a fresh observation can continue", async () => {
		const hostCalls: string[] = [];
		let observed = false;
		const failure = {
			isError: true,
			content: [
				{
					type: "text" as const,
					text: JSON.stringify({ ok: false, code: "uia_pattern_unavailable", actionSent: "no" }),
				},
			],
			details: { code: "uia_pattern_unavailable", actionSent: "no" },
		};
		await withDesktopProvider(
			(value) => {
				hostCalls.push(value.action);
				if (value.action === "snapshot") {
					observed = true;
					return { content: [{ type: "text", text: "snapshot ok" }] };
				}
				if (value.action === "click" && !observed) return failure;
				return { content: [{ type: "text", text: "ok" }], details: { actionSent: "yes", verified: false } };
			},
			async (snapshotFor) => {
				const contexts = await runRecordedTurn(snapshotFor(input), [
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[["computer_snapshot", {}]],
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[],
				]);
				expect(hostCalls).toEqual(["click", "click", "click", "click", "snapshot", "click"]);
				expect(contexts.at(-1)?.tools?.some(({ name }) => name === "computer_click_element")).toBe(true);
				expect(contexts.at(-1)?.systemPrompt ?? "").not.toContain("halted for this turn");
			},
		);

		const healthyCalls: string[] = [];
		await withDesktopProvider(
			(value) => {
				healthyCalls.push(value.action);
				return { content: [{ type: "text" as const, text: "ok" }] };
			},
			async (snapshotFor) => {
				const contexts = await runRecordedTurn(snapshotFor(input), [
					[["computer_snapshot", {}]],
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[["computer_snapshot", {}]],
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[],
				]);
				expect(healthyCalls).toEqual(["snapshot", "click", "snapshot", "click"]);
				expect(contexts.at(-1)?.tools?.some(({ name }) => name === "computer_click_element")).toBe(true);
				expect(contexts.at(-1)?.systemPrompt ?? "").not.toContain("halted for this turn");
			},
		);
	});

	it("does not stop the turn after reaching the former per-turn action budget", async () => {
		const invoked: ComputerUseInput[] = [];
		await withDesktopProvider(
			(value) => {
				invoked.push(value);
				return { content: [{ type: "text", text: "ok" }], details: { actionSent: "yes", verified: false } };
			},
			async (snapshotFor) => {
				const snapshot = await snapshotFor(input);
				const provider = snapshot.modelCallProviders?.[0];
				if (!provider) throw new Error("Missing provider");
				const signal = new AbortController().signal;
				const contribution = { ...identity, signal, modelBinding: { model: recordedModel } };
				for (let index = 0; index < 55; index++) {
					const offer = await provider.contribute(contribution);
					const click = offer.tools?.find(({ name }) => name === "computer_click_point");
					expect(click).toBeDefined();
					if (!click) return;
					const result = await click.execute({
						...identity,
						signal,
						toolCallId: `call-${index}`,
						input: { action: "click", revision: "image", x: 1, y: 1 },
					});
					expect(result.isError).toBeUndefined();
				}
				expect(invoked).toHaveLength(55);
				expect(invoked.every(({ action }) => action === "click")).toBe(true);
			},
		);
	});

	it("blocks a blind action after an unknown outcome until a fresh observation, without replay", async () => {
		const hostCalls: string[] = [];
		let clickCalls = 0;
		await withDesktopProvider(
			(value) => {
				hostCalls.push(value.action);
				if (value.action === "snapshot") return { content: [{ type: "text" as const, text: "snapshot ok" }] };
				clickCalls += 1;
				if (clickCalls === 1)
					return {
						isError: true,
						content: [
							{
								type: "text" as const,
								text: JSON.stringify({ ok: false, code: "action_outcome_unknown", actionSent: "unknown" }),
							},
						],
						details: { code: "action_outcome_unknown", actionSent: "unknown" },
					};
				return { content: [{ type: "text" as const, text: "ok" }] };
			},
			async (snapshotFor) => {
				const contexts = await runRecordedTurn(snapshotFor(input), [
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[["computer_snapshot", {}]],
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[],
				]);
				expect(hostCalls).toEqual(["click", "snapshot", "click"]);
				expect(JSON.stringify(contexts[2]?.messages)).toContain("observation_required");
				expect(contexts.at(-1)?.systemPrompt ?? "").not.toContain("halted for this turn");
			},
		);
	});

	it("continues after repeated unknown outcomes when each is followed by a fresh observation", async () => {
		const hostCalls: string[] = [];
		const image = {
			type: "image" as const,
			data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aGdUAAAAASUVORK5CYII=",
			mimeType: "image/png",
		};
		let clicks = 0;
		await withDesktopProvider(
			(value) => {
				hostCalls.push(value.action);
				if (value.action === "snapshot") return { content: [{ type: "text", text: "snapshot ok" }] };
				if (value.action === "observe")
					return { content: [{ type: "text", text: "observed; revision=image" }, image] };
				clicks += 1;
				if (clicks <= 3)
					return {
						isError: true,
						content: [
							{
								type: "text",
								text: JSON.stringify({ ok: false, code: "action_outcome_unknown", actionSent: "unknown" }),
							},
						],
						details: { code: "action_outcome_unknown", actionSent: "unknown" },
					};
				return { content: [{ type: "text", text: "ok" }], details: { actionSent: "yes", verified: false } };
			},
			async (snapshotFor) => {
				const contexts = await runRecordedTurn(snapshotFor(input), [
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[["computer_snapshot", {}]],
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[["computer_observe", {}]],
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[["computer_snapshot", {}]],
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[],
				]);
				expect(hostCalls).toEqual(["click", "snapshot", "click", "observe", "click", "snapshot", "click"]);
				expect(contexts.at(-1)?.tools?.some(({ name }) => name === "computer_click_element")).toBe(true);
				expect(contexts.at(-1)?.systemPrompt ?? "").not.toContain("halted for this turn");
			},
		);
	});

	it("removes GUI tools and blocks further input when authorization is revoked", async () => {
		const hostCalls: string[] = [];
		await withDesktopProvider(
			(value) => {
				hostCalls.push(value.action);
				return {
					isError: true,
					content: [{ type: "text", text: JSON.stringify({ ok: false, code: "unauthorized", actionSent: "no" }) }],
					details: { code: "unauthorized", actionSent: "no" },
				};
			},
			async (snapshotFor) => {
				const contexts = await runRecordedTurn(snapshotFor(input), [
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[],
				]);
				expect(hostCalls).toEqual(["click"]);
				expect(contexts[1]?.tools ?? []).toEqual([]);
				expect(contexts[1]?.systemPrompt ?? "").toContain("halted for this turn");
			},
		);
	});

	it("continues from an unsent UIA failure through a fresh visual reference when the model can see images", async () => {
		const hostCalls: ComputerUseInput[] = [];
		const image = {
			type: "image" as const,
			data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aGdUAAAAASUVORK5CYII=",
			mimeType: "image/png",
		};
		await withDesktopProvider(
			(input) => {
				hostCalls.push(input);
				if (input.action === "click" && "element" in input)
					return {
						isError: true,
						content: [
							{
								type: "text",
								text: JSON.stringify({ ok: false, code: "uia_pattern_unavailable", actionSent: "no" }),
							},
						],
						details: { code: "uia_pattern_unavailable", actionSent: "no" },
					};
				if (input.action === "observe")
					return {
						content: [
							{
								type: "text",
								text: "Full desktop screenshot; revision=fresh-1; size=2x2; virtual desktop origin=(0,0).",
							},
							image,
						],
						details: { observationId: "fresh-1" },
					};
				return { content: [{ type: "text", text: "ok" }], details: { actionSent: "yes", verified: false } };
			},
			async (snapshotFor) => {
				const contexts = await runRecordedTurn(snapshotFor(input), [
					[["computer_click_element", { snapshotId: "tree", element: 1 }]],
					[["computer_observe", {}]],
					[["computer_click_point", { revision: "fresh-1", x: 1, y: 1 }]],
					[],
				]);
				expect(hostCalls.map(({ action }) => action)).toEqual(["click", "observe", "click"]);
				expect(hostCalls[2]).toMatchObject({ action: "click", revision: "fresh-1", x: 1, y: 1 });
				expect(contexts.at(-1)?.systemPrompt ?? "").not.toContain("halted for this turn");
			},
		);
	});
});

function fakeResponsesStream(observe: boolean): Response {
	const text = { type: "output_text", text: "Done", annotations: [] };
	const item = observe
		? {
				type: "function_call",
				id: "fc_1",
				call_id: "call_1",
				name: "computer_observe",
				arguments: "{}",
				status: "completed",
			}
		: { type: "message", id: "msg_1", role: "assistant", content: [text], status: "completed" };
	const events = [
		{ type: "response.output_item.added", output_index: 0, item: { ...item, status: "in_progress" } },
		...(observe
			? [{ type: "response.function_call_arguments.done", item_id: item.id, output_index: 0, arguments: "{}" }]
			: [{ type: "response.content_part.added", item_id: item.id, output_index: 0, content_index: 0, part: text }]),
		{ type: "response.output_item.done", output_index: 0, item },
		{
			type: "response.completed",
			response: {
				id: "resp_test",
				status: "completed",
				output: [item],
				usage: {
					input_tokens: 2,
					output_tokens: 1,
					total_tokens: 3,
				},
			},
		},
	];
	return new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""), {
		headers: { "content-type": "text/event-stream" },
	});
}

async function withDesktopProvider(
	invoke: (value: ComputerUseInput) => RuntimeToolResult,
	use: (
		snapshotFor: (
			request: SessionInputRequest,
			otherTools?: readonly RuntimeToolDefinition[],
		) => Promise<RuntimeSnapshot>,
	) => Promise<void>,
) {
	const functions = new SessionExtensionFunctionRegistry();
	const signal = new AbortController().signal;
	functions.register(COMPUTER_USE_SCOPE_FUNCTION, (request) =>
		request.action === "admit" && request.requests[0] === input ? "scope-1" : undefined,
	);
	functions.register(COMPUTER_USE_FUNCTION, (request) => invoke(request.input));
	const composition = await SessionExtensionComposition.create({
		functions,
		definitions: [createComputerUseSessionExtension()],
	});
	const feature = composition.features[0];
	if (!feature) throw new Error("Missing feature");
	const prepared = await feature.prepare({ signal });
	try {
		const provider = (await prepared.contribute({ signal })).modelCallProviders?.[0];
		await use(async (request, otherTools = []) => {
			const scope = await provider?.bindForTurn?.({
				sessionId: identity.sessionId,
				operationId: identity.turnId,
				reason: "turn",
				request,
				signal,
			});
			if (!scope) throw new Error("Missing turn contribution");
			return {
				id: "snapshot",
				instructions: [],
				tools: new Map(otherTools.map((tool) => [tool.name, tool])),
				modelCallProviders: [scope],
				contextProviders: [],
				modelCallFrameComposer: {
					async compose({ frame }) {
						// Real composition can contribute additional tools. They must not re-open a restricted call.
						return {
							...frame,
							tools: new Map([...frame.tools, ...otherTools.map((tool) => [tool.name, tool] as const)]),
						};
					},
				},
				contextStrategy: {
					async prepare(value) {
						return { messages: value.messages, estimatedTokens: 0 };
					},
				},
				toolPolicy: { authorize: async () => true },
				tokenBudget: 8_000,
				reservedOutputTokens: 1_000,
				observers: [],
			};
		});
	} finally {
		await prepared.dispose();
		await composition.dispose();
		functions.close();
	}
}

const recordedModel: Model<"openai-responses"> = {
	id: "recorded-model",
	name: "Recorded Model",
	api: "openai-responses",
	provider: "openai",
	baseUrl: "https://example.invalid",
	reasoning: false,
	input: ["text", "image"],
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	contextWindow: 8_000,
	maxTokens: 1_000,
};

async function runRecordedTurn(
	snapshot: Promise<RuntimeSnapshot>,
	replies: readonly (readonly (readonly [string, Record<string, unknown>])[])[],
): Promise<Context[]> {
	const contexts: Context[] = [];
	const engine = new AgentCoreTurnEngine({
		model: recordedModel,
		streamFn: (_model, context) => {
			const round = contexts.length;
			contexts.push(context);
			const reply = replies[round];
			if (!reply) throw new Error(`Unexpected model call ${round}`);
			const stopReason = reply.length ? "toolUse" : "stop";
			const content: AssistantMessage["content"] = reply.length
				? reply.map(([name, args], index) => ({
						type: "toolCall",
						id: `call-${round}-${index}`,
						name,
						arguments: args,
					}))
				: [{ type: "text", text: "done" }];
			const stream = new AssistantMessageEventStream();
			queueMicrotask(() =>
				stream.push({
					type: "done",
					reason: stopReason,
					message: {
						role: "assistant",
						content,
						api: recordedModel.api,
						provider: recordedModel.provider,
						model: recordedModel.id,
						usage: {
							input: 1,
							output: 1,
							cacheRead: 0,
							cacheWrite: 0,
							totalTokens: 2,
							cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
						},
						stopReason,
						timestamp: round + 2,
					},
				}),
			);
			return stream;
		},
	});
	for await (const event of engine.execute({
		...identity,
		snapshot: await snapshot,
		messages: [{ role: "user", content: input.displayText, timestamp: 1 }],
		signal: new AbortController().signal,
	})) {
		if (event.type === "completed") expect(event.stopReason).toBe("stop");
	}
	return contexts;
}
