// Modified by The Open Forge contributors.
import { randomUUID } from "node:crypto";
import { renameSync, rmSync, writeFileSync } from "node:fs";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { ConversationDocument, ConversationDocumentEntry } from "@vetta/runtime-core/conversation";
import {
	CONVERSATION_SCHEMA_VERSION,
	CONVERSATION_STORAGE_ERROR_CODES,
	type ConversationFileHeader,
	type ConversationSeedRecord,
	ConversationStorageError,
	isConversationSeedRecord,
} from "@vetta/runtime-storage/conversation";
import {
	type ConversationFailureDiagnostics,
	collectRecordDiagnostics,
	failureDiagnosticsPath,
	separateSeedDiagnostics,
} from "./conversation-failure-diagnostics.js";
import {
	documentFromFile,
	encodeConversationSessionId,
	parseConversationFile,
	serializeConversationLine,
} from "./conversation-file-codec.js";
import { publishConversationFileExclusive } from "./conversation-file-publisher.js";
import { nodeErrorCode } from "./node-error-code.js";

export interface ConversationSeedPublicationOptions {
	readonly targetRootDir: string;
	readonly targetSessionId: string;
	readonly createdAt: number;
	readonly agentId?: string;
	readonly cwd?: string;
	readonly parentSessionPath?: string;
	readonly parentEntryId?: string;
	readonly entries: readonly ConversationDocumentEntry[];
	readonly activeLeafId: string | null;
	readonly name?: string;
}

export interface ConversationSeedPublicationResult {
	readonly targetPath: string;
	readonly targetSessionId: string;
	readonly document: ConversationDocument;
}

export interface ConversationSeedSnapshot {
	readonly entries: readonly ConversationDocumentEntry[];
	readonly activeLeafId: string | null;
	readonly name?: string;
}

export interface ConversationSeedDraft {
	readonly targetPath: string;
	update(snapshot: ConversationSeedSnapshot): ConversationDocument;
}

export type ConversationSeedDraftOptions = Omit<
	ConversationSeedPublicationOptions,
	"entries" | "activeLeafId" | "name"
>;

export function resolveConversationFilePath(rootDir: string, sessionId: string): string {
	return join(resolve(rootDir), `${encodeConversationSessionId(sessionId)}.conversation.jsonl`);
}

/** Atomically publishes a native V2 conversation from a validated structured seed. */
export async function publishConversationSeed(
	options: ConversationSeedPublicationOptions,
): Promise<ConversationSeedPublicationResult> {
	const targetRootDir = resolve(options.targetRootDir);
	const publication = createConversationSeedPublication({ ...options, targetRootDir });
	const attachmentPath = failureDiagnosticsPath(publication.targetPath);
	let temporaryAttachment: string | undefined;

	await mkdir(targetRootDir, { recursive: true });
	try {
		if (publication.diagnosticsText) {
			temporaryAttachment = `${attachmentPath}.${randomUUID()}.publish.tmp`;
			await writeFile(temporaryAttachment, publication.diagnosticsText, { encoding: "utf8", flag: "wx" });
		}
		await publishConversationFileExclusive(publication.targetPath, publication.content);
	} catch (error) {
		if (temporaryAttachment) await rm(temporaryAttachment, { force: true });
		if (nodeErrorCode(error) === "EEXIST") {
			throw new ConversationStorageError(
				CONVERSATION_STORAGE_ERROR_CODES.ALREADY_EXISTS,
				`Conversation already exists: ${options.targetSessionId}`,
				{ cause: error },
			);
		}
		throw error;
	}
	if (temporaryAttachment) {
		try {
			await rename(temporaryAttachment, attachmentPath);
		} catch (error) {
			await rm(publication.targetPath, { force: true });
			await rm(temporaryAttachment, { force: true });
			throw error;
		}
	}

	return {
		targetPath: publication.targetPath,
		targetSessionId: options.targetSessionId,
		document: publication.document,
	};
}

