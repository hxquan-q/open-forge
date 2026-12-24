// Modified by The Open Forge contributors.
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Api, AssistantMessage, Message, Model, UserMessage } from "@vetta/ai";
import { createProviderTestTransport, sseFrames, sseResponse } from "@vetta/ai/testing";
import { KernelRuntimeSessionBackend, RuntimeModel, type SessionEvent } from "@vetta/runtime-core";
import type { ConversationRepository } from "@vetta/runtime-core/kernel";
import {
	AgentCoreTurnEngine,
	createAgentSession,
	type EventSink,
	type RuntimeSnapshot,
	resumeAgentSession,
	StaticRuntimeSnapshotProvider,
	type TurnEngineEvent,
	type TurnEnginePort,
	type TurnEngineRequest,
	TurnPipeline,
} from "@vetta/runtime-core/kernel";
import { afterEach, describe, expect, it } from "vitest";
import {
	CONVERSATION_STORAGE_ERROR_CODES,
	ConversationStorageError,
	FileConversationRepository,
} from "../../src/conversation/index.js";

const temporaryRoots: string[] = [];

afterEach(async () => {
	await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, { force: true, recursive: true })));
});

describe("FileConversationRepository Greenfield projection", () => {
	it("keeps the original Responses wire failure and partial assistant after closing and reopening", async () => {
		const rootDir = await mkdtemp(join(tmpdir(), "vetta-responses-persistence-"));
		temporaryRoots.push(rootDir);
		const transport = createProviderTestTransport([
			sseResponse(
				sseFrames([
					{
						type: "response.output_item.added",
						output_index: 0,
						item: { type: "message", id: "msg-1", content: [] },
					},
					{ type: "response.output_text.delta", output_index: 0, item_id: "msg-1", delta: "partial answer" },
					{
						type: "response.output_text.delta",
						output_index: 0,
						item_id: "msg-1",
						delta: { secret: "test-value" },
					},
				]),
				{ headers: { "x-request-id": "request-fixture" } },
			),
		]);
		const engine = new AgentCoreTurnEngine({ streamOptions: { fetch: transport.fetch, transport: "sse" } });
		const backend = createBackend(rootDir, engine);
		const session = await backend.create({ id: "wire-failure" });
		const assembly = session.createCoreAssembly();
		const events: SessionEvent[] = [];
		const unsubscribe = assembly.corePorts.eventStream.subscribe((event) => events.push(event));
		const issue = {
			payloadType: "response.output_text.delta",
			stage: "wire_shape",
			transport: "sse",
			eventType: "response.output_text.delta",
			eventSequence: 3,
			errors: [{ path: "/delta", message: "Expected string", expected: "string", actual: "object" }],
		};
		const failure = {
			code: "AI_RESPONSE_VALIDATION_FAILED",
			origin: "provider",
			retryable: false,
			details: { responseValidation: issue },
		};
		try {
			const receipt = await assembly.corePorts.turnControl.prompt({ text: "say hello" });
			expect(receipt).toMatchObject({ status: "failed", turnId: "turn-1", error: failure });
			const errorEvents = events.filter(({ type }) => type === "error");
			expect(errorEvents).toHaveLength(4);
			expect(errorEvents[0]).toMatchObject({
				channel: "assistant",
				type: "error",
				failure: {
					code: failure.code,
					retryable: failure.retryable,
					responseValidation: issue,
				},
			});
			expect(errorEvents.slice(1)).toMatchObject([
				{ channel: "runtime", source: "agent", turnId: "turn-1", error: failure },
				{ channel: "runtime", source: "runtime-core", turnId: "turn-1", error: failure },
				{ channel: "runtime", source: "runtime-core", turnId: "turn-1", error: failure },
			]);
			expect(transport.requests).toHaveLength(1);
		} finally {
			unsubscribe();
			await assembly.lifecycle.dispose();
		}

		const repository = new FileConversationRepository({ rootDir });
		try {
			const stored = await repository.load("wire-failure");
			expect(stored.events).toMatchObject([
				{ type: "turn.started" },
				{ type: "message.appended", message: { role: "user" } },
				{
					type: "message.appended",
					message: {
						role: "assistant",
						content: [{ type: "text", text: "partial answer" }],
						failure: { responseValidation: issue },
					},
					failure,
				},
				{ type: "turn.failed", error: failure },
			]);
			expect(stored.events.filter(({ type }) => type === "turn.failed")).toHaveLength(1);
		} finally {
			await repository.close();
		}
		const resumed = (await backend.resume({ id: "wire-failure" })).createCoreAssembly();
		try {
			const history = resumed.historyReader.readHistory();
			expect(history).toEqual(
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
						code: failure.code,
						origin: failure.origin,
						retryable: failure.retryable,
						details: expect.objectContaining({ responseValidation: issue }),
					}),
				]),
			);
			expect(history.filter((entry) => entry.type === "error")).toHaveLength(1);
		} finally {
			await resumed.lifecycle.dispose();
		}
	});

	it("keeps legal partial output but drops an unfinished tool call when the stream fails", async () => {
		const rootDir = await mkdtemp(join(tmpdir(), "vetta-responses-partial-tool-"));
		temporaryRoots.push(rootDir);
		const transport = createProviderTestTransport([
			sseResponse(
				sseFrames([
					{
						type: "response.output_item.added",
						output_index: 0,
						item: { type: "reasoning", id: "rs-1", summary: [] },
					},
					{
						type: "response.reasoning_summary_text.delta",
						output_index: 0,
						item_id: "rs-1",
						delta: "thinking",
					},
					{
						type: "response.output_item.added",
						output_index: 1,
						item: { type: "message", id: "msg-1", content: [] },
					},
					{
						type: "response.output_text.delta",
						output_index: 1,
						item_id: "msg-1",
						delta: "partial answer",
					},
					{
						type: "response.output_item.added",
						output_index: 2,
						item: {
							type: "function_call",
							id: "fc-1",
							call_id: "call-1",
							name: "lookup",
							arguments: "",
						},
					},
					{
						type: "response.function_call_arguments.delta",
						output_index: 2,
						item_id: "fc-1",
						delta: '{"query":',
					},
					{
						type: "response.output_text.delta",
						output_index: 1,
						item_id: "msg-1",
						delta: { secret: "test-value" },
					},
				]),
				{ headers: { "x-request-id": "request-tool-failure" } },
			),
		]);
		const engine = new AgentCoreTurnEngine({ streamOptions: { fetch: transport.fetch, transport: "sse" } });
		const backend = createBackend(rootDir, engine);
		const session = await backend.create({ id: "partial-tool-failure" });
		const assembly = session.createCoreAssembly();
		const issue = {
			payloadType: "response.output_text.delta",
			stage: "wire_shape",
			transport: "sse",
			eventType: "response.output_text.delta",
			eventSequence: 7,
			errors: [{ path: "/delta", message: "Expected string", expected: "string", actual: "object" }],
		};
		try {
			const receipt = await assembly.corePorts.turnControl.prompt({ text: "say hello" });
			expect(receipt).toMatchObject({
				status: "failed",
				turnId: "turn-1",
				error: {
					code: "AI_RESPONSE_VALIDATION_FAILED",
					origin: "provider",
					retryable: false,
					details: { responseValidation: issue },
				},
			});
			expect(transport.requests).toHaveLength(1);
		} finally {
			await assembly.lifecycle.dispose();
		}

		const repository = new FileConversationRepository({ rootDir });
		try {
			const stored = await repository.load("partial-tool-failure");
			const assistantEvent = stored.events.find(
				(event) => event.type === "message.appended" && event.message.role === "assistant",
			);
			expect(assistantEvent).toMatchObject({
				type: "message.appended",
				message: {
					role: "assistant",
					content: [
						{ type: "thinking", thinking: "thinking" },
						{ type: "text", text: "partial answer" },
					],
					failure: { responseValidation: issue },
				},
			});
			if (assistantEvent?.type !== "message.appended" || assistantEvent.message.role !== "assistant")
				throw new Error("Expected assistant event");
			expect(Array.isArray(assistantEvent.message.content)).toBe(true);
			expect(
				assistantEvent.message.content.some((block) => typeof block === "object" && block.type === "toolCall"),
			).toBe(false);
			expect(stored.events.filter((event) => event.type === "turn.failed")).toHaveLength(1);
			expect(stored.messages.some((message) => message.role === "toolResult")).toBe(false);
		} finally {
			await repository.close();
		}
		const resumed = (await backend.resume({ id: "partial-tool-failure" })).createCoreAssembly();
		try {
			const history = resumed.historyReader.readHistory();
			const assistantEntry = history.find((entry) => entry.type === "message" && entry.message.role === "assistant");
			expect(assistantEntry).toMatchObject({
				type: "message",
				message: {
					content: [
						{ type: "thinking", thinking: "thinking" },
						{ type: "text", text: "partial answer" },
					],
				},
			});
			expect(history.filter((entry) => entry.type === "error")).toHaveLength(1);
			expect(history.some((entry) => entry.type === "message" && entry.message.role === "toolResult")).toBe(false);
		} finally {
			await resumed.lifecycle.dispose();
		}
	});

	it("keeps the originating provider failure and persistence path when the failed assistant cannot be stored", async () => {
		const rootDir = await mkdtemp(join(tmpdir(), "vetta-responses-storage-failure-"));
		temporaryRoots.push(rootDir);
		const transport = createProviderTestTransport([
			sseResponse(
				sseFrames([
					{
						type: "response.output_item.added",
						output_index: 0,
						item: { type: "message", id: "msg-1", content: [] },
					},
					{
						type: "response.output_text.delta",
						output_index: 0,
						item_id: "msg-1",
						delta: "partial answer",
					},
					{
						type: "response.output_text.delta",
						output_index: 0,
						item_id: "msg-1",
						delta: { secret: "test-value" },
					},
				]),
				{ headers: { "x-request-id": "request-storage-failure" } },
			),
		]);
		const engine = new AgentCoreTurnEngine({ streamOptions: { fetch: transport.fetch, transport: "sse" } });
		const backend = createBackend(rootDir, engine, (repository) => new RejectingAssistantRepository(repository));
		const session = await backend.create({ id: "storage-failure" });
		const assembly = session.createCoreAssembly();
		const issue = {
			payloadType: "response.output_text.delta",
			stage: "wire_shape",
			transport: "sse",
			eventType: "response.output_text.delta",
			eventSequence: 3,
			errors: [{ path: "/delta", message: "Expected string", expected: "string", actual: "object" }],
		};
		const persistence = {
			code: CONVERSATION_STORAGE_ERROR_CODES.INVALID_EVENT,
			stage: "validate_event",
			path: "/message/role",
			message:
				"Stored message.appended event for storage-failure does not match the schema at /message/role: Missing message role",
		};
		try {
			const receipt = await assembly.corePorts.turnControl.prompt({ text: "say hello" });
			expect(receipt).toMatchObject({
				status: "failed",
				turnId: "turn-1",
				error: {
					code: "AI_RESPONSE_VALIDATION_FAILED",
					origin: "provider",
					retryable: false,
					details: { responseValidation: issue },
					persistence,
				},
			});
			expect(transport.requests).toHaveLength(1);
		} finally {
			await assembly.lifecycle.dispose();
		}

		const repository = new FileConversationRepository({ rootDir });
		try {
			const stored = await repository.load("storage-failure");
			expect(
				stored.events.some((event) => event.type === "message.appended" && event.message.role === "assistant"),
			).toBe(false);
			expect(stored.events.filter((event) => event.type === "turn.failed")).toHaveLength(1);
			expect(stored.events.at(-1)).toMatchObject({
				type: "turn.failed",
				error: {
					code: "AI_RESPONSE_VALIDATION_FAILED",
					origin: "provider",
					retryable: false,
					details: { responseValidation: issue },
					persistence,
				},
			});
			const baseText = await readFile(repository.resolveConversationPath("storage-failure"), "utf8");
			expect(baseText).not.toContain("responseValidation");
			expect(baseText).not.toContain("persistence");
			expect(baseText).not.toContain("test-value");
			const attachmentText = await readFile(
				`${repository.resolveConversationPath("storage-failure")}.failure-diagnostics.json`,
				"utf8",
			);
			expect(attachmentText).toContain("validate_event");
			expect(attachmentText).not.toContain("test-value");
		} finally {
			await repository.close();
		}
		const resumed = (await createBackend(rootDir).resume({ id: "storage-failure" })).createCoreAssembly();
		try {
			const history = resumed.historyReader.readHistory();
			expect(history.filter((entry) => entry.type === "error")).toHaveLength(1);
			expect(history).toContainEqual(
				expect.objectContaining({
					type: "error",
					turnId: "turn-1",
					code: "AI_RESPONSE_VALIDATION_FAILED",
					origin: "provider",
					retryable: false,
					details: expect.objectContaining({ responseValidation: issue }),
					persistence,
				}),
			);
			expect(history.some((entry) => entry.type === "message" && entry.message.role === "assistant")).toBe(false);
		} finally {
			await resumed.lifecycle.dispose();
		}
	});

	it("rehydrates the synchronous core state from a real file repository", async () => {
		const rootDir = await mkdtemp(join(tmpdir(), "vetta-greenfield-projection-"));
		temporaryRoots.push(rootDir);
		const createdSession = await createBackend(rootDir).create({ id: "session-1" });
		const createdAssembly = createdSession.createCoreAssembly();

		await createdAssembly.corePorts.turnControl.prompt({ text: "persist me" });

		expect(createdAssembly.corePorts.stateReader.readState()).toMatchObject({
			isStreaming: false,
			messageCount: 2,
		});
		expect(createdAssembly.corePorts.stateReader.readMessages().map((message) => message.role)).toEqual([
			"user",
			"assistant",
		]);
		const createdHistory = createdAssembly.historyReader.readHistory();
		expect(createdHistory).toMatchObject([
			{ type: "message", entryId: "event-2", parentId: null, message: { role: "user" } },
			{ type: "message", entryId: "event-3", parentId: "event-2", message: { role: "assistant" } },
		]);
		expect(createdAssembly.lifecycle.sessionPath).toMatch(/\.conversation\.jsonl$/);
		await createdAssembly.lifecycle.dispose();

		const resumedSession = await createBackend(rootDir).resume({ id: "session-1" });
		const resumedAssembly = resumedSession.createCoreAssembly();

		expect(resumedAssembly.corePorts.stateReader.readState()).toMatchObject({
			isStreaming: false,
			messageCount: 2,
		});
		expect(resumedAssembly.corePorts.stateReader.readMessages().map((message) => message.role)).toEqual([
			"user",
			"assistant",
		]);
		expect(resumedAssembly.historyReader.readHistory()).toEqual(createdHistory);
		expect(resumedAssembly.lifecycle.sessionPath).toBe(createdAssembly.lifecycle.sessionPath);
		await resumedAssembly.lifecycle.dispose();
	});

	it("persists history control and sends only the selected branch to the turn engine", async () => {
		const rootDir = await mkdtemp(join(tmpdir(), "vetta-greenfield-history-"));
		temporaryRoots.push(rootDir);
		const turnEngine = new RecordingTurnEngine();
		const backend = createBackend(rootDir, turnEngine);
		const session = await backend.create({ id: "session-1" });
		const assembly = session.createCoreAssembly();

		await assembly.corePorts.turnControl.prompt({ text: "first" });
		expect(await assembly.historyController.navigateForEdit("event-2")).toEqual({
			text: "first",
			cancelled: false,
		});
		expect(assembly.corePorts.stateReader.readMessages()).toEqual([]);

		await assembly.corePorts.turnControl.prompt({ text: "replacement" });
		expect(await assembly.historyController.switchBranch("event-2")).toEqual({ leafId: "event-3" });
		await assembly.corePorts.turnControl.prompt({ text: "old follow-up" });
		expect(turnEngine.inputs.map((messages) => messages.map(messageText))).toEqual([
			["first"],
			["replacement"],
			["first", "persisted response", "old follow-up"],
		]);

		expect(await assembly.historyController.switchBranch("event-6")).toEqual({ leafId: "event-7" });
		expect(assembly.corePorts.stateReader.readMessages().map(messageText)).toEqual([
			"replacement",
			"persisted response",
		]);
		expect(await assembly.historyController.replaceLastUserMessage("event-6")).toEqual({ leafId: null });

		await assembly.corePorts.turnControl.prompt({ text: "final" });
		await assembly.historyController.setName("renamed session");
		const fork = await assembly.historyController.forkSession("event-14");
		expect(fork.text).toBe("final");
		expect(fork.path).toMatch(/\.conversation\.jsonl$/);
		await assembly.lifecycle.dispose();

		const resumed = await backend.resume({ id: "session-1" });
		const resumedAssembly = resumed.createCoreAssembly();
		expect(resumedAssembly.corePorts.stateReader.readMessages().map(messageText)).toEqual([
			"final",
			"persisted response",
		]);
		const repository = new FileConversationRepository({ rootDir });
		expect(await repository.readDocument("session-1")).toMatchObject({
			journalVersion: 16,
			revision: 13,
			name: "renamed session",
			activeLeafId: "event-15",
		});
		await repository.close();
		await resumedAssembly.lifecycle.dispose();
	});

	it("preserves runtime rename while a turn is active", async () => {
		const rootDir = await mkdtemp(join(tmpdir(), "vetta-greenfield-rename-"));
		temporaryRoots.push(rootDir);
		const turnEngine = new BlockingTurnEngine();
		const session = await createBackend(rootDir, turnEngine).create({ id: "session-1" });
		const assembly = session.createCoreAssembly();
		const prompt = assembly.corePorts.turnControl.prompt({ text: "running" });
		await turnEngine.started;

		try {
			await assembly.historyController.setName("  renamed while running  ");
		} finally {
			turnEngine.finish();
		}
		await prompt;

		const repository = new FileConversationRepository({ rootDir });
		expect(await repository.readDocument("session-1")).toMatchObject({
			journalVersion: 4,
			revision: 3,
			name: "renamed while running",
			activeLeafId: "event-3",
		});
		await repository.close();
		await assembly.lifecycle.dispose();
	});
});

