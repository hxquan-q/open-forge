// Copyright The Open Forge contributors.
import type { ResponseStreamEvent } from "openai/resources/responses/responses.js";
import { describe, expect, it } from "vitest";
import { type AIErrorDetails, getAIErrorDetails, isAIError } from "../src/protocol/index.js";
import { openAIResponsesAdapter } from "../src/providers/openai-responses.js";
import { processResponsesStream } from "../src/providers/openai-responses-shared.js";
import type { LanguageModelStreamEvent, ModelStreamResponse } from "../src/runtime/language-model-adapter.js";
import { sseFrames } from "../src/testing/provider-stream-fixtures.js";
import {
	createControlledSseResponse,
	createProviderTestTransport,
	sseResponse,
} from "../src/testing/provider-test-transport.js";
import type { AssistantMessage, Context, Model } from "../src/types.js";

const MODEL: Model<"openai-responses"> = {
	id: "test-model",
	name: "Test Model",
	api: "openai-responses",
	provider: "test",
	baseUrl: "https://example.test",
	reasoning: false,
	input: ["text"],
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	contextWindow: 8_000,
	maxTokens: 1_000,
};

const CONTEXT: Context = {
	systemPrompt: "Be concise.",
	messages: [{ role: "user", content: "Hello", timestamp: 1 }],
};

