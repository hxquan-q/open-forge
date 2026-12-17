// Modified by The Open Forge contributors.
import type { AIResponseValidationDetails } from "@vetta/ai";
import type { ErrorEvent } from "@vetta/runtime-core";
import { describe, expect, it, vi } from "vitest";
import {
	logProviderFailureObservation,
	logRuntimeSessionError,
	sanitizeRuntimeErrorMessage,
} from "./session-error-logger.js";

describe("runtime session error logger", () => {
	it("记录最终 Provider 错误的白名单诊断字段", () => {
		const error = vi.fn();
		logRuntimeSessionError(
			{
				schemaVersion: 1,
				sessionId: "session-1",
				eventId: "event-1",
				timestamp: 1,
				source: "agent",
				type: "error",
				retryAttempts: 2,
				error: {
					code: "RATE_LIMITED",
					message: "HTTP 429: quota exceeded",
					retryable: true,
					origin: "provider",
					details: {
						statusCode: 429,
						provider: "openai",
						modelId: "gpt-test",
						requestId: "request-1",
						providerCode: "rate_limit_exceeded",
					},
				},
			} satisfies ErrorEvent,
			{ error },
		);

		expect(error).toHaveBeenCalledWith("[agent-runtime] turn failed", {
			sessionId: "session-1",
			eventId: "event-1",
			source: "agent",
			code: "RATE_LIMITED",
			origin: "provider",
			retryable: true,
			retryAttempts: 2,
			message: "HTTP 429: quota exceeded",
			statusCode: 429,
			provider: "openai",
			modelId: "gpt-test",
			requestId: "request-1",
			providerCode: "rate_limit_exceeded",
		});
	});

	it("records bounded validation and persistence diagnostics on the final failure", () => {
		const logged: unknown[][] = [];
		const error = (...args: unknown[]) => {
			logged.push(args);
		};
		const validation: AIResponseValidationDetails = {
			payloadType: "response.output_text.delta",
			stage: "wire_shape",
			transport: "sse",
			eventType: "response.output_text.delta",
			eventSequence: 3,
			errors: [{ path: "/delta", message: "Expected string", expected: "string", actual: "object" }],
		};
		const persistence = {
			code: "conversation_invalid_event",
			stage: "validate_event",
			path: "/message/role",
			message: "Missing message role",
		};
		logRuntimeSessionError(
			{
				schemaVersion: 1,
				sessionId: "session-1",
				eventId: "event-1",
				timestamp: 1,
				source: "runtime-core",
				type: "error",
				error: {
					code: "AI_RESPONSE_VALIDATION_FAILED",
					message: "failed",
					retryable: false,
					origin: "provider",
					details: { provider: "test", modelId: "test-model", responseValidation: validation },
					persistence,
				},
			} satisfies ErrorEvent,
			{ error },
		);

		expect(logged).toEqual([
			[
				"[agent-runtime] turn failed",
				{
					sessionId: "session-1",
					eventId: "event-1",
					source: "runtime-core",
					code: "AI_RESPONSE_VALIDATION_FAILED",
					origin: "provider",
					retryable: false,
					retryAttempts: 0,
					message: "failed",
					provider: "test",
					modelId: "test-model",
					responseValidation: validation,
					persistence,
				},
			],
		]);
	});

	it("records a sanitized provider failure observation without raw frames, prompts, or tool arguments", () => {
		const logged: unknown[][] = [];
		const error = (...args: unknown[]) => {
			logged.push(args);
		};
		const validation: AIResponseValidationDetails = {
			payloadType: "response.output_text.delta",
			stage: "wire_shape",
			transport: "sse",
			eventType: "response.output_text.delta",
			eventSequence: 3,
			errors: [{ path: "/delta", message: "Expected string", expected: "string", actual: "object" }],
		};
		logProviderFailureObservation(
			{
				code: "AI_RESPONSE_VALIDATION_FAILED",
				message: "Authorization: Bearer secret-token",
				retryable: false,
				phase: "stream",
				provider: "test",
				model: "test-model",
				api: "openai-responses",
				providerCode: "provider_failed",
				requestId: "request-1",
				transport: "sse",
				responseValidation: validation,
				persistence: {
					code: "conversation_invalid_event",
					stage: "validate_event",
					path: "/message/role",
					message: "Missing message role token=hidden-value",
					prompt: "leak-prompt",
				},
				prompt: "leak-prompt",
				toolArguments: { secret: "leak-arguments" },
				rawFrame: "leak-frame",
				credentials: "leak-credential",
			},
			{ error },
			{ sessionId: "session-1", turnId: "turn-1", modelCallId: "turn-1:model-call:1", traceId: "trace-1" },
		);

		expect(logged).toEqual([
			[
				"[runtime-provider] failure",
				{
					sessionId: "session-1",
					turnId: "turn-1",
					modelCallId: "turn-1:model-call:1",
					traceId: "trace-1",
					code: "AI_RESPONSE_VALIDATION_FAILED",
					message: "Authorization: [REDACTED] [REDACTED]",
					retryable: false,
					phase: "stream",
					provider: "test",
					model: "test-model",
					api: "openai-responses",
					providerCode: "provider_failed",
					requestId: "request-1",
					transport: "sse",
					responseValidation: validation,
					persistence: {
						code: "conversation_invalid_event",
						stage: "validate_event",
						path: "/message/role",
						message: "Missing message role token=[REDACTED]",
					},
				},
			],
		]);
		const serialized = JSON.stringify(logged[0]?.[1]);
		expect(serialized).not.toContain("secret-token");
		expect(serialized).not.toContain("leak-prompt");
		expect(serialized).not.toContain("leak-arguments");
		expect(serialized).not.toContain("leak-frame");
		expect(serialized).not.toContain("leak-credential");
		expect(serialized).not.toContain("hidden-value");
	});

	it("drops response-validation diagnostics that carry unknown or raw fields", () => {
		const error = vi.fn();
		logProviderFailureObservation(
			{
				code: "AI_RESPONSE_VALIDATION_FAILED",
				message: "failed",
				retryable: false,
				phase: "stream",
				responseValidation: {
					payloadType: "response.output_text.delta",
					stage: "wire_shape",
					errors: [{ path: "/delta", message: "Expected string", received: "raw-frame-value" }],
				},
			},
			{ error },
		);

		const logged = error.mock.calls[0]?.[1] as Record<string, unknown>;
		expect(logged).not.toHaveProperty("responseValidation");
		expect(JSON.stringify(logged)).not.toContain("raw-frame-value");
	});

	it("脱敏凭证并限制错误消息长度", () => {
		const sanitized = sanitizeRuntimeErrorMessage(
			`Authorization: Bearer secret-value api_key=plain sk-1234567890 ${"x".repeat(3_000)}`,
		);

		expect(sanitized).not.toContain("secret-value");
		expect(sanitized).not.toContain("plain");
		expect(sanitized).not.toContain("sk-1234567890");
		expect(sanitized).toContain("[REDACTED]");
		expect(sanitized.endsWith("…")).toBe(true);
		expect(sanitized.length).toBe(2_049);
	});
});
