// Copyright The Open Forge contributors.
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AIResponseValidationDetails, AssistantMessage } from "@vetta/ai";
import type { RuntimeFailure } from "@vetta/runtime-core";
import type { ConversationDocumentEntry } from "@vetta/runtime-core/conversation";
import type { MessageAppendedEvent, StoredSessionEvent, TurnFailedEvent } from "@vetta/runtime-core/kernel";
import { afterEach, describe, expect, it } from "vitest";
import {
	CONVERSATION_STORAGE_ERROR_CODES,
	createConversationSeedDraft,
	FileConversationRepository,
	FileConversationRuntimeSessionCatalog,
	FileConversationRuntimeSessionFileHistoryReader,
	publishConversationSeed,
} from "../../src/conversation/index.js";

const temporaryRoots: string[] = [];

afterEach(async () => {
	await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, { force: true, recursive: true })));
});

const issue: AIResponseValidationDetails = {
	payloadType: "response.output_text.delta",
	stage: "wire_shape",
	transport: "sse",
	eventType: "response.output_text.delta",
	eventSequence: 3,
	errors: [{ path: "/delta", message: "Expected string", expected: "string", actual: "object" }],
};

function assistantMessage(text: string, failure?: AssistantMessage["failure"]): AssistantMessage {
	return {
		role: "assistant",
		content: [{ type: "text", text }],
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
		stopReason: failure ? "error" : "stop",
		...(failure ? { errorMessage: failure.message } : {}),
		...(failure ? { failure } : {}),
		timestamp: 2,
	};
}

function providerFailure(
	validation: AIResponseValidationDetails = issue,
	persistence?: RuntimeFailure["persistence"],
): RuntimeFailure {
	return {
		code: "AI_RESPONSE_VALIDATION_FAILED",
		message: "response.output_text.delta response validation failed",
		retryable: false,
		origin: "provider",
		details: { provider: "test", modelId: "test-model", responseValidation: validation },
		...(persistence ? { persistence } : {}),
	};
}

function storedFailure(validation: AIResponseValidationDetails = issue): NonNullable<AssistantMessage["failure"]> {
	return {
		code: "AI_RESPONSE_VALIDATION_FAILED",
		message: "response.output_text.delta response validation failed",
		retryable: false,
		provider: "test",
		modelId: "test-model",
		responseValidation: validation,
	};
}

function failedAssistantEvent(
	sessionId: string,
	turnId: string,
	validation: AIResponseValidationDetails = issue,
): MessageAppendedEvent {
	const failure = storedFailure(validation);
	return {
		type: "message.appended",
		sessionId,
		turnId,
		message: assistantMessage("partial answer", failure),
		failure: providerFailure(validation),
		timestamp: 3,
	};
}

function turnFailedEvent(
	sessionId: string,
	turnId: string,
	validation: AIResponseValidationDetails = issue,
	persistence?: RuntimeFailure["persistence"],
): TurnFailedEvent {
	return {
		type: "turn.failed",
		sessionId,
		turnId,
		error: providerFailure(validation, persistence),
		timestamp: 4,
	};
}

function userEvent(sessionId: string, turnId: string, text = "hello"): MessageAppendedEvent {
	return {
		type: "message.appended",
		sessionId,
		turnId,
		message: { role: "user", content: text, timestamp: 1 },
		timestamp: 1,
	};
}

function turnStarted(sessionId: string, turnId: string): StoredSessionEvent {
	return { type: "turn.started", sessionId, turnId, snapshotId: "snapshot-1", timestamp: 1 };
}

async function createRepository(): Promise<{ repository: FileConversationRepository; rootDir: string }> {
	const rootDir = await mkdtemp(join(tmpdir(), "vetta-failure-diagnostics-"));
	temporaryRoots.push(rootDir);
	return { repository: new FileConversationRepository({ rootDir }), rootDir };
}

function diagnosticsPath(repository: FileConversationRepository, sessionId: string): string {
	return `${repository.resolveConversationPath(sessionId)}.failure-diagnostics.json`;
}