describe("OpenAI Responses stream failure diagnostics", () => {
	it("keeps legal text and thinking, drops unfinished tool calls, and reports the wire failure", async () => {
		const output = createOutput();
		const pushed: LanguageModelStreamEvent[] = [];
		const events = [
			reasoningAdded(0, "rs-1"),
			{ type: "response.reasoning_summary_text.delta", output_index: 0, item_id: "rs-1", delta: "plan" },
			messageAdded(1, "msg-1"),
			{ type: "response.output_text.delta", output_index: 1, item_id: "msg-1", delta: "partial answer" },
			toolAdded(2),
			{
				type: "response.function_call_arguments.delta",
				output_index: 2,
				item_id: "fc-1",
				delta: '{"query":',
			},
			{ type: "response.output_text.delta", output_index: 1, item_id: "msg-1", delta: 42 },
		];

		const error = await captureRejection(
			processResponsesStream(toAsyncIterable(events), output, { push: (event) => pushed.push(event) }, MODEL, {
				transport: "sse",
				requestId: "req-partial",
			}),
		);

		expect(isAIError(error)).toBe(true);
		const details = getAIErrorDetails(error as never);
		expect(details).toMatchObject({
			code: "AI_RESPONSE_VALIDATION_FAILED",
			provider: "test",
			modelId: "test-model",
			requestId: "req-partial",
			phase: "stream",
			retryable: false,
			responseValidation: {
				payloadType: "response.output_text.delta",
				stage: "wire_shape",
				transport: "sse",
				eventType: "response.output_text.delta",
				eventSequence: 7,
				errors: [
					{
						path: "/delta",
						message: "Expected string",
						expected: "string",
						actual: "number",
					},
				],
			},
		});
		expect(output.content).toMatchObject([
			{ type: "thinking", thinking: "plan" },
			{ type: "text", text: "partial answer" },
		]);
		expect(output.content.some((block) => block.type === "toolCall")).toBe(false);
		expect(pushed.some((event) => event.type === "toolcall_end")).toBe(false);
		expect(pushed.some((event) => event.type === "toolcall_delta")).toBe(true);
	});

	it.each([
		["response.function_call_arguments.done", "/arguments"],
		["response.output_item.done", "/item/arguments"],
	])("rejects malformed final tool arguments at %s", async (eventType, path) => {
		const output = createOutput();
		const pushed: LanguageModelStreamEvent[] = [];
		const events =
			eventType === "response.function_call_arguments.done"
				? [
						toolAdded(0),
						{
							type: "response.function_call_arguments.done",
							output_index: 0,
							arguments: "{not-json",
						},
					]
				: [toolAdded(0), toolDone(0, "{not-json")];

		const error = await captureRejection(
			processResponsesStream(toAsyncIterable(events), output, { push: (event) => pushed.push(event) }, MODEL),
		);

		expect(isAIError(error)).toBe(true);
		expect(getAIErrorDetails(error as never)).toMatchObject({
			code: "AI_STREAM_PROTOCOL_FAILED",
			retryable: false,
			responseValidation: {
				payloadType: "OpenAI Responses stream event",
				stage: "stream_state",
				eventType,
				eventSequence: 2,
				errors: [
					{
						path,
						message: "Final tool arguments are malformed JSON",
						expected: "JSON object",
						actual: "string",
					},
				],
			},
		});
		expect(output.content.some((block) => block.type === "toolCall")).toBe(false);
		expect(pushed.some((event) => event.type === "toolcall_end")).toBe(false);
	});

	it.each([
		["null", "null"],
		["[]", "array"],
		['"text"', "string"],
		["42", "number"],
		["true", "boolean"],
	])("rejects non-object final tool arguments %s instead of substituting {}", async (argumentsJson, actual) => {
		const output = createOutput();
		const pushed: LanguageModelStreamEvent[] = [];
		const events = [
			toolAdded(0),
			{
				type: "response.function_call_arguments.done",
				output_index: 0,
				arguments: argumentsJson,
			},
		];

		const error = await captureRejection(
			processResponsesStream(toAsyncIterable(events), output, { push: (event) => pushed.push(event) }, MODEL),
		);

		expect(isAIError(error)).toBe(true);
		expect(getAIErrorDetails(error as never)).toMatchObject({
			code: "AI_STREAM_PROTOCOL_FAILED",
			retryable: false,
			responseValidation: {
				payloadType: "OpenAI Responses stream event",
				stage: "stream_state",
				eventType: "response.function_call_arguments.done",
				eventSequence: 2,
				errors: [
					{
						path: "/arguments",
						message: "Final tool arguments must be an object",
						expected: "object",
						actual,
					},
				],
			},
		});
		expect(output.content).toEqual([]);
		expect(pushed.some((event) => event.type === "toolcall_end")).toBe(false);
	});

	it("rejects non-object arguments on output_item.done too", async () => {
		const output = createOutput();
		const events = [toolAdded(0), toolDone(0, "[]")];

		const error = await captureRejection(
			processResponsesStream(toAsyncIterable(events), output, { push() {} }, MODEL),
		);

		expect(getAIErrorDetails(error as never)).toMatchObject({
			code: "AI_STREAM_PROTOCOL_FAILED",
			responseValidation: {
				stage: "stream_state",
				eventType: "response.output_item.done",
				errors: [
					{
						path: "/item/arguments",
						message: "Final tool arguments must be an object",
						expected: "object",
						actual: "array",
					},
				],
			},
		});
		expect(output.content).toEqual([]);
	});

	it("keeps valid tool calls unchanged and does not report a provider failure", async () => {
		const failures: AIErrorDetails[] = [];
		const transport = createProviderTestTransport([responsesSse(toolEvents())]);

		const response = await openAIResponsesAdapter.stream({
			model: MODEL,
			context: CONTEXT,
			options: {
				apiKey: "test",
				fetch: transport.fetch,
				onProviderFailure: (details) => failures.push(details),
			},
		});
		const events: LanguageModelStreamEvent[] = [];
		for await (const event of response.events) events.push(event);
		const result = await response.result;

		expect(result.content).toEqual([
			{
				type: "toolCall",
				id: "call-1|fc-1",
				name: "lookup",
				arguments: { query: "test" },
			},
		]);
		expect(result.stopReason).toBe("toolUse");
		expect(events.map((event) => event.type)).toContain("toolcall_end");
		expect(failures).toEqual([]);
	});

	it("classifies malformed SSE JSON with sequence, transport, and request id", async () => {
		const transport = createProviderTestTransport([
			sseResponse([{ data: messageAdded(0, "msg-1") }, { data: "{not-json" }], {
				headers: { "x-request-id": "req-json" },
			}),
		]);
		const response = await openAIResponsesAdapter.stream({
			model: MODEL,
			context: CONTEXT,
			options: { apiKey: "test", fetch: transport.fetch },
		});

		const { resultError } = await settleResponse(response);

		expect(getAIErrorDetails(resultError as never)).toMatchObject({
			code: "AI_RESPONSE_VALIDATION_FAILED",
			phase: "decode",
			provider: "test",
			modelId: "test-model",
			requestId: "req-json",
			retryable: false,
			responseValidation: {
				payloadType: "OpenAI Responses stream event",
				stage: "json_decode",
				transport: "sse",
				eventSequence: 2,
				errors: [{ path: "/", expected: "JSON", actual: "string", message: "Malformed JSON" }],
			},
		});
	});

	it("reports only allowlisted event types and never echoes unknown event values", async () => {
		const output = createOutput();
		const events = [
			{ type: "response.vendor.secret_event", token: "super-secret-token" },
			{ type: "response.output_text.delta", output_index: 0, delta: { secret: "super-secret-token" } },
		];

		const error = await captureRejection(
			processResponsesStream(toAsyncIterable(events), output, { push() {} }, MODEL),
		);

		const details = getAIErrorDetails(error as never);
		expect(details).toMatchObject({
			code: "AI_RESPONSE_VALIDATION_FAILED",
			responseValidation: {
				payloadType: "response.output_text.delta",
				stage: "wire_shape",
				eventType: "response.output_text.delta",
				eventSequence: 2,
				errors: [
					{
						path: "/delta",
						message: "Expected string",
						expected: "string",
						actual: "object",
					},
				],
			},
		});
		expect(JSON.stringify(details)).not.toContain("super-secret-token");
		expect(JSON.stringify(details)).not.toContain("response.vendor.secret_event");
	});

	it("omits eventType when the failing frame carries an unknown or non-string type", async () => {
		const output = createOutput();
		const events = [{ type: 123, secret: "super-secret-token" }];

		const error = await captureRejection(
			processResponsesStream(toAsyncIterable(events), output, { push() {} }, MODEL),
		);

		const details = getAIErrorDetails(error as never);
		expect(details).toMatchObject({
			code: "AI_RESPONSE_VALIDATION_FAILED",
			responseValidation: {
				payloadType: "OpenAI Responses stream event",
				stage: "wire_shape",
				eventSequence: 1,
				errors: [{ path: "/type", message: "Expected string", expected: "string", actual: "number" }],
			},
		});
		expect(details?.responseValidation).not.toHaveProperty("eventType");
		expect(JSON.stringify(details)).not.toContain("super-secret-token");
	});

	it("notifies onProviderFailure once with sanitized details and ignores observer errors", async () => {
		const transport = createProviderTestTransport([
			responsesSse([
				messageAdded(0, "msg-1"),
				{ type: "response.output_text.delta", output_index: 0, item_id: "msg-1", delta: { raw: "leak" } },
			]),
		]);
		const failures: AIErrorDetails[] = [];
		const response = await openAIResponsesAdapter.stream({
			model: MODEL,
			context: CONTEXT,
			options: {
				apiKey: "test",
				fetch: transport.fetch,
				onProviderFailure: (details) => {
					failures.push(details);
					throw new Error("observer exploded");
				},
			},
		});

		const { eventError, resultError } = await settleResponse(response);

		expect(eventError).toMatchObject({ code: "AI_RESPONSE_VALIDATION_FAILED" });
		expect(resultError).toMatchObject({ code: "AI_RESPONSE_VALIDATION_FAILED" });
		expect(failures).toHaveLength(1);
		expect(failures[0]).toMatchObject({
			code: "AI_RESPONSE_VALIDATION_FAILED",
			provider: "test",
			modelId: "test-model",
			responseValidation: {
				payloadType: "response.output_text.delta",
				stage: "wire_shape",
				eventType: "response.output_text.delta",
				eventSequence: 2,
				errors: [{ path: "/delta", message: "Expected string", expected: "string", actual: "object" }],
			},
		});
		expect(JSON.stringify(failures)).not.toContain("leak");
		expect(failures[0]).not.toHaveProperty("metadata");
	});

	it("preserves partial output on abort and does not report a provider failure", async () => {
		const controlled = createControlledSseResponse();
		const controller = new AbortController();
		const transport = createProviderTestTransport([
			(request) => {
				request.signal.addEventListener(
					"abort",
					() => controlled.fail(new DOMException("The operation was aborted", "AbortError")),
					{ once: true },
				);
				return controlled.response;
			},
		]);
		const failures: AIErrorDetails[] = [];
		const response = await openAIResponsesAdapter.stream({
			model: MODEL,
			context: CONTEXT,
			options: {
				apiKey: "test",
				fetch: transport.fetch,
				signal: controller.signal,
				onProviderFailure: (details) => failures.push(details),
			},
		});
		const iterator = response.events[Symbol.asyncIterator]();
		const events: LanguageModelStreamEvent[] = [];
		const first = await iterator.next();
		expect(first.value).toMatchObject({ type: "start" });
		if (first.value) events.push(first.value);
		controlled.emit({ data: messageAdded(0, "msg-1") });
		controlled.emit({
			data: { type: "response.output_text.delta", output_index: 0, item_id: "msg-1", delta: "partial answer" },
		});
		controlled.emit({ data: toolAdded(1) });
		controlled.emit({
			data: {
				type: "response.function_call_arguments.delta",
				output_index: 1,
				item_id: "fc-1",
				delta: '{"query":',
			},
		});
		while (!events.some((event) => event.type === "toolcall_delta")) {
			const step = await iterator.next();
			if (step.done) break;
			events.push(step.value);
		}

		controller.abort();
		let streamError: unknown;
		try {
			while (true) {
				const step = await iterator.next();
				if (step.done) break;
				events.push(step.value);
			}
		} catch (error) {
			streamError = error;
		}
		const [resultSettlement] = await Promise.allSettled([response.result]);

		expect(streamError).toMatchObject({ code: "AI_ABORTED" });
		expect(resultSettlement).toMatchObject({ status: "rejected", reason: { code: "AI_ABORTED" } });
		const terminal = events.at(-1);
		expect(terminal).toMatchObject({ type: "error", reason: "aborted" });
		const terminalMessage = (terminal as { error?: AssistantMessage }).error;
		expect(terminalMessage?.content).toMatchObject([{ type: "text", text: "partial answer" }]);
		expect(terminalMessage?.content.some((block) => block.type === "toolCall")).toBe(false);
		expect(failures).toEqual([]);
	});
});

