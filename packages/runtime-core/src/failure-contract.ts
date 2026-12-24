// Modified by The Open Forge contributors.
import { type AIProviderFailureDiagnostics, readAIProviderFailureDiagnostics } from "@vetta/ai";

export type RuntimeFailureOrigin = "runtime" | "provider" | "tool" | "extension";

/** A failure to durably record a fact, kept separate from the originating failure. */
export interface RuntimePersistenceFailure {
	readonly code: string;
	readonly stage: string;
	readonly path?: string;
	readonly message?: string;
}

/** Safe process-owner fields for a generic Session ownership conflict. */
export interface RuntimeFailureLockHolder {
	readonly pid: number;
	readonly hostname: string;
	readonly openedAt: string;
}

/** Safe diagnostic fields shared by persisted Turn failures and host events. */
export interface RuntimeFailureDetails extends AIProviderFailureDiagnostics {
	readonly lockHolder?: RuntimeFailureLockHolder;
}

/** Current in-process failure contract. */
export interface RuntimeFailure {
	readonly code: string;
	readonly message: string;
	readonly retryable: boolean;
	readonly origin: RuntimeFailureOrigin;
	readonly details?: RuntimeFailureDetails;
	/**
	 * Present when the turn also failed to persist a message or terminal fact.
	 * It never replaces the original provider code/origin/retryability.
	 */
	readonly persistence?: RuntimePersistenceFailure;
}

/** Persisted records predate structured retry and origin fields, so they remain optional on read. */
export interface RecordedRuntimeFailure {
	readonly code: string;
	readonly message: string;
	readonly retryable?: boolean;
	readonly origin?: RuntimeFailureOrigin;
	readonly details?: RuntimeFailureDetails;
	readonly persistence?: RuntimePersistenceFailure;
}

/**
 * Narrows an untrusted boundary value to the safe Runtime failure contract.
 * Error messages are retained for execution/event compatibility; Observation
 * producers must project only code/origin and other explicitly safe fields.
 */
export function readRuntimeFailure(value: unknown): RuntimeFailure | undefined {
	if (!value || typeof value !== "object") return undefined;
	const candidate = value as Record<string, unknown>;
	if (
		typeof candidate.code !== "string" ||
		typeof candidate.message !== "string" ||
		typeof candidate.retryable !== "boolean" ||
		!isRuntimeFailureOrigin(candidate.origin)
	) {
		return undefined;
	}
	const details = readRuntimeFailureDetails(candidate.details);
	if (candidate.details !== undefined && !details) return undefined;
	const persistence = readRuntimePersistenceFailure(candidate.persistence);
	if (candidate.persistence !== undefined && !persistence) return undefined;
	return {
		code: candidate.code,
		message: candidate.message,
		retryable: candidate.retryable,
		origin: candidate.origin,
		...(details ? { details } : {}),
		...(persistence ? { persistence } : {}),
	};
}

export function readRuntimePersistenceFailure(value: unknown): RuntimePersistenceFailure | undefined {
	if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
	const candidate = value as Record<string, unknown>;
	if (
		typeof candidate.code !== "string" ||
		typeof candidate.stage !== "string" ||
		(candidate.path !== undefined && typeof candidate.path !== "string") ||
		(candidate.message !== undefined && typeof candidate.message !== "string")
	)
		return undefined;
	return {
		code: candidate.code,
		stage: candidate.stage,
		...(candidate.path === undefined ? {} : { path: candidate.path }),
		...(candidate.message === undefined ? {} : { message: candidate.message }),
	};
}

export function readRuntimeFailureDetails(value: unknown): RuntimeFailureDetails | undefined {
	const provider = readAIProviderFailureDiagnostics(value);
	if (!provider) return undefined;
	const candidate = value as Record<string, unknown>;
	if (candidate.lockHolder === undefined) return provider;
	return isRuntimeFailureLockHolder(candidate.lockHolder)
		? { ...provider, lockHolder: candidate.lockHolder }
		: undefined;
}

function isRuntimeFailureLockHolder(value: unknown): value is RuntimeFailureLockHolder {
	if (!value || typeof value !== "object") return false;
	const candidate = value as Record<string, unknown>;
	return (
		typeof candidate.pid === "number" &&
		typeof candidate.hostname === "string" &&
		typeof candidate.openedAt === "string"
	);
}

function isRuntimeFailureOrigin(value: unknown): value is RuntimeFailureOrigin {
	return value === "runtime" || value === "provider" || value === "tool" || value === "extension";
}