/** Creates a persisted native seed before a synchronous Extension setup callback starts. */
export async function createConversationSeedDraft(
	options: ConversationSeedDraftOptions,
): Promise<ConversationSeedDraft> {
	const initial = await publishConversationSeed({ ...options, entries: [], activeLeafId: null });
	return {
		targetPath: initial.targetPath,
		update(snapshot) {
			const publication = createConversationSeedPublication({ ...options, ...snapshot });
			replaceConversationSeedDraft(publication);
			return publication.document;
		},
	};
}

function replaceConversationSeedDraft(publication: {
	readonly targetPath: string;
	readonly content: string;
	readonly diagnosticsText?: string;
}): void {
	const temporaryPath = `${publication.targetPath}.${randomUUID()}.draft.tmp`;
	const attachmentPath = failureDiagnosticsPath(publication.targetPath);
	const temporaryAttachment = publication.diagnosticsText ? `${attachmentPath}.${randomUUID()}.draft.tmp` : undefined;
	try {
		writeFileSync(temporaryPath, publication.content, { encoding: "utf8", flag: "wx" });
		if (temporaryAttachment && publication.diagnosticsText) {
			writeFileSync(temporaryAttachment, publication.diagnosticsText, { encoding: "utf8", flag: "wx" });
		}
		renameSync(temporaryPath, publication.targetPath);
		if (temporaryAttachment) {
			renameSync(temporaryAttachment, attachmentPath);
		} else {
			rmSync(attachmentPath, { force: true });
		}
	} finally {
		rmSync(temporaryPath, { force: true });
		if (temporaryAttachment) rmSync(temporaryAttachment, { force: true });
	}
}

function createConversationSeedPublication(options: ConversationSeedPublicationOptions): {
	readonly targetPath: string;
	readonly content: string;
	readonly document: ConversationDocument;
	readonly diagnosticsText?: string;
} {
	const targetPath = resolveConversationFilePath(options.targetRootDir, options.targetSessionId);
	const header: ConversationFileHeader = {
		recordType: "conversation.header",
		schemaVersion: CONVERSATION_SCHEMA_VERSION,
		sessionId: options.targetSessionId,
		createdAt: options.createdAt,
		...(options.agentId !== undefined ? { agentId: options.agentId } : {}),
		...(options.cwd !== undefined ? { cwd: options.cwd } : {}),
		...(options.parentSessionPath !== undefined ? { parentSessionPath: options.parentSessionPath } : {}),
		...(options.parentEntryId !== undefined ? { parentEntryId: options.parentEntryId } : {}),
	};
	const preparedSeed = separateSeedDiagnostics({
		recordType: "conversation.seed",
		schemaVersion: CONVERSATION_SCHEMA_VERSION,
		entries: options.entries,
		activeLeafId: options.activeLeafId,
		...(options.name !== undefined ? { name: options.name } : {}),
	});
	const seedCandidate: unknown = preparedSeed.base;
	if (!isConversationSeedRecord(seedCandidate)) {
		throw new ConversationStorageError(
			CONVERSATION_STORAGE_ERROR_CODES.CORRUPT,
			`Conversation seed ${options.targetSessionId} does not match the V2 schema`,
		);
	}
	const seed: ConversationSeedRecord = seedCandidate;
	const diagnostics: ConversationFailureDiagnostics = {};
	collectRecordDiagnostics(diagnostics, seed, preparedSeed.attachment);
	const diagnosticsText = Object.keys(diagnostics).length
		? JSON.stringify({ version: 1, records: diagnostics })
		: undefined;
	const content = [serializeConversationLine(header), serializeConversationLine(seed)].join("");
	const document = documentFromFile(
		options.targetSessionId,
		parseConversationFile(content, options.targetSessionId, diagnostics),
	);
	return { targetPath, content, document, ...(diagnosticsText ? { diagnosticsText } : {}) };
}