function createOutput(): AssistantMessage {
	return {
		role: "assistant",
		content: [],
		api: "openai-responses",
		provider: "test",
		model: "test-model",
		usage: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 0,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "stop",
		timestamp: 1,
	};
}

async function* toAsyncIterable(events: readonly unknown[]): AsyncIterable<ResponseStreamEvent> {
	for (const event of events) yield event as ResponseStreamEvent;
}

async function captureRejection(promise: Promise<unknown>): Promise<unknown> {
	try {
		await promise;
	} catch (error) {
		return error;
	}
	throw new Error("Expected promise to reject");
}

async function settleResponse(response: ModelStreamResponse): Promise<{ eventError: unknown; resultError: unknown }> {
	const [eventSettlement, resultSettlement] = await Promise.allSettled([
		(async () => {
			for await (const _event of response.events) {
				// drain
			}
		})(),
		response.result,
	]);
	return {
		eventError: eventSettlement.status === "rejected" ? eventSettlement.reason : undefined,
		resultError: resultSettlement.status === "rejected" ? resultSettlement.reason : undefined,
	};
}

function responsesSse(events: readonly unknown[]): Response {
	return sseResponse(sseFrames(events));
}

function reasoningAdded(outputIndex: number, id: string): unknown {
	return {
		type: "response.output_item.added",
		output_index: outputIndex,
		item: { type: "reasoning", id, summary: [] },
	};
}

