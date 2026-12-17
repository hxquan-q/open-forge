// Copyright The Open Forge contributors.
import type { AIResponseValidationDetails } from "@vetta/ai";
import { defineRuntimeObservation } from "../observation/observation.js";

/** Bounded Provider-side diagnostics; emitted independently of conversation persistence. */
export interface RuntimeProviderFailureObservation {
	readonly code?: string;
	readonly message?: string;
	readonly retryable?: boolean;
	readonly phase: "resolve" | "request" | "response" | "stream" | "decode";
	readonly provider?: string;
	readonly model?: string;
	readonly api?: string;
	readonly providerCode?: string;
	readonly requestId?: string;
	readonly transport?: "sse" | "websocket";
	readonly responseValidation?: AIResponseValidationDetails;
	readonly persistence?: {
		readonly code: string;
		readonly stage: string;
		readonly path?: string;
	};
}

export const RUNTIME_PROVIDER_FAILURE_OBSERVATION = defineRuntimeObservation<RuntimeProviderFailureObservation>(
	"runtime.provider",
	"failure",
	"error",
);
