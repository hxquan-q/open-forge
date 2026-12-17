// Copyright The Open Forge contributors.
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { type AIResponseValidationDetails, AIResponseValidationSchema } from "@vetta/ai";
import type { StoredSessionEvent } from "@vetta/runtime-core/kernel";
import { CONVERSATION_STORAGE_ERROR_CODES, ConversationStorageError } from "@vetta/runtime-storage/conversation";
import { nodeErrorCode } from "./node-error-code.js";

const PersistenceFailureSchema = Type.Object(
	{
		code: Type.String({ minLength: 1, maxLength: 120 }),
		stage: Type.String({ minLength: 1, maxLength: 120 }),
		path: Type.Optional(Type.String({ minLength: 1, maxLength: 240 })),
		message: Type.Optional(Type.String({ minLength: 1, maxLength: 300 })),
	},
	{ additionalProperties: false },
);
const AttachmentSchema = Type.Object(
	{
		assistant: Type.Optional(AIResponseValidationSchema),
		appended: Type.Optional(AIResponseValidationSchema),
		terminal: Type.Optional(AIResponseValidationSchema),
		seedMessages: Type.Optional(
			Type.Record(Type.String({ pattern: "^(0|[1-9][0-9]*)$" }), AIResponseValidationSchema),
		),
		persistence: Type.Optional(PersistenceFailureSchema),
	},
	{ additionalProperties: false },
);
const DiagnosticFileSchema = Type.Object(
	{
		version: Type.Literal(1),
		records: Type.Record(Type.String({ pattern: "^[0-9a-f]{64}$" }), AttachmentSchema),
	},
	{ additionalProperties: false },
);

type Attachment = {
	assistant?: AIResponseValidationDetails;
	appended?: AIResponseValidationDetails;
	terminal?: AIResponseValidationDetails;
	seedMessages?: Record<string, AIResponseValidationDetails>;
	persistence?: { code: string; stage: string; path?: string; message?: string };
};
export type ConversationFailureDiagnostics = Record<string, Attachment>;

export function failureDiagnosticsPath(sessionPath: string): string {
	return `${sessionPath}.failure-diagnostics.json`;
}

function fingerprint(rawRecord: unknown): string {
	return createHash("sha256").update(JSON.stringify(rawRecord)).digest("hex");
}

export function diagnosticForRecord(index: ConversationFailureDiagnostics, rawRecord: unknown): Attachment | undefined {
	return Object.keys(index).length ? index[fingerprint(rawRecord)] : undefined;
}

function readIndex(text: string): ConversationFailureDiagnostics {
	let parsed: unknown;
	try {
		parsed = JSON.parse(text);
	} catch {
		throw new ConversationStorageError(CONVERSATION_STORAGE_ERROR_CODES.CORRUPT, "Invalid failure diagnostics JSON");
	}
	if (!Value.Check(DiagnosticFileSchema, parsed)) {
		throw new ConversationStorageError(
			CONVERSATION_STORAGE_ERROR_CODES.CORRUPT,
			"Invalid failure diagnostics schema",
		);
	}
	return parsed.records;
}

export function readFailureDiagnosticsSync(path: string): ConversationFailureDiagnostics {
	try {
		return readIndex(readFileSync(failureDiagnosticsPath(path), "utf8"));
	} catch (error) {
		if (nodeErrorCode(error) === "ENOENT") return {};
		throw error;
	}
}

export async function readFailureDiagnostics(path: string): Promise<ConversationFailureDiagnostics> {
	try {
		return readIndex(await readFile(failureDiagnosticsPath(path), "utf8"));
	} catch (error) {
		if (nodeErrorCode(error) === "ENOENT") return {};
		throw error;
	}
}

/** Called under the conversation write lock, before the corresponding base records are visible. */
export async function prepareFailureDiagnostics(
	path: string,
	additions: ConversationFailureDiagnostics,
): Promise<void> {
	if (!Object.keys(additions).length) return;
	const records = { ...(await readFailureDiagnostics(path)), ...additions };
	const target = failureDiagnosticsPath(path);
	const temporary = `${target}.${randomUUID()}.tmp`;
	try {
		await writeFile(temporary, JSON.stringify({ version: 1, records }), { encoding: "utf8", flag: "wx" });
		await rename(temporary, target);
	} catch (error) {
		await rm(temporary, { force: true });
		throw new ConversationStorageError(
			CONVERSATION_STORAGE_ERROR_CODES.INVALID_EVENT,
			"Could not prepare conversation failure diagnostics",
			{ cause: error },
		);
	}
}

type DiagnosticCarrier = { readonly responseValidation?: unknown };

function separate<T extends DiagnosticCarrier>(
	failure: T,
	path: string,
): { base: Omit<T, "responseValidation">; diagnostic?: AIResponseValidationDetails } {
	const { responseValidation, ...base } = failure;
	if (responseValidation === undefined) return { base };
	if (!Value.Check(AIResponseValidationSchema, responseValidation)) {
		const field = Value.Errors(AIResponseValidationSchema, responseValidation).First();
		throw new ConversationStorageError(
			CONVERSATION_STORAGE_ERROR_CODES.INVALID_EVENT,
			`Invalid failure diagnostics at ${path}${field?.path ?? ""}`,
			{ stage: "prepare_diagnostics", path: `${path}${field?.path ?? ""}` },
		);
	}
	return { base, diagnostic: responseValidation };
}