function createBackend(
	rootDir: string,
	turnEngine: TurnEnginePort = new CompletingTurnEngine(),
	wrapRepository?: (repository: FileConversationRepository) => ConversationRepository,
): KernelRuntimeSessionBackend<{ readonly id: string }> {
	return new KernelRuntimeSessionBackend({
		runtimeFactory: {
			create: (options, eventSink) =>
				createAssembly("create", rootDir, options.id, eventSink, turnEngine, wrapRepository),
			resume: (options, eventSink) =>
				createAssembly("resume", rootDir, options.id, eventSink, turnEngine, wrapRepository),
		},
	});
}

async function createAssembly(
	operation: "create" | "resume",
	rootDir: string,
	sessionId: string,
	eventSink: EventSink,
	turnEngine: TurnEnginePort,
	wrapRepository?: (repository: FileConversationRepository) => ConversationRepository,
) {
	let turnIndex = 0;
	const repository = new FileConversationRepository({ rootDir });
	const pipelineRepository = wrapRepository ? wrapRepository(repository) : repository;
	const modelRuntime = new RuntimeModel({
		initialModel: TEST_MODEL,
		initialThinkingLevel: "off",
		catalog: {
			refresh() {},
			listAvailable: () => [TEST_MODEL],
			find: (provider, modelId) =>
				TEST_MODEL.provider === provider && TEST_MODEL.id === modelId ? TEST_MODEL : undefined,
		},
		credentials: {
			resolve: async () => "test-key",
			refreshAuth: async () => {},
		},
	});
	const pipeline = new TurnPipeline({
		repository: pipelineRepository,
		snapshotProvider: new StaticRuntimeSnapshotProvider(snapshot(), modelRuntime),
		turnEngine,
		eventSink,
		clock: { now: () => Date.now() },
		idGenerator: {
			next: () => {
				turnIndex += 1;
				return `turn-${turnIndex}`;
			},
		},
	});
	const session =
		operation === "create"
			? await createAgentSession({ id: sessionId, pipeline })
			: await resumeAgentSession({ id: sessionId, pipeline });
	return {
		session,
		repository,
		conversationDocumentStore: repository,
		promptAdapter: {
			createRequest(request: { readonly text: string }) {
				return { payload: request, displayText: request.text };
			},
			async prepare(request: { readonly payload: unknown }) {
				const prompt = request.payload as { readonly text: string };
				return { action: "continue" as const, input: { message: userMessage(prompt.text) } };
			},
		},
		modelRuntime,
		identity: {
			cwd: rootDir,
			sessionPath: repository.resolveConversationPath(sessionId),
		},
		stateSource: {
			read: () => ({
				contextPercent: null,
				contextWindow: 8_000,
				activeToolNames: [] as string[],
			}),
		},
		dispose: () => repository.close(),
	};
}