function messageAdded(outputIndex: number, id: string): unknown {
	return {
		type: "response.output_item.added",
		output_index: outputIndex,
		item: { type: "message", id, role: "assistant", status: "in_progress", content: [] },
	};
}

function toolAdded(outputIndex: number): unknown {
	return {
		type: "response.output_item.added",
		output_index: outputIndex,
		item: {
			type: "function_call",
			id: "fc-1",
			call_id: "call-1",
			name: "lookup",
			arguments: "",
			status: "in_progress",
		},
	};
}

function toolDone(outputIndex: number, argumentsJson: string): unknown {
	return {
		type: "response.output_item.done",
		output_index: outputIndex,
		item: {
			type: "function_call",
			id: "fc-1",
			call_id: "call-1",
			name: "lookup",
			arguments: argumentsJson,
			status: "completed",
		},
	};
}

function toolEvents(): unknown[] {
	return [
		toolAdded(0),
		{ type: "response.function_call_arguments.delta", output_index: 0, item_id: "fc-1", delta: '{"query":' },
		{
			type: "response.function_call_arguments.delta",
			output_index: 0,
			item_id: "fc-1",
			delta: '"test"}',
		},
		{
			type: "response.function_call_arguments.done",
			output_index: 0,
			item_id: "fc-1",
			arguments: '{"query":"test"}',
		},
		toolDone(0, '{"query":"test"}'),
		{
			type: "response.completed",
			response: {
				id: "response-1",
				object: "response",
				status: "completed",
				output: [],
				usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
			},
		},
	];
}
