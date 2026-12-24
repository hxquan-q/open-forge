// Modified by The Open Forge contributors.
import { describe, expect, it } from "vitest";
import {
	CONVERSATION_SCHEMA_VERSION,
	isStoredSessionEvent,
	readConversationEventRecord,
} from "../src/conversation/index.js";

const baseFailureEvent = {
	type: "turn.failed" as const,
	sessionId: "session-1",
	turnId: "turn-1",
	error: { code: "EXTENSION_FAILED", message: "failed", retryable: false },
	timestamp: 1,
};

describe("conversation failure origin schema", () => {
	it("accepts the generic extension origin for new writes", () => {
		expect(
			isStoredSessionEvent({
				...baseFailureEvent,
				error: { ...baseFailureEvent.error, origin: "extension" },
			}),
		).toBe(true);
	});

	it("normalizes a historical product-owned origin while reading", () => {
		const record = readConversationEventRecord({
			recordType: "conversation.event",
			schemaVersion: CONVERSATION_SCHEMA_VERSION,
			sequence: 1,
			event: {
				...baseFailureEvent,
				error: { ...baseFailureEvent.error, origin: "mcp" },
			},
			documentEntry: null,
		});

		expect(record?.event).toMatchObject({ type: "turn.failed", error: { origin: "extension" } });
		expect(isStoredSessionEvent(record?.event)).toBe(true);
	});

	it("normalizes historical mcp origin on message.appended failures while reading", () => {
		const record = readConversationEventRecord({
			recordType: "conversation.event",
			schemaVersion: CONVERSATION_SCHEMA_VERSION,
			sequence: 1,
			event: {
				type: "message.appended",
				sessionId: "session-1",
				turnId: "turn-1",
				message: { role: "user", content: "hello", timestamp: 1 },
				failure: { code: "MCP_FAILED", message: "failed", retryable: false, origin: "mcp" },
				timestamp: 1,
			},
			documentEntry: { id: "event-1", parentId: null, timestamp: "2026-01-01T00:00:00.000Z" },
		});

		expect(record?.event).toMatchObject({
			type: "message.appended",
			failure: { code: "MCP_FAILED", origin: "extension" },
		});
		expect(isStoredSessionEvent(record?.event)).toBe(true);
	});

	it("keeps strict v2 base records free of responseValidation and persistence", () => {
		const validation = {
			payloadType: "response.output_text.delta",
			stage: "wire_shape",
			errors: [{ path: "/delta", message: "Expected string", expected: "string", actual: "object" }],
		};
		const assistant = {
			role: "assistant",
			content: [{ type: "text", text: "partial" }],
			api: "openai-responses",
			provider: "openai",
			model: "test-model",
			usage: {
				input: 1,
				output: 1,
				cacheRead: 0,
				cacheWrite: 0,
				totalTokens: 2,
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
			},
			stopReason: "error",
			timestamp: 2,
		};

		expect(
			isStoredSessionEvent({
				type: "message.appended",
				sessionId: "session-1",
				turnId: "turn-1",
				message: {
					...assistant,
					failure: {
						code: "AI_RESPONSE_VALIDATION_FAILED",
						message: "failed",
						retryable: false,
						responseValidation: validation,
					},
				},
				timestamp: 2,
			}),
		).toBe(false);
		expect(
			isStoredSessionEvent({
				type: "message.appended",
				sessionId: "session-1",
				turnId: "turn-1",
				message: assistant,
				failure: {
					code: "AI_RESPONSE_VALIDATION_FAILED",
					message: "failed",
					retryable: false,
					origin: "provider",
					details: { responseValidation: validation },
				},
				timestamp: 2,
			}),
		).toBe(false);
		expect(
			isStoredSessionEvent({
				...baseFailureEvent,
				error: {
					...baseFailureEvent.error,
					origin: "provider",
					details: { responseValidation: validation },
				},
			}),
		).toBe(false);
		expect(
			isStoredSessionEvent({
				...baseFailureEvent,
				error: {
					...baseFailureEvent.error,
					origin: "provider",
					persistence: { code: "conversation_invalid_event", stage: "validate_event", path: "/message/role" },
				},
			}),
		).toBe(false);
	});
});