class RejectingAssistantRepository implements ConversationRepository {
	constructor(private readonly inner: FileConversationRepository) {}

	create(input: Parameters<ConversationRepository["create"]>[0]) {
		return this.inner.create(input);
	}

	load(sessionId: string) {
		return this.inner.load(sessionId);
	}

	append(sessionId: string, expectedVersion: number, events: Parameters<ConversationRepository["append"]>[2]) {
		if (events.some((event) => event.type === "message.appended" && event.message.role === "assistant")) {
			return Promise.reject(
				new ConversationStorageError(
					CONVERSATION_STORAGE_ERROR_CODES.INVALID_EVENT,
					"Stored message.appended event for storage-failure does not match the schema at /message/role: Missing message role",
					{ stage: "validate_event", path: "/message/role" },
				),
			);
		}
		return this.inner.append(sessionId, expectedVersion, events);
	}

	saveSnapshot(sessionId: string, snapshot: Parameters<ConversationRepository["saveSnapshot"]>[1]) {
		return this.inner.saveSnapshot(sessionId, snapshot);
	}

	close() {
		return this.inner.close();
	}
}

const TEST_MODEL: Model<Api> = {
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

class CompletingTurnEngine implements TurnEnginePort {
	async *execute(): AsyncIterable<TurnEngineEvent> {
		yield { type: "message", message: assistantMessage("persisted response") };
		yield { type: "completed", stopReason: "stop" };
	}
}

class RecordingTurnEngine implements TurnEnginePort {
	readonly inputs: Message[][] = [];

	async *execute(request: TurnEngineRequest): AsyncIterable<TurnEngineEvent> {
		this.inputs.push([...request.messages]);
		yield { type: "message", message: assistantMessage("persisted response") };
		yield { type: "completed", stopReason: "stop" };
	}
}

class BlockingTurnEngine implements TurnEnginePort {
	readonly started: Promise<void>;
	private readonly released: Promise<void>;
	private markStarted: () => void = () => {};
	private release: () => void = () => {};

	constructor() {
		this.started = new Promise((resolve) => {
			this.markStarted = resolve;
		});
		this.released = new Promise((resolve) => {
			this.release = resolve;
		});
	}

	finish(): void {
		this.release();
	}

	async *execute(): AsyncIterable<TurnEngineEvent> {
		this.markStarted();
		await this.released;
		yield { type: "message", message: assistantMessage("persisted response") };
		yield { type: "completed", stopReason: "stop" };
	}
}

function snapshot(): RuntimeSnapshot {
	return {
		id: "snapshot-1",
		instructions: [],
		tools: new Map(),
		contextProviders: [],
		contextStrategy: {
			async prepare(input) {
				return { messages: input.messages, estimatedTokens: input.messages.length };
			},
		},
		toolPolicy: {
			async authorize() {
				return true;
			},
		},
		tokenBudget: 8_000,
		reservedOutputTokens: 1_000,
		observers: [],
	};
}

function userMessage(text: string): UserMessage {
	return { role: "user", content: text, timestamp: 1 };
}

function assistantMessage(text: string): AssistantMessage {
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
		stopReason: "stop",
		timestamp: 2,
	};
}

function messageText(message: Message): string {
	if (typeof message.content === "string") return message.content;
	return message.content
		.filter((content) => content.type === "text")
		.map((content) => content.text)
		.join("");
}