function separatePersistence(value: unknown, path: string) {
	if (!Value.Check(PersistenceFailureSchema, value)) {
		const field = Value.Errors(PersistenceFailureSchema, value).First();
		throw new ConversationStorageError(
			CONVERSATION_STORAGE_ERROR_CODES.INVALID_EVENT,
			`Invalid persistence diagnostics at ${path}${field?.path ?? ""}`,
			{ stage: "prepare_diagnostics", path: `${path}${field?.path ?? ""}` },
		);
	}
	return value;
}

export function separateEventDiagnostics(event: StoredSessionEvent): {
	base: StoredSessionEvent;
	attachment: Attachment;
} {
	const attachment: Attachment = {};
	if (event.type === "message.appended") {
		let message = event.message;
		let failure = event.failure;
		if (message.role === "assistant" && message.failure?.responseValidation !== undefined) {
			const result = separate(message.failure, "/message/failure/responseValidation");
			attachment.assistant = result.diagnostic;
			message = { ...message, failure: result.base };
		}
		if (failure?.details?.responseValidation !== undefined) {
			const result = separate(failure.details, "/failure/details/responseValidation");
			attachment.appended = result.diagnostic;
			failure = { ...failure, details: result.base };
		}
		return { base: { ...event, message, ...(failure ? { failure } : {}) }, attachment };
	}
	if (
		event.type === "turn.failed" &&
		(event.error.details?.responseValidation !== undefined || event.error.persistence !== undefined)
	) {
		const persistence =
			event.error.persistence === undefined
				? undefined
				: separatePersistence(event.error.persistence, "/error/persistence");
		const { persistence: _persistence, ...recorded } = event.error;
		const separated = recorded.details
			? separate(recorded.details, "/error/details/responseValidation")
			: { base: recorded.details, diagnostic: undefined as AIResponseValidationDetails | undefined };
		return {
			base: {
				...event,
				error: {
					...recorded,
					...(separated.base ? { details: separated.base } : {}),
				},
			},
			attachment: {
				...(separated.diagnostic ? { terminal: separated.diagnostic } : {}),
				...(persistence ? { persistence } : {}),
			},
		};
	}
	return { base: event, attachment };
}

export function attachEventDiagnostics(event: StoredSessionEvent, attachment: Attachment): StoredSessionEvent {
	if (event.type === "message.appended") {
		let message = event.message;
		let failure = event.failure;
		if (attachment.assistant && message.role === "assistant" && message.failure) {
			message = { ...message, failure: { ...message.failure, responseValidation: attachment.assistant } };
		}
		if (attachment.appended && failure) {
			failure = { ...failure, details: { ...failure.details, responseValidation: attachment.appended } };
		}
		return { ...event, message, ...(failure ? { failure } : {}) };
	}
	if (event.type === "turn.failed" && (attachment.terminal || attachment.persistence)) {
		return {
			...event,
			error: {
				...event.error,
				...(attachment.terminal
					? { details: { ...event.error.details, responseValidation: attachment.terminal } }
					: {}),
				...(attachment.persistence ? { persistence: attachment.persistence } : {}),
			},
		};
	}
	return event;
}

export function collectRecordDiagnostics(
	index: ConversationFailureDiagnostics,
	baseRecord: unknown,
	attachment: Attachment,
): void {
	if (Object.keys(attachment).length) index[fingerprint(baseRecord)] = attachment;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assistantFailure(
	entry: unknown,
): (Record<string, unknown> & { message: Record<string, unknown> & { failure: Record<string, unknown> } }) | undefined {
	if (
		!isRecord(entry) ||
		entry.type !== "message" ||
		!isRecord(entry.message) ||
		entry.message.role !== "assistant" ||
		!isRecord(entry.message.failure)
	)
		return undefined;
	return { ...entry, message: { ...entry.message, failure: entry.message.failure } };
}

/** Seed entries can retain display-only failed assistant messages. The v2 seed itself remains strictly old-readable. */
export function separateSeedDiagnostics<T extends { readonly entries: readonly unknown[] }>(seed: T) {
	const seedMessages: NonNullable<Attachment["seedMessages"]> = {};
	const entries = seed.entries.map((entry, index) => {
		const assistant = assistantFailure(entry);
		if (!assistant || assistant.message.failure.responseValidation === undefined) return entry;
		const result = separate(assistant.message.failure, `/entries/${index}/message/failure/responseValidation`);
		if (result.diagnostic) seedMessages[index] = result.diagnostic;
		return { ...assistant, message: { ...assistant.message, failure: result.base } };
	});
	return { base: { ...seed, entries }, attachment: Object.keys(seedMessages).length ? { seedMessages } : {} };
}

export function attachSeedDiagnostics(
	seed: { readonly entries: readonly unknown[] },
	attachment: Attachment | undefined,
): readonly unknown[] {
	if (!attachment?.seedMessages) return seed.entries;
	return seed.entries.map((entry, index) => {
		const diagnostic = attachment.seedMessages?.[index];
		const assistant = diagnostic && assistantFailure(entry);
		return assistant
			? {
					...assistant,
					message: {
						...assistant.message,
						failure: { ...assistant.message.failure, responseValidation: diagnostic },
					},
				}
			: entry;
	});
}
