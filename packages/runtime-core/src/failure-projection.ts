// Modified by The Open Forge contributors.
import { type AIErrorDetails, aiErrorDiagnostics, getAIErrorDetails, isAIError } from "@vetta/ai";
import type { RuntimeFailure, RuntimeFailureOrigin } from "./failure-contract.js";

/**
 * Projects an arbitrary boundary error into the Runtime failure contract.
 * Provider errors retain their structured AI diagnostics; non-AI errors get a
 * conservative runtime projection so observation producers do not invent local
 * error shapes or retry classifiers.
 */
export function runtimeFailureFromError(
	error: unknown,
	options: {
		readonly origin?: RuntimeFailureOrigin;
		readonly code?: string;
		readonly retryable?: boolean;
	} = {},
): RuntimeFailure {
	if (isAIError(error)) {
		return runtimeFailureFromAIErrorDetails(getAIErrorDetails(error));
	}

	const message = error instanceof Error ? error.message : String(error);
	return {
		code: options.code ?? "INTERNAL_ERROR",
		message,
		retryable: options.retryable ?? false,
		origin: options.origin ?? "runtime",
	};
}

/** Projects an already sanitized AI error across the Runtime boundary. */
export function runtimeFailureFromAIErrorDetails(details: AIErrorDetails): RuntimeFailure {
	return {
		code: details.code,
		message: details.message,
		retryable: details.retryable,
		origin: "provider",
		details: aiErrorDiagnostics(details),
	};
}