describe("conversation failure diagnostics persistence", () => {
	it("round-trips diagnostics through the versioned attachment without changing base records", async () => {
		const { repository, rootDir } = await createRepository();
		const sessionId = "diagnostics-roundtrip";
		await repository.create({ sessionId, createdAt: 1 });
		await repository.append(sessionId, 0, [
			turnStarted(sessionId, "turn-1"),
			userEvent(sessionId, "turn-1"),
			failedAssistantEvent(sessionId, "turn-1"),
			turnFailedEvent(sessionId, "turn-1"),
		]);

		const conversationPath = repository.resolveConversationPath(sessionId);
		const baseText = await readFile(conversationPath, "utf8");
		expect(baseText).not.toContain("responseValidation");
		expect(baseText).toContain("partial answer");
		const attachmentText = await readFile(diagnosticsPath(repository, sessionId), "utf8");
		expect(attachmentText).not.toContain("partial answer");
		const attachment = JSON.parse(attachmentText) as { version: number; records: Record<string, unknown> };
		expect(attachment.version).toBe(1);
		expect(Object.keys(attachment.records)).toHaveLength(2);
		expect(Object.keys(attachment.records).every((key) => /^[0-9a-f]{64}$/.test(key))).toBe(true);

		const loaded = await repository.load(sessionId);
		expect(loaded.events).toMatchObject([
			{ type: "turn.started" },
			{ type: "message.appended", message: { role: "user" } },
			{
				type: "message.appended",
				message: { role: "assistant", failure: { responseValidation: issue } },
				failure: { details: { responseValidation: issue } },
			},
			{ type: "turn.failed", error: { details: { responseValidation: issue } } },
		]);
		expect(loaded.events[2]).not.toHaveProperty("message.failure.responseValidation.received");
		expect(loaded.messages[1]).toMatchObject({ role: "assistant", failure: { responseValidation: issue } });

		const historyReader = new FileConversationRuntimeSessionFileHistoryReader();
		const coldHistory = historyReader.read(conversationPath).history;
		expect(coldHistory).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					type: "message",
					message: expect.objectContaining({
						role: "assistant",
						failure: expect.objectContaining({ responseValidation: issue }),
					}),
				}),
				expect.objectContaining({
					type: "error",
					turnId: "turn-1",
					details: expect.objectContaining({ responseValidation: issue }),
				}),
			]),
		);
		expect(coldHistory.filter((entry) => entry.type === "error")).toHaveLength(1);

		const secondIssue = { ...issue, eventSequence: 5, errors: [{ ...issue.errors[0], actual: "array" as const }] };
		await repository.append(sessionId, 4, [
			turnStarted(sessionId, "turn-2"),
			userEvent(sessionId, "turn-2", "again"),
			turnFailedEvent(sessionId, "turn-2", secondIssue, {
				code: "conversation_invalid_event",
				stage: "validate_event",
				path: "/message/role",
				message: "Missing message role",
			}),
		]);
		const incrementalHistory = historyReader.read(conversationPath).history;
		const freshHistory = new FileConversationRuntimeSessionFileHistoryReader().read(conversationPath).history;
		expect(JSON.stringify(incrementalHistory)).toBe(JSON.stringify(freshHistory));
		expect(incrementalHistory.filter((entry) => entry.type === "error")).toHaveLength(2);
		expect(incrementalHistory).toContainEqual(
			expect.objectContaining({
				type: "error",
				turnId: "turn-2",
				details: expect.objectContaining({ responseValidation: secondIssue }),
				persistence: {
					code: "conversation_invalid_event",
					stage: "validate_event",
					path: "/message/role",
					message: "Missing message role",
				},
			}),
		);
		const secondBaseText = await readFile(conversationPath, "utf8");
		expect(secondBaseText).not.toContain("responseValidation");
		expect(secondBaseText).not.toContain("persistence");
		const reopened = await new FileConversationRepository({ rootDir }).load(sessionId);
		expect(reopened.events.at(-1)).toMatchObject({
			type: "turn.failed",
			error: {
				details: { responseValidation: secondIssue },
				persistence: { code: "conversation_invalid_event", stage: "validate_event", path: "/message/role" },
			},
		});
		expect(await readdir(rootDir)).toContain(diagnosticsPath(repository, sessionId).split(/[\\/]/).pop());
	});

	it("reads legacy v1 records and appends new diagnostics without rewriting existing lines", async () => {
		const { repository } = await createRepository();
		const sessionId = "legacy-v1";
		const conversationPath = repository.resolveConversationPath(sessionId);
		const header = {
			recordType: "conversation.header",
			schemaVersion: 1,
			sessionId,
			createdAt: 1,
		};
		const oldAssistant = {
			recordType: "conversation.event",
			schemaVersion: 1,
			sequence: 3,
			event: {
				type: "message.appended",
				sessionId,
				turnId: "turn-old",
				message: {
					...assistantMessage("old answer", {
						code: "OLD_PROVIDER_CODE",
						message: "old failure",
						retryable: false,
					} as unknown as AssistantMessage["failure"]),
				},
				timestamp: 2,
			},
		};
		const originalText = [
			header,
			{
				recordType: "conversation.event",
				schemaVersion: 1,
				sequence: 1,
				event: turnStarted(sessionId, "turn-old"),
			},
			{
				recordType: "conversation.event",
				schemaVersion: 1,
				sequence: 2,
				event: userEvent(sessionId, "turn-old", "old prompt"),
			},
			oldAssistant,
		]
			.map((record) => JSON.stringify(record))
			.join("\n")
			.concat("\n");
		await writeFile(conversationPath, originalText, "utf8");

		const legacy = await repository.load(sessionId);
		expect(legacy.events).toHaveLength(3);
		const legacyFailure = (legacy.events[2] as MessageAppendedEvent).message;
		expect(legacyFailure).toMatchObject({ role: "assistant", failure: { code: "OLD_PROVIDER_CODE" } });
		expect(legacyFailure).not.toHaveProperty("failure.responseValidation");

		await repository.append(sessionId, 3, [
			{
				...failedAssistantEvent(sessionId, "turn-new"),
				turnId: "turn-new",
			},
		]);
		const appendedText = await readFile(conversationPath, "utf8");
		expect(appendedText.startsWith(originalText)).toBe(true);
		expect(appendedText).not.toContain("responseValidation");
		const loaded = await repository.load(sessionId);
		expect(loaded.events[2]).not.toHaveProperty("message.failure.responseValidation");
		expect(loaded.events[3]).toMatchObject({
			type: "message.appended",
			message: { failure: { responseValidation: issue } },
		});
	});

	it("reads frozen v2 files without an attachment and never fabricates diagnostics", async () => {
		const { repository } = await createRepository();
		const sessionId = "frozen-v2";
		await repository.create({ sessionId, createdAt: 1 });
		await repository.append(sessionId, 0, [
			turnStarted(sessionId, "turn-old"),
			userEvent(sessionId, "turn-old"),
			{
				type: "message.appended",
				sessionId,
				turnId: "turn-old",
				message: assistantMessage("old failure", {
					code: "OLD_PROVIDER_CODE",
					message: "old failure",
					retryable: false,
				} as unknown as AssistantMessage["failure"]),
				timestamp: 2,
			},
		]);
		const oldRead = await repository.load(sessionId);
		expect(oldRead.events[2]).toMatchObject({
			type: "message.appended",
			message: { failure: { code: "OLD_PROVIDER_CODE" } },
		});
		expect(oldRead.events[2]).not.toHaveProperty("message.failure.responseValidation");

		await repository.append(sessionId, 3, [
			failedAssistantEvent(sessionId, "turn-new"),
			turnFailedEvent(sessionId, "turn-new"),
		]);
		const loaded = await repository.load(sessionId);
		expect(loaded.events[2]).not.toHaveProperty("message.failure.responseValidation");
		expect(loaded.events[3]).toMatchObject({
			type: "message.appended",
			message: { failure: { responseValidation: issue } },
		});
		expect(loaded.events[4]).toMatchObject({
			type: "turn.failed",
			error: { details: { responseValidation: issue } },
		});
	});

	it("normalizes historical mcp origin while reading a v2 file", async () => {
		const { repository } = await createRepository();
		const sessionId = "historical-origin";
		const conversationPath = repository.resolveConversationPath(sessionId);
		const content = [
			{
				recordType: "conversation.header",
				schemaVersion: 2,
				sessionId,
				createdAt: 1,
			},
			{
				recordType: "conversation.event",
				schemaVersion: 2,
				sequence: 1,
				event: turnStarted(sessionId, "turn-1"),
				documentEntry: null,
			},
			{
				recordType: "conversation.event",
				schemaVersion: 2,
				sequence: 2,
				event: {
					type: "turn.failed",
					sessionId,
					turnId: "turn-1",
					error: { code: "MCP_FAILED", message: "failed", retryable: false, origin: "mcp" },
					timestamp: 2,
				},
				documentEntry: null,
			},
		]
			.map((record) => JSON.stringify(record))
			.join("\n")
			.concat("\n");
		await writeFile(conversationPath, content, "utf8");

		const loaded = await repository.load(sessionId);

		expect(loaded.events[1]).toMatchObject({
			type: "turn.failed",
			error: { code: "MCP_FAILED", origin: "extension" },
		});
	});

	it("refreshes cached history when only the diagnostics attachment changes", async () => {
		const { repository } = await createRepository();
		const sessionId = "attachment-cache";
		await repository.create({ sessionId, createdAt: 1 });
		await repository.append(sessionId, 0, [
			turnStarted(sessionId, "turn-1"),
			userEvent(sessionId, "turn-1"),
			failedAssistantEvent(sessionId, "turn-1"),
		]);
		const conversationPath = repository.resolveConversationPath(sessionId);
		const reader = new FileConversationRuntimeSessionFileHistoryReader();
		const withDiagnostics = reader.read(conversationPath).history;
		expect(JSON.stringify(withDiagnostics)).toContain("responseValidation");
		expect(JSON.stringify(reader.read(conversationPath).history)).toBe(JSON.stringify(withDiagnostics));

		await rm(diagnosticsPath(repository, sessionId), { force: true });

		const withoutDiagnostics = reader.read(conversationPath).history;
		expect(JSON.stringify(withoutDiagnostics)).not.toContain("responseValidation");
		const assistant = withoutDiagnostics.find(
			(entry) => entry.type === "message" && entry.message.role === "assistant",
		);
		if (assistant?.type !== "message" || assistant.message.role !== "assistant") {
			throw new Error("Expected assistant history entry");
		}
		expect(assistant.message.stopReason).toBe("error");
		expect(assistant.message.failure?.responseValidation).toBeUndefined();
	});

	it("rejects invalid diagnostic payloads atomically with exact stage and field path", async () => {
		const { repository } = await createRepository();
		const sessionId = "invalid-diagnostics";
		await repository.create({ sessionId, createdAt: 1 });
		await repository.append(sessionId, 0, [turnStarted(sessionId, "turn-1"), userEvent(sessionId, "turn-1")]);
		const conversationPath = repository.resolveConversationPath(sessionId);
		const before = await readFile(conversationPath, "utf8");

		const invalidValidation = {
			...issue,
			errors: [{ ...issue.errors[0], received: "leaked-value" }],
		};
		const invalidAssistant = {
			type: "message.appended",
			sessionId,
			turnId: "turn-1",
			message: assistantMessage("partial", {
				...storedFailure(),
				responseValidation: invalidValidation,
			} as never),
			timestamp: 2,
		} as unknown as StoredSessionEvent;
		const invalidAssistantError = await repository.append(sessionId, 2, [invalidAssistant]).catch((error) => error);
		expect(invalidAssistantError).toMatchObject({
			code: CONVERSATION_STORAGE_ERROR_CODES.INVALID_EVENT,
			stage: "prepare_diagnostics",
			path: expect.stringMatching(/^\/message\/failure\/responseValidation/),
		});
		expect((invalidAssistantError as Error).message).not.toContain("leaked-value");

		const invalidAppendedFailure = {
			type: "message.appended",
			sessionId,
			turnId: "turn-1",
			message: assistantMessage("partial"),
			failure: {
				...providerFailure(),
				details: { responseValidation: { ...issue, secret: "leaked-value" } },
			},
			timestamp: 2,
		} as unknown as StoredSessionEvent;
		await expect(repository.append(sessionId, 2, [invalidAppendedFailure])).rejects.toMatchObject({
			code: CONVERSATION_STORAGE_ERROR_CODES.INVALID_EVENT,
			stage: "prepare_diagnostics",
			path: expect.stringMatching(/^\/failure\/details\/responseValidation/),
		});

		const invalidPersistence = {
			...turnFailedEvent(sessionId, "turn-1"),
			error: {
				...providerFailure(),
				persistence: { code: "conversation_invalid_event", stage: "validate_event", extra: "leaked-value" },
			},
		} as unknown as StoredSessionEvent;
		await expect(repository.append(sessionId, 2, [invalidPersistence])).rejects.toMatchObject({
			code: CONVERSATION_STORAGE_ERROR_CODES.INVALID_EVENT,
			stage: "prepare_diagnostics",
			path: expect.stringMatching(/^\/error\/persistence/),
		});

		expect(await readFile(conversationPath, "utf8")).toBe(before);
		await expect(readFile(diagnosticsPath(repository, sessionId), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
	});

	it("reports exact message field paths when stored events fail validation", async () => {
		const { repository } = await createRepository();
		const sessionId = "field-paths";
		await repository.create({ sessionId, createdAt: 1 });
		const baseAssistant = assistantMessage("ok");
		const cases: Array<{
			readonly name: string;
			readonly message: unknown;
			readonly path: string;
			readonly fragment: string;
		}> = [
			{
				name: "missing role",
				message: { content: "hello", timestamp: 1 },
				path: "/message/role",
				fragment: "Missing message role",
			},
			{
				name: "unknown role",
				message: { role: "system", content: "hello", timestamp: 1 },
				path: "/message/role",
				fragment: "Expected known message role",
			},
			{
				name: "non-object content block",
				message: { ...baseAssistant, content: [42] },
				path: "/message/content/0",
				fragment: "Expected content block object",
			},
			{
				name: "unknown content block type",
				message: { ...baseAssistant, content: [{ type: "mystery" }] },
				path: "/message/content/0/type",
				fragment: "Expected known block type",
			},
			{
				name: "invalid content block field",
				message: { ...baseAssistant, content: [{ type: "text" }] },
				path: "/message/content/0/text",
				fragment: "Expected",
			},
		];
		for (const testCase of cases) {
			const event = {
				type: "message.appended",
				sessionId,
				turnId: "turn-1",
				message: testCase.message,
				timestamp: 2,
			} as unknown as StoredSessionEvent;
			await expect(repository.append(sessionId, 0, [event]), testCase.name).rejects.toMatchObject({
				code: CONVERSATION_STORAGE_ERROR_CODES.INVALID_EVENT,
				stage: "validate_event",
				path: testCase.path,
				message: expect.stringContaining(testCase.fragment),
			});
		}
		await expect(
			repository.append(sessionId, 0, [
				{ ...turnStarted("other-session", "turn-1"), sessionId: "other-session" } as StoredSessionEvent,
			]),
		).rejects.toMatchObject({
			code: CONVERSATION_STORAGE_ERROR_CODES.INVALID_EVENT,
			stage: "validate_event",
			path: "/sessionId",
		});
	});

	it("rejects a corrupt attachment instead of silently dropping diagnostics", async () => {
		const { repository } = await createRepository();
		const sessionId = "corrupt-attachment";
		await repository.create({ sessionId, createdAt: 1 });
		await repository.append(sessionId, 0, [
			turnStarted(sessionId, "turn-1"),
			userEvent(sessionId, "turn-1"),
			failedAssistantEvent(sessionId, "turn-1"),
		]);
		await writeFile(diagnosticsPath(repository, sessionId), "{broken", "utf8");

		await expect(repository.load(sessionId)).rejects.toMatchObject({
			code: CONVERSATION_STORAGE_ERROR_CODES.CORRUPT,
		});
		expect(() =>
			new FileConversationRuntimeSessionFileHistoryReader().read(repository.resolveConversationPath(sessionId)),
		).toThrow();
	});

	it("deletes the diagnostics attachment together with session artifacts", async () => {
		const { repository } = await createRepository();
		const sessionId = "delete-with-attachment";
		await repository.create({ sessionId, createdAt: 1 });
		await repository.append(sessionId, 0, [
			turnStarted(sessionId, "turn-1"),
			userEvent(sessionId, "turn-1"),
			failedAssistantEvent(sessionId, "turn-1"),
		]);
		const attachmentPath = diagnosticsPath(repository, sessionId);
		expect(await readFile(attachmentPath, "utf8")).toContain('"version":1');
		const catalog = new FileConversationRuntimeSessionCatalog();

		await catalog.deleteSessionArtifacts(repository.resolveConversationPath(sessionId));

		await expect(readFile(attachmentPath, "utf8")).rejects.toMatchObject({ code: "ENOENT" });
		await expect(readFile(repository.resolveConversationPath(sessionId), "utf8")).rejects.toMatchObject({
			code: "ENOENT",
		});
	});

	it("stores seed diagnostics in the attachment for published seeds and drafts", async () => {
		const rootDir = await mkdtemp(join(tmpdir(), "vetta-seed-diagnostics-"));
		temporaryRoots.push(rootDir);
		const entries: ConversationDocumentEntry[] = [
			{
				type: "message",
				id: "user-1",
				parentId: null,
				timestamp: "2026-08-05T00:00:00.000Z",
				message: { role: "user", content: "hello", timestamp: 1 },
			},
			{
				type: "message",
				id: "assistant-1",
				parentId: "user-1",
				timestamp: "2026-08-05T00:00:01.000Z",
				message: assistantMessage("partial", storedFailure()),
			},
		];

		const published = await publishConversationSeed({
			targetRootDir: rootDir,
			targetSessionId: "seed-diagnostics",
			createdAt: 10,
			entries,
			activeLeafId: "assistant-1",
		});
		const publishedText = await readFile(published.targetPath, "utf8");
		expect(publishedText).not.toContain("responseValidation");
		const publishedAttachment = JSON.parse(
			await readFile(`${published.targetPath}.failure-diagnostics.json`, "utf8"),
		) as {
			version: number;
			records: Record<string, { seedMessages?: Record<string, unknown> }>;
		};
		expect(publishedAttachment.version).toBe(1);
		expect(Object.values(publishedAttachment.records)[0]?.seedMessages).toBeDefined();
		expect(published.document.entries[1]).toMatchObject({
			type: "message",
			message: { role: "assistant", failure: { responseValidation: issue } },
		});
		const repository = new FileConversationRepository({ rootDir });
		const loaded = await repository.load("seed-diagnostics");
		expect(loaded.messages[1]).toMatchObject({ role: "assistant", failure: { responseValidation: issue } });
		expect(new FileConversationRuntimeSessionFileHistoryReader().read(published.targetPath).history).toContainEqual(
			expect.objectContaining({
				type: "message",
				message: expect.objectContaining({
					role: "assistant",
					failure: expect.objectContaining({ responseValidation: issue }),
				}),
			}),
		);

		const draft = await createConversationSeedDraft({
			targetRootDir: rootDir,
			targetSessionId: "draft-diagnostics",
			createdAt: 10,
		});
		draft.update({ entries, activeLeafId: "assistant-1" });
		expect(await readFile(draft.targetPath, "utf8")).not.toContain("responseValidation");
		const draftHistory = new FileConversationRuntimeSessionFileHistoryReader().read(draft.targetPath).history;
		expect(draftHistory).toContainEqual(
			expect.objectContaining({
				type: "message",
				message: expect.objectContaining({
					role: "assistant",
					failure: expect.objectContaining({ responseValidation: issue }),
				}),
			}),
		);
		draft.update({
			entries: [entries[0]!],
			activeLeafId: "user-1",
		});
		await expect(readFile(`${draft.targetPath}.failure-diagnostics.json`, "utf8")).rejects.toMatchObject({
			code: "ENOENT",
		});
	});

	it("keeps fork event diagnostics in the attachment and hydrates the forked conversation", async () => {
		const { repository } = await createRepository();
		const sessionId = "fork-diagnostics";
		await repository.create({ sessionId, createdAt: 1 });
		await repository.append(sessionId, 0, [
			turnStarted(sessionId, "turn-1"),
			userEvent(sessionId, "turn-1"),
			failedAssistantEvent(sessionId, "turn-1"),
			turnFailedEvent(sessionId, "turn-1"),
		]);

		const fork = await repository.fork(sessionId, "event-2");

		expect(fork.text).toBe("hello");
		expect(fork.text).not.toContain("responseValidation");
		const forkText = await readFile(fork.path, "utf8");
		expect(forkText).not.toContain("responseValidation");
		const forkAttachment = JSON.parse(await readFile(`${fork.path}.failure-diagnostics.json`, "utf8")) as {
			version: number;
			records: Record<string, unknown>;
		};
		expect(forkAttachment.version).toBe(1);
		expect(Object.keys(forkAttachment.records).length).toBeGreaterThan(0);
		const loaded = await repository.load(fork.sessionId);
		expect(loaded.events).toContainEqual(
			expect.objectContaining({
				type: "message.appended",
				message: expect.objectContaining({
					role: "assistant",
					failure: expect.objectContaining({ responseValidation: issue }),
				}),
			}),
		);
		expect(new FileConversationRuntimeSessionFileHistoryReader().read(fork.path).history).toContainEqual(
			expect.objectContaining({
				type: "message",
				message: expect.objectContaining({
					role: "assistant",
					failure: expect.objectContaining({ responseValidation: issue }),
				}),
			}),
		);
	});
});
