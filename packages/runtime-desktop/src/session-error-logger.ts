// Modified by The Open Forge contributors.
import { readAIProviderFailureDiagnostics } from "@vetta/ai";
import type { ErrorEvent } from "@vetta/runtime-core";

export function logProviderFailureObservation(
	observation: unknown,
	logger: RuntimeSessionErrorLogger,
	identity: {
		readonly sessionId?: string;
		readonly turnId?: string;
		readonly modelCallId?: string;
		readonly traceId?: string;
	} = {},
): void {
	const record =
		typeof observation === "object" && observation !== null ? (observation as Record<string, unknown>) : {};
	const diagnostics = readAIProviderFailureDiagnostics(record);
	const validation = diagnostics?.responseValidation;
	const persistence = readPersistence(record.persistence);
	const phase =
		diagnostics?.phase ??
		(record.phase === "resolve" ||
		record.phase === "request" ||
		record.phase === "response" ||
		record.phase === "stream" ||
		record.phase === "decode"
			? record.phase
			: undefined);
	const provider = boundedString(record.provider, 120);
	const model = boundedString(record.model, 200);
	const api = boundedString(record.api, 120);
	const providerCode = boundedString(record.providerCode, 120);
	const requestId = boundedString(record.requestId, 200);
	const transport = record.transport === "sse" || record.transport === "websocket" ? record.transport : undefined;
	logger.error("[runtime-provider] failure", {
		...identity,
		...(boundedString(record.code, 120) ? { code: boundedString(record.code, 120) } : {}),
		...(typeof record.message === "string" ? { message: sanitizeRuntimeErrorMessage(record.message) } : {}),
		...(typeof record.retryable === "boolean" ? { retryable: record.retryable } : {}),
		...(phase ? { phase } : {}),
		...(provider ? { provider } : {}),
		...(model ? { model } : {}),
		...(api ? { api } : {}),
		...(providerCode ? { providerCode } : {}),
		...(requestId ? { requestId } : {}),
		...(transport ? { transport } : {}),
		...(validation ? { responseValidation: validation } : {}),
		...(persistence ? { persistence } : {}),
	});
}

function boundedString(value: unknown, maxLength: number): string | undefined {
	return typeof value === "string" && value.length > 0 ? value.slice(0, maxLength) : undefined;
}

function readPersistence(value: unknown) {
	if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
	const candidate = value as Record<string, unknown>;
	if (typeof candidate.code !== "string" || typeof candidate.stage !== "string") return undefined;
	const path = boundedString(candidate.path, 240);
	return {
		code: candidate.code.slice(0, 120),
		stage: candidate.stage.slice(0, 120),
		...(path ? { path } : {}),
		...(typeof candidate.message === "string"
			? { message: sanitizeRuntimeErrorMessage(candidate.message).slice(0, 300) }
			: {}),
	};
}

const MAX_ERROR_MESSAGE_LENGTH = 2_048;

type RuntimeSessionErrorEvent = ErrorEvent;

export interface RuntimeSessionErrorLogger {
	error(message: string, fields: Readonly<Record<string, unknown>>): void;
}

/**
 * 把 Runtime 的最终失败事件投影为隐私安全的结构化日志。
 * 只记录错误合同中的白名单字段，不记录请求体、响应体、prompt 或消息历史。
 */
export function logRuntimeSessionError(event: RuntimeSessionErrorEvent, logger: RuntimeSessionErrorLogger): void {
	const details = readAIProviderFailureDiagnostics(event.error.details);
	const persistence = readPersistence(event.error.persistence);
	logger.error("[agent-runtime] turn failed", {
		sessionId: event.sessionId,
		eventId: event.eventId,
		source: event.source,
		code: event.error.code,
		origin: event.error.origin,
		retryable: event.error.retryable,
		retryAttempts: event.retryAttempts ?? 0,
		message: sanitizeRuntimeErrorMessage(event.error.message),
		...(details?.statusCode === undefined ? {} : { statusCode: details.statusCode }),
		...(details?.provider === undefined ? {} : { provider: details.provider }),
		...(details?.modelId === undefined ? {} : { modelId: details.modelId }),
		...(details?.requestId === undefined ? {} : { requestId: details.requestId }),
		...(details?.providerCode === undefined ? {} : { providerCode: details.providerCode }),
		...(details?.phase === undefined ? {} : { phase: details.phase }),
		...(details?.responseValidation === undefined ? {} : { responseValidation: details.responseValidation }),
		...(persistence === undefined ? {} : { persistence }),
	});
}

export function sanitizeRuntimeErrorMessage(message: string): string {
	const singleLine = message
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
		.replace(/(bearer\s+)[^\s,;]+/gi, "$1[REDACTED]")
		.replace(/\bsk-[a-z0-9_-]{8,}\b/gi, "[REDACTED]")
		.replace(/(["']?(?:api[_-]?key|token|authorization)["']?\s*[:=]\s*["']?)[^"'\s,;}]+/gi, "$1[REDACTED]");
	return singleLine.length <= MAX_ERROR_MESSAGE_LENGTH
		? singleLine
		: `${singleLine.slice(0, MAX_ERROR_MESSAGE_LENGTH)}…`;
}
