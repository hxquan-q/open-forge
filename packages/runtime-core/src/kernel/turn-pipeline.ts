// Modified by The Open Forge contributors.
import type { Message, StopReason } from "@vetta/ai";
import type { ConversationDocument, ConversationDocumentReader } from "../conversation/document.js";
import type { RuntimeFailure } from "../failure-contract.js";
import { readRuntimePersistenceFailure } from "../failure-contract.js";
import { runtimeFailureFromAIErrorDetails } from "../failure-projection.js";
import type { RuntimeObservationPublisher } from "../observation/contracts.js";
import type { RuntimeExecutionObservationEvent, RuntimeMessageEnvelope } from "../runtime-execution-observation.js";
import type { RuntimeSessionObservationEvent } from "../session-observation.js";
import { projectRuntimeSessionTaskState } from "../task/session-projection.js";
import type { TaskEventBatch } from "../task/turn-binding.js";
import { planTaskEventsForTurnOutcome, planTaskEventsForTurnStart } from "../task/turn-binding.js";
import { type ContextCompactionCommitInput, ContextCompactionCommitter } from "./context-compaction-committer.js";
import type {
	Clock,
	ContextCompactionCommitResult,
	ContextCompactionRecord,
	ContextPreparationInput,
	ContextProvider,
	ConversationContinuationResult,
	ConversationContinuationStore,
	ConversationRepository,
	EventSink,
	HandledSessionInputResult,
	IdGenerator,
	InstructionBlock,
	KernelEvent,
	MessageAppendedEvent,
	ModelCallFrame,
	RuntimeInputRequestPreparer,
	RuntimeSessionFactEvent,
	RuntimeSnapshot,
	RuntimeSnapshotAcquireContext,
	RuntimeSnapshotLease,
	RuntimeSnapshotProvider,
	RuntimeTurnModelBinding,
	SessionContextRecord,
	SessionInput,
	SessionInputRequest,
	StoredConversation,
	StoredSessionEvent,
	TurnEngineContextCheckpointRequest,
	TurnEngineContextCheckpointResult,
	TurnEnginePort,
	TurnInputQueue,
	TurnPipelineStage,
	TurnResult,
	TurnSessionIdentity,
} from "./contracts.js";
import { type ConversationRecoveryPolicy, FailInterruptedTurnRecoveryPolicy } from "./conversation-recovery.js";
import {
	isTurnPersistenceError,
	KERNEL_ERROR_CODES,
	KernelError,
	TurnExecutionError,
	turnPersistenceError,
	turnProtocolError,
} from "./errors.js";
import { composeModelCallSystemPrompt, resolveModelCallFrame } from "./model-call-frame.js";
import { RUNTIME_PROVIDER_FAILURE_OBSERVATION } from "./provider-failure-observation.js";
import {
	projectRuntimeMessageEnvelope,
	reconcileRuntimeMessageEnvelopes,
	toRuntimeMessageEnvelope,
} from "./runtime-message-context.js";
import type { RuntimeSessionContextBuffer } from "./session-context-buffer.js";

export interface TurnPipelineOptions {
	readonly repository: ConversationRepository;
	readonly snapshotProvider: RuntimeSnapshotProvider;
	readonly turnEngine: TurnEnginePort;
	readonly eventSink: EventSink;
	readonly clock: Clock;
	readonly idGenerator: IdGenerator;
	readonly recoveryPolicy?: ConversationRecoveryPolicy;
	readonly runtimeContext?: RuntimeSessionContextBuffer;
	readonly conversationDocumentReader?: ConversationDocumentReader;
	readonly contextCompactionCommitter?: ContextCompactionCommitter;
	readonly conversationContinuationStore?: ConversationContinuationStore;
	readonly onConversationContinued?: (result: ConversationContinuationResult) => Promise<void> | void;
	readonly observationPublisher?: RuntimeObservationPublisher;
}

interface MutableTurnState {
	sessionId: string;
	readonly identity: TurnSessionIdentity;
	version: number;
	started: boolean;
	snapshot?: RuntimeSnapshot;
	readonly messages: Message[];
}

interface ContextCheckpointPreparation {
	readonly turnId: string;
	readonly snapshot: RuntimeSnapshot;
	readonly modelBinding?: RuntimeTurnModelBinding;
	readonly providerMessages: readonly Message[];
	readonly compactionSourceDocument?: ConversationDocument;
	readonly request: TurnEngineContextCheckpointRequest;
	readonly state: MutableTurnState;
	readonly signal: AbortSignal;
}

export class TurnPipeline {
	private readonly repository: ConversationRepository;
	private readonly snapshotProvider: RuntimeSnapshotProvider;
	private readonly turnEngine: TurnEnginePort;
	private readonly eventSink: EventSink;
	private readonly clock: Clock;
	private readonly idGenerator: IdGenerator;
	private readonly recoveryPolicy: ConversationRecoveryPolicy;
	private readonly runtimeContext: RuntimeSessionContextBuffer | undefined;
	private readonly conversationDocumentReader: ConversationDocumentReader | undefined;
	private readonly contextCompactionCommitter: ContextCompactionCommitter;
	private readonly conversationContinuationStore: ConversationContinuationStore | undefined;
	private readonly onConversationContinued:
		| ((result: ConversationContinuationResult) => Promise<void> | void)
		| undefined;
	private readonly observationPublisher: RuntimeObservationPublisher | undefined;
	/** 本 pipeline 持久追加的串行链，见 serializeAppend。 */
	private appendTail: Promise<void> = Promise.resolve();

	constructor(options: TurnPipelineOptions) {
		this.repository = options.repository;
		this.snapshotProvider = options.snapshotProvider;
		this.turnEngine = options.turnEngine;
		this.eventSink = options.eventSink;
		this.clock = options.clock;
		this.idGenerator = options.idGenerator;
		this.recoveryPolicy = options.recoveryPolicy ?? new FailInterruptedTurnRecoveryPolicy();
		this.runtimeContext = options.runtimeContext;
		this.conversationDocumentReader = options.conversationDocumentReader;
		this.conversationContinuationStore = options.conversationContinuationStore;
		this.onConversationContinued = options.onConversationContinued;
		this.observationPublisher = options.observationPublisher;
		this.contextCompactionCommitter =
			options.contextCompactionCommitter ??
			new ContextCompactionCommitter({
				repository: options.repository,
				eventSink: options.eventSink,
				clock: options.clock,
				conversationDocumentReader: options.conversationDocumentReader,
			});
	}

	async createSession(sessionId: string, cwd?: string, agentId?: string): Promise<void> {
		await this.repository.create({
			sessionId,
			createdAt: this.clock.now(),
			...(agentId ? { agentId } : {}),
			...(cwd ? { cwd } : {}),
		});
	}

	async resumeSession(sessionId: string): Promise<void> {
		const conversation = await this.repository.load(sessionId);
		const plan = this.recoveryPolicy.plan(conversation);
		if (plan.status === "ready") return;

		const event: StoredSessionEvent = {
			type: "turn.failed",
			sessionId,
			turnId: plan.turnId,
			error: {
				code: KERNEL_ERROR_CODES.TURN_INTERRUPTED,
				message: "Turn interrupted before the session was resumed",
			},
			timestamp: this.clock.now(),
		};
		await this.repository.append(sessionId, conversation.version, [event]);
		await this.publishSafely(event);
	}

	async recordContext(
		sessionIdentity: string | TurnSessionIdentity,
		records: readonly SessionContextRecord[],
	): Promise<void> {
		if (records.length === 0) return;
		const identity = normalizeSessionIdentity(sessionIdentity);
		const conversation = await this.repository.load(identity.sessionId);
		const timestamp = this.clock.now();
		const events: StoredSessionEvent[] = records.map((record) => ({
			type: "context.recorded",
			sessionId: identity.sessionId,
			record,
			timestamp: record.timestamp ?? timestamp,
		}));
		await this.repository.append(identity.sessionId, conversation.version, events);
		for (const event of events) await this.publishSafely(event);
	}

	/**
	 * 追加宿主显式提交的 Task/Artifact 事实（创建、计划、审批、Review、Artifact
	 * descriptor 等）。与 `recordContext` 同一模式：加载当前版本后原子追加并广播；
	 * 版本竞争由仓库的串行队列与调用方重试语义兜底。
	 */
	async recordTaskFacts(
		sessionIdentity: string | TurnSessionIdentity,
		facts: readonly RuntimeSessionFactEvent[],
	): Promise<void> {
		if (facts.length === 0) return;
		const identity = normalizeSessionIdentity(sessionIdentity);
		// 边界不变量：事实只能落进它声明归属的会话日志，串会话的记录直接拒绝。
		for (const fact of facts) {
			if (fact.sessionId !== identity.sessionId) {
				throw turnProtocolError(
					`task fact belongs to session "${fact.sessionId}", cannot record on "${identity.sessionId}"`,
				);
			}
		}
		const conversation = await this.repository.load(identity.sessionId);
		await this.repository.append(identity.sessionId, conversation.version, facts);
		for (const event of facts) await this.publishSafely(event);
	}

	/** 把状态机推导出的 Task 事件包装成持久化事实记录。 */
	private taskFactEvents(sessionId: string, batches: readonly TaskEventBatch[]): StoredSessionEvent[] {
		return batches.flatMap((batch) =>
			batch.events.map((taskEvent) => ({
				type: "task.lifecycle.recorded" as const,
				sessionId,
				task: taskEvent,
				timestamp: taskEvent.at,
			})),
		);
	}

	async run(
		sessionIdentity: string | TurnSessionIdentity,
		input: SessionInput,
		signal: AbortSignal,
		inputQueue?: TurnInputQueue,
	): Promise<TurnResult> {
		const result = await this.runTurn(sessionIdentity, input, signal, inputQueue);
		return assertTurnResult(result);
	}

	async runRequest(
		sessionIdentity: string | TurnSessionIdentity,
		request: SessionInputRequest,
		signal: AbortSignal,
		inputQueue?: TurnInputQueue,
		fallbackPreparer?: RuntimeInputRequestPreparer,
	): Promise<TurnResult | HandledSessionInputResult> {
		return this.runTurn(sessionIdentity, undefined, signal, inputQueue, [], false, request, fallbackPreparer);
	}

	async continue(
		sessionIdentity: string | TurnSessionIdentity,
		signal: AbortSignal,
		inputQueue?: TurnInputQueue,
		context: readonly SessionContextRecord[] = [],
	): Promise<TurnResult> {
		const result = await this.runTurn(sessionIdentity, undefined, signal, inputQueue, context);
		return assertTurnResult(result);
	}

	async retry(
		sessionIdentity: string | TurnSessionIdentity,
		signal: AbortSignal,
		inputQueue?: TurnInputQueue,
	): Promise<TurnResult> {
		const result = await this.runTurn(sessionIdentity, undefined, signal, inputQueue, [], true);
		return assertTurnResult(result);
	}

	private async runTurn(
		sessionIdentity: string | TurnSessionIdentity,
		input: SessionInput | undefined,
		signal: AbortSignal,
		inputQueue: TurnInputQueue | undefined,
		continuationContext: readonly SessionContextRecord[] = [],
		retrying = false,
		request?: SessionInputRequest,
		fallbackPreparer?: RuntimeInputRequestPreparer,
	): Promise<TurnResult | HandledSessionInputResult> {
		const identity = normalizeSessionIdentity(sessionIdentity);
		const turnId = this.idGenerator.next("turn");
		const state: MutableTurnState = {
			sessionId: identity.sessionId,
			identity,
			version: 0,
			started: false,
			messages: [],
		};
		let snapshotLease: RuntimeSnapshotLease | undefined;
		let assistantErrorMessage: string | undefined;
		let assistantErrorFailure: RuntimeFailure | undefined;
		let persistenceFailure: RuntimeFailure["persistence"];

		try {
			await this.enterStage(state.sessionId, turnId, "admission");
			signal.throwIfAborted();

			await this.enterStage(state.sessionId, turnId, "snapshot_binding");
			snapshotLease = await this.snapshotProvider.acquire({
				sessionId: state.sessionId,
				operationId: turnId,
				reason: "turn",
				signal,
				...(input ? { input } : {}),
				...(request ? { request } : {}),
			});
			if (request && !snapshotLease.snapshot.inputRequestPreparer && fallbackPreparer) {
				snapshotLease = await attachInputRequestPreparer(snapshotLease, fallbackPreparer, {
					sessionId: state.sessionId,
					operationId: turnId,
					reason: "turn",
					signal,
					request,
				});
			}
			const snapshot = snapshotLease.snapshot;
			const modelBinding = snapshotLease.modelBinding;
			state.snapshot = snapshot;
			signal.throwIfAborted();
			if (request) {
				if (!snapshot.inputRequestPreparer) {
					throw new Error("Runtime snapshot does not provide an input request preparer");
				}
				const preparedRequest = await snapshot.inputRequestPreparer.prepare(request, {
					sessionId: state.sessionId,
					turnId,
					signal,
					queueing: false,
					modelBinding,
				});
				signal.throwIfAborted();
				if (preparedRequest.action === "handled") {
					return { status: "handled", sessionId: state.sessionId };
				}
				input = preparedRequest.input;
			}

			await this.enterStage(state.sessionId, turnId, "conversation_loading");
			const conversation = await this.repository.load(state.sessionId);
			const conversationDocument = await this.conversationDocumentReader?.readDocument(state.sessionId);
			state.version = conversation.version;
			signal.throwIfAborted();

			const startedAt = this.clock.now();
			const startEvents: StoredSessionEvent[] = [
				{
					type: "turn.started",
					sessionId: state.sessionId,
					turnId,
					snapshotId: snapshot.id,
					timestamp: startedAt,
				},
			];
			const turnContext = input?.context ?? continuationContext;
			const trailingContext = input?.trailingContext ?? [];
			const turnMessageEnvelopes: RuntimeMessageEnvelope[] = [
				...turnContext.map((record) => ({
					kind: "context" as const,
					record,
					timestamp: record.timestamp ?? startedAt,
				})),
				...(input ? [{ kind: "message" as const, message: input.message }] : []),
				...trailingContext.map((record) => ({
					kind: "context" as const,
					record,
					timestamp: record.timestamp ?? startedAt,
				})),
			];
			const initialMessages: RuntimeMessageEnvelope[] = input ? [...turnMessageEnvelopes] : [];
			for (const record of turnContext) {
				startEvents.push({
					type: "context.appended",
					sessionId: state.sessionId,
					turnId,
					record,
					timestamp: record.timestamp ?? startedAt,
				});
			}
			if (input) {
				startEvents.push({
					type: "message.appended",
					sessionId: state.sessionId,
					turnId,
					message: input.message,
					timestamp: startedAt,
				});
			}
			for (const record of trailingContext) {
				startEvents.push({
					type: "context.appended",
					sessionId: state.sessionId,
					turnId,
					record,
					timestamp: record.timestamp ?? startedAt,
				});
			}
			startEvents.push(
				...this.taskFactEvents(
					state.sessionId,
					planTaskEventsForTurnStart(projectRuntimeSessionTaskState(conversation.events).tasks, {
						turnId,
						generation: snapshot.id,
						at: startedAt,
					}),
				),
			);
			await this.append(state, signal, startEvents);
			state.started = true;

			await this.enterStage(state.sessionId, turnId, "context_assembly");
			const providerMessages = await this.collectProviderMessages(
				snapshot.contextProviders,
				state.sessionId,
				turnId,
				conversation,
				input,
				signal,
			);
			const inputContextMessages = turnContext
				.filter(({ modelVisible }) => modelVisible)
				.map((record) => ({
					role: "user" as const,
					content: record.content,
					timestamp: record.timestamp ?? startedAt,
				}));
			const trailingContextMessages = trailingContext
				.filter(({ modelVisible }) => modelVisible)
				.map((record) => ({
					role: "user" as const,
					content: record.content,
					timestamp: record.timestamp ?? startedAt,
				}));
			const projectedHistory = projectConversationContext(snapshot, conversationDocument, conversation.messages);
			const modelHistory = retrying ? omitLastFailedAssistant(projectedHistory) : projectedHistory;
			const historyMessages = projectRuntimeModelMessages(modelHistory);
			const assembledMessages = input
				? [
						...historyMessages,
						...providerMessages,
						...inputContextMessages,
						input.message,
						...trailingContextMessages,
					]
				: [...historyMessages, ...providerMessages, ...inputContextMessages];
			let contextMessages = reconcileRuntimeMessageEnvelopes(assembledMessages, [
				...modelHistory,
				...providerMessages.map(toRuntimeMessageEnvelope),
				...turnMessageEnvelopes,
			]);

			await this.enterStage(state.sessionId, turnId, "context_preparation");
			const preparationInput = {
				sessionId: state.sessionId,
				turnId,
				messages: assembledMessages,
				historyMessages,
				transientMessages: providerMessages,
				reason: "turn_start" as const,
				tokenBudget: snapshot.tokenBudget,
				reservedOutputTokens: snapshot.reservedOutputTokens,
				modelBinding,
				document: conversationDocument,
				reportObservation: (observation: RuntimeSessionObservationEvent) =>
					this.publishObservation(state.sessionId, turnId, observation),
			};
			const prepared = await snapshot.contextStrategy.prepare(preparationInput, signal);
			signal.throwIfAborted();

			if (prepared.compaction) {
				const document = await this.commitCompaction(turnId, prepared.compaction, state, signal, snapshot);
				await this.finalizeCommittedCompaction(
					prepared.compaction,
					preparationInput,
					document,
					turnId,
					state,
					signal,
					snapshot,
				);
				contextMessages = reconcileRuntimeMessageEnvelopes(prepared.messages, [
					...projectConversationContext(snapshot, document, prepared.messages),
					...providerMessages.map(toRuntimeMessageEnvelope),
				]);
			} else {
				contextMessages = reconcileRuntimeMessageEnvelopes(prepared.messages, contextMessages);
			}

			let executionMessages = prepared.messages;
			let initialModelCallFrame: ModelCallFrame | undefined;
			let initialModelCallFramePromise: Promise<ModelCallFrame> | undefined;
			let instructionOverride: readonly InstructionBlock[] | undefined;
			if (input && snapshot.agentRunPreparer) {
				const preparationResult = await snapshot.agentRunPreparer.prepare({
					get sessionId() {
						return state.sessionId;
					},
					turnId,
					signal,
					input,
					messages: prepared.messages,
					modelBinding,
					resolveSystemPrompt: async () => {
						initialModelCallFramePromise ??= resolveModelCallFrame(snapshot, {
							sessionId: state.sessionId,
							turnId,
							signal,
							input,
							messages: prepared.messages,
							modelBinding,
						});
						initialModelCallFrame = await initialModelCallFramePromise;
						return composeModelCallSystemPrompt(initialModelCallFrame);
					},
				});
				signal.throwIfAborted();
				const preparationContext = preparationResult?.context ?? [];
				if (preparationContext.length > 0) {
					const timestamp = this.clock.now();
					initialMessages.push(
						...preparationContext.map((record) => ({
							kind: "context" as const,
							record,
							timestamp: record.timestamp ?? timestamp,
						})),
					);
					await this.append(
						state,
						signal,
						preparationContext.map((record) => ({
							type: "context.appended" as const,
							sessionId: state.sessionId,
							turnId,
							record,
							timestamp: record.timestamp ?? timestamp,
						})),
					);
					executionMessages = [
						...prepared.messages,
						...preparationContext
							.filter(({ modelVisible }) => modelVisible)
							.map((record) => ({
								role: "user" as const,
								content: record.content,
								timestamp: record.timestamp ?? timestamp,
							})),
					];
					contextMessages = [
						...contextMessages,
						...preparationContext.map((record) => ({
							kind: "context" as const,
							record,
							timestamp: record.timestamp ?? timestamp,
						})),
					];
				}
				instructionOverride = preparationResult?.instructionOverride;
			}

			await this.enterStage(state.sessionId, turnId, "execution");
			let stopReason: StopReason | undefined;
			for await (const event of this.turnEngine.execute({
				get sessionId() {
					return state.sessionId;
				},
				turnId,
				snapshot,
				modelBinding,
				messages: executionMessages,
				contextMessages,
				initialMessages,
				initialModelCallFrame,
				instructionOverride,
				signal,
				inputQueue,
				input,
				appendQueuedContext: async (records) => {
					const timestamp = this.clock.now();
					await this.append(
						state,
						signal,
						records.map((record) => ({
							type: "context.appended" as const,
							sessionId: state.sessionId,
							turnId,
							record,
							timestamp: record.timestamp ?? timestamp,
						})),
					);
				},
				checkpoint: async (request, checkpointSignal) =>
					await this.prepareContextCheckpoint({
						turnId,
						snapshot,
						modelBinding,
						providerMessages,
						compactionSourceDocument:
							request.reason === "model_call" && (request.modelCallIndex ?? 0) === 0
								? conversationDocument
								: undefined,
						request,
						state,
						signal: checkpointSignal,
					}),
			})) {
				if (stopReason) {
					throw turnProtocolError("Turn engine emitted an event after completion");
				}
				if (event.type === "execution_observation") {
					await this.publishExecutionObservation(state.sessionId, turnId, event.observation);
					continue;
				}
				const messageFailure =
					event.type === "message"
						? (event.failure ??
							(event.message.role === "assistant" && event.message.failure
								? runtimeFailureFromAIErrorDetails(event.message.failure)
								: undefined))
						: undefined;
				if (
					signal.aborted &&
					event.type === "observation" &&
					event.observation.type === "lifecycle" &&
					event.observation.phase === "turn_end"
				) {
					await this.publishObservation(state.sessionId, turnId, event.observation);
					continue;
				}
				if (
					signal.aborted &&
					event.type === "message" &&
					event.message.role === "assistant" &&
					event.message.stopReason === "aborted"
				) {
					const storedEvent: MessageAppendedEvent = {
						type: "message.appended",
						sessionId: state.sessionId,
						turnId,
						message: event.message,
						...(messageFailure ? { failure: messageFailure } : {}),
						...(event.origin ? { origin: event.origin } : {}),
						timestamp: this.clock.now(),
					};
					await this.append(state, signal, [storedEvent]);
					state.messages.push(event.message);
					continue;
				}
				signal.throwIfAborted();
				if (event.type === "completed") {
					if (event.stopReason === "error") {
						throw new TurnExecutionError({
							code: assistantErrorFailure?.code ?? "PROVIDER_ERROR",
							message: assistantErrorMessage || "Provider returned an assistant error response",
							retryable: assistantErrorFailure?.retryable ?? false,
							origin: assistantErrorFailure?.origin ?? "provider",
							...(assistantErrorFailure?.details ? { details: assistantErrorFailure.details } : {}),
						});
					}
					stopReason = event.stopReason;
					continue;
				}
				if (event.type === "observation") {
					await this.publishObservation(state.sessionId, turnId, event.observation);
					continue;
				}
				if (event.message.role === "assistant" && event.message.stopReason === "error") {
					assistantErrorMessage =
						event.message.errorMessage?.trim() || extractAssistantText(event.message.content).trim() || undefined;
					assistantErrorFailure = messageFailure;
				}

				const storedEvent: MessageAppendedEvent = {
					type: "message.appended",
					sessionId: state.sessionId,
					turnId,
					message: event.message,
					...(messageFailure ? { failure: messageFailure } : {}),
					...(event.origin ? { origin: event.origin } : {}),
					timestamp: this.clock.now(),
				};
				try {
					await this.append(state, signal, [storedEvent]);
				} catch (error) {
					if (messageFailure) {
						assistantErrorFailure = messageFailure;
						assistantErrorMessage =
							event.message.role === "assistant"
								? event.message.errorMessage?.trim() || assistantErrorMessage
								: assistantErrorMessage;
						persistenceFailure = describePersistenceFailure(
							error,
							event.message.role === "assistant" ? "/message" : "/event",
						);
						await this.reportPersistenceFailure(state.sessionId, turnId, persistenceFailure);
					}
					throw error;
				}
				state.messages.push(event.message);
				await this.appendRuntimeContext(turnId, state, signal);
			}

			if (!stopReason) {
				throw turnProtocolError("Turn engine completed without a terminal event");
			}

			await this.enterStage(state.sessionId, turnId, "finalization");
			await this.appendRuntimeContext(turnId, state, signal);
			const completedEvent: StoredSessionEvent = {
				type: "turn.completed",
				sessionId: state.sessionId,
				turnId,
				stopReason,
				timestamp: this.clock.now(),
			};
			// 成功路径不走 appendTerminalEvent；Task 终态推进（→ awaiting_review）
			// 在同一事务批里与 turn.completed 一起落盘。
			const freshConversation = await this.repository.load(state.sessionId);
			state.version = freshConversation.version;
			await this.append(state, signal, [
				completedEvent,
				...this.taskFactEvents(
					state.sessionId,
					planTaskEventsForTurnOutcome(projectRuntimeSessionTaskState(freshConversation.events).tasks, {
						turnId,
						outcome: "completed",
						at: completedEvent.timestamp,
					}),
				),
			]);

			return {
				status: "completed",
				sessionId: state.sessionId,
				turnId,
				stopReason,
				messages: state.messages,
			};
		} catch (error) {
			if (signal.aborted || isAbortError(error)) {
				const reason = abortReason(signal);
				const terminalResult = await this.appendTerminalSafely(turnId, state, {
					type: "turn.cancelled",
					sessionId: state.sessionId,
					turnId,
					reason,
					timestamp: this.clock.now(),
				});
				if (!terminalResult.ok) throw turnPersistenceError(terminalResult.error);
				return {
					status: "cancelled",
					sessionId: state.sessionId,
					turnId,
					reason,
					messages: state.messages,
				};
			}
			// Request preparation 属于宿主 prompt admission。它尚未写入 turn.started；
			// 保持抛错让 Runtime Host 记录 prompt_rejected，而不是伪造一个没有用户消息的 failed Turn。
			if (request && !state.started) throw error;

			let normalized = normalizeError(error);
			if (assistantErrorFailure && persistenceFailure) {
				const diagnostic =
					readRuntimePersistenceFailure(persistenceFailure) ?? describePersistenceFailure(error, "/message");
				normalized = { ...assistantErrorFailure, persistence: diagnostic };
			}
			await this.publishSafely({
				type: "turn.execution_failed",
				sessionId: state.sessionId,
				turnId,
				error: normalized,
				timestamp: this.clock.now(),
			});
			const terminalResult = await this.appendTerminalSafely(turnId, state, {
				type: "turn.failed",
				sessionId: state.sessionId,
				turnId,
				error: normalized,
				timestamp: this.clock.now(),
			});
			if (!terminalResult.ok) {
				const persistence = describePersistenceFailure(terminalResult.error, "/event");
				const failure = assistantErrorFailure
					? { ...assistantErrorFailure, persistence }
					: { ...normalized, persistence };
				throw turnPersistenceError(terminalResult.error, { turnId, failure });
			}
			return {
				status: "failed",
				sessionId: state.sessionId,
				turnId,
				error: normalized,
				messages: state.messages,
			};
		} finally {
			this.runtimeContext?.clear();
			await this.releaseSnapshotSafely(snapshotLease, state.sessionId, turnId);
		}
	}

	private async prepareContextCheckpoint(
		checkpoint: ContextCheckpointPreparation,
	): Promise<TurnEngineContextCheckpointResult | undefined> {
		const { request, signal, snapshot, state, turnId } = checkpoint;
		const conversation = await this.repository.load(state.sessionId);
		const currentDocument = await this.conversationDocumentReader?.readDocument(state.sessionId);
		const historyMessages = projectRuntimeModelMessages(
			projectConversationContext(snapshot, currentDocument, conversation.messages),
		);
		const preparationInput = {
			sessionId: state.sessionId,
			turnId,
			messages: request.messages,
			historyMessages,
			transientMessages: checkpoint.providerMessages,
			reason: request.reason,
			modelCallIndex: request.modelCallIndex,
			triggeringAssistantMessage: request.assistantMessage,
			recoveryAttempt: request.recoveryAttempt,
			tokenBudget: snapshot.tokenBudget,
			reservedOutputTokens: snapshot.reservedOutputTokens,
			modelBinding: checkpoint.modelBinding,
			document: currentDocument,
			compactionSourceDocument: checkpoint.compactionSourceDocument,
			reportObservation: (observation: RuntimeSessionObservationEvent) =>
				this.publishObservation(state.sessionId, turnId, observation),
		} as const;
		const prepared = await snapshot.contextStrategy.prepare(preparationInput, signal);
		signal.throwIfAborted();

		if (!prepared.compaction) {
			if (request.reason === "assistant_error" && prepared.retry !== true) return undefined;
			return {
				messages: prepared.messages,
				...(prepared.retry === true ? { contextMessages: prepared.messages, retry: true } : {}),
			};
		}

		const committedDocument = await this.commitCompaction(turnId, prepared.compaction, state, signal, snapshot);
		const commitResult = await this.finalizeCommittedCompaction(
			prepared.compaction,
			preparationInput,
			committedDocument,
			turnId,
			state,
			signal,
			snapshot,
		);
		const contextMessageEnvelopes = reconcileRuntimeMessageEnvelopes(prepared.messages, [
			...projectConversationContext(snapshot, committedDocument, prepared.messages),
			...checkpoint.providerMessages.map(toRuntimeMessageEnvelope),
		]);

		return {
			messages: prepared.messages,
			contextMessages: prepared.messages,
			contextMessageEnvelopes,
			retry:
				request.reason !== "model_call" &&
				prepared.compaction.reason === "overflow" &&
				commitResult?.continueExecution !== false,
		};
	}

	private async commitCompaction(
		turnId: string,
		record: ContextCompactionRecord,
		state: MutableTurnState,
		signal: AbortSignal,
		snapshot: RuntimeSnapshot,
	): Promise<ConversationDocument | undefined> {
		try {
			// 压缩与事件循环并发共享 state.version（BUG-0110）：持久写入排进 serializeAppend，
			// 乐观沿用镜像版本，命中类型化版本冲突再刷新一次重试（对齐 appendTerminalEvent 的模式）。
			// 发布、观察者通知与文档读取留在临界区之外——观察者回调可能再次入队本会话的追加，
			// 放进锁里会自锁，也会让后续追加排在多次文件 I/O 之后。
			const input: ContextCompactionCommitInput = {
				sessionId: state.sessionId,
				turnId,
				expectedVersion: state.version,
				record,
				snapshot,
				signal,
			};
			const appended = await this.serializeAppend(async () => {
				let expectedVersion = state.version;
				for (let attempt = 0; ; attempt += 1) {
					try {
						const attempted = await this.contextCompactionCommitter.appendEvent({
							...input,
							expectedVersion,
						});
						state.version = attempted.version;
						return attempted;
					} catch (error) {
						if (attempt === 0 && isConversationVersionConflict(error)) {
							const fresh = await this.repository.load(state.sessionId);
							expectedVersion = fresh.version;
							state.version = fresh.version;
							continue;
						}
						throw error;
					}
				}
			});
			const result = await this.contextCompactionCommitter.settle(input, appended);
			return result.document;
		} catch (error) {
			if (record.reason !== "manual") {
				await this.publishObservation(state.sessionId, turnId, {
					type: "compaction.end",
					success: false,
					reason: record.reason,
					errorMessage: `Failed to persist context compaction: ${errorMessage(error)}`,
					source: "runtime-core",
				});
			}
			throw error;
		}
	}

	private async continueAfterCompaction(
		commitResult: ContextCompactionCommitResult | undefined,
		turnId: string,
		state: MutableTurnState,
		signal: AbortSignal,
	): Promise<ConversationContinuationResult | undefined> {
		const directive = commitResult?.continuation;
		if (!directive) return undefined;
		const store = this.conversationContinuationStore;
		if (!store) throw turnProtocolError("Context strategy requested continuation without a continuation store");
		const snapshot = state.snapshot;
		if (!snapshot) throw turnProtocolError("Conversation continuation requires a bound runtime snapshot");
		signal.throwIfAborted();

		const sourceSessionId = state.sessionId;
		let sourceVersion = state.version;
		const result = await this.serializeAppend(async () => {
			// 与压缩提交同理：排队等本会话在途追加落定后再取版本，避免以陈旧 expectedVersion
			// 续接而命中 VERSION_CONFLICT（BUG-0110）。
			sourceVersion = state.version;
			return await store.continueConversation({
				sourceSessionId,
				expectedVersion: sourceVersion,
				turnId,
				snapshotId: snapshot.id,
				reason: directive.reason,
				timestamp: this.clock.now(),
			});
		});
		// 续接把源会话在磁盘上推进了一版，而 state.sessionId 要到几步之后才切换：这个窗口里
		// 镜像必须与磁盘一致，否则排在本闭包之后的追加会以陈旧 expectedVersion 失败（BUG-0110 同类）。
		state.version = result.sourceVersion;
		if (
			result.sourceSessionId !== sourceSessionId ||
			result.sourceVersion !== sourceVersion + 1 ||
			result.transferredEvent.sessionId !== sourceSessionId ||
			result.transferredEvent.turnId !== turnId ||
			result.transferredEvent.targetSessionId !== result.sessionId ||
			result.transferredEvent.reason !== directive.reason ||
			result.continuedEvent.sessionId !== result.sessionId ||
			result.continuedEvent.turnId !== turnId ||
			result.continuedEvent.sourceSessionId !== sourceSessionId ||
			result.continuedEvent.snapshotId !== snapshot.id ||
			result.continuedEvent.reason !== directive.reason ||
			result.seedConversation.sessionId !== result.sessionId ||
			result.seedDocument.identity.sessionId !== result.sessionId ||
			result.seedConversation.version !== 0 ||
			result.seedDocument.journalVersion !== 0 ||
			result.version !== 1
		) {
			throw turnProtocolError("Conversation continuation store returned an inconsistent transition");
		}

		await this.publishSafely(result.transferredEvent);
		await this.notifyObserversSafely(snapshot, result.transferredEvent, signal);

		state.identity.transition(result.sessionId);
		state.sessionId = result.sessionId;
		state.version = 0;
		await this.publishSafely({
			type: "conversation.continued",
			sourceSessionId,
			sourceSessionPath: result.sourceSessionPath,
			sessionId: result.sessionId,
			sessionDirectory: result.sessionDirectory,
			sessionPath: result.sessionPath,
			turnId,
			reason: directive.reason,
			conversation: result.seedConversation,
			document: result.seedDocument,
			timestamp: result.continuedEvent.timestamp,
		});
		await this.publishSafely(result.continuedEvent);
		state.version = result.version;
		await this.onConversationContinued?.(result);
		await this.notifyObserversSafely(snapshot, result.continuedEvent, signal);
		return result;
	}

	private async finalizeCommittedCompaction(
		record: ContextCompactionRecord,
		input: ContextPreparationInput,
		document: ConversationDocument | undefined,
		turnId: string,
		state: MutableTurnState,
		signal: AbortSignal,
		snapshot: RuntimeSnapshot,
	): Promise<ContextCompactionCommitResult | undefined> {
		const commitResult = await snapshot.contextStrategy.onCompactionCommitted?.(record, input, signal, document);
		if (!commitResult?.continuation) return commitResult;

		let continuationResult: ConversationContinuationResult;
		try {
			const result = await this.continueAfterCompaction(commitResult, turnId, state, signal);
			if (!result) throw turnProtocolError("Conversation continuation did not produce a transition result");
			continuationResult = result;
		} catch (error) {
			try {
				await snapshot.contextStrategy.onCompactionContinuationFailed?.(record, input, error, signal);
			} catch (notificationError) {
				await this.publishSafely({
					type: "observer.failed",
					sessionId: state.sessionId,
					turnId,
					observerId: "context-strategy.continuation-failed",
					error: errorMessage(notificationError),
					timestamp: this.clock.now(),
				});
			}
			throw error;
		}

		const finalization = await snapshot.contextStrategy.onCompactionContinuationCommitted?.(
			record,
			input,
			continuationResult,
			signal,
		);
		return finalization ? { ...commitResult, continueExecution: finalization.continueExecution } : commitResult;
	}

	private async collectProviderMessages(
		providers: readonly ContextProvider[],
		sessionId: string,
		turnId: string,
		conversation: StoredConversation,
		input: SessionInput | undefined,
		signal: AbortSignal,
	): Promise<readonly Message[]> {
		const messages: Message[] = [];
		for (const provider of providers) {
			signal.throwIfAborted();
			const provided = await provider.provide(
				{
					sessionId,
					turnId,
					conversation,
					input,
				},
				signal,
			);
			messages.push(...provided);
		}
		return messages;
	}

	private async append(
		state: MutableTurnState,
		signal: AbortSignal,
		events: readonly StoredSessionEvent[],
	): Promise<void> {
		await this.serializeAppend(async () => {
			const result = await this.repository.append(state.sessionId, state.version, events);
			state.version = result.version;
		});
		for (const event of events) {
			await this.publishSafely(event);
			await this.notifyObserversSafely(state.snapshot, event, signal);
		}
	}

	/**
	 * 串行化同一 pipeline 的持久追加与版本推进。
	 *
	 * agent 链上的 checkpoint 回调（压缩提交）与事件循环体是两个并发写者，却共享同一个
	 * `state.version` 内存镜像；不串行时压缩可能拿着落后一版的 expectedVersion 提交，
	 * 命中 VERSION_CONFLICT 而丢失整次压缩（BUG-0110）。发布与观察者通知刻意留在临界区
	 * 之外——观察者回调可能再次触发本会话的追加，放进锁里会自锁。
	 */
	private serializeAppend<T>(operation: () => Promise<T>): Promise<T> {
		const result = this.appendTail.then(operation);
		this.appendTail = result.then(
			() => undefined,
			() => undefined,
		);
		return result;
	}

	private async appendTerminalSafely(
		turnId: string,
		state: MutableTurnState,
		event: StoredSessionEvent,
	): Promise<{ readonly ok: true } | { readonly ok: false; readonly error: unknown }> {
		if (!state.started) return { ok: true };
		// Terminal lifecycle facts are durable state, not cancellable work. A turn's
		// AbortSignal is already aborted on normal cancellation and must not be reused
		// for the final repository append or observer notification.
		const terminalSignal = new AbortController().signal;
		try {
			try {
				await this.appendRuntimeContext(turnId, state, terminalSignal);
			} catch (error) {
				// Context is auxiliary. Preserve the terminal fact even when a context
				// producer failed during cancellation or shutdown.
				await this.publishSafely({
					type: "observer.failed",
					sessionId: state.sessionId,
					turnId,
					observerId: "runtime-context",
					error: errorMessage(error),
					timestamp: this.clock.now(),
				});
			}
			await this.appendTerminalEvent(state, terminalSignal, event);
			return { ok: true };
		} catch (error) {
			await this.publishSafely({
				type: "observer.failed",
				sessionId: state.sessionId,
				turnId,
				observerId: "conversation-repository",
				error: errorMessage(error),
				timestamp: this.clock.now(),
			});
			return { ok: false, error };
		}
	}

	private async appendTerminalEvent(
		state: MutableTurnState,
		signal: AbortSignal,
		event: StoredSessionEvent,
	): Promise<void> {
		for (let attempt = 0; attempt < 2; attempt += 1) {
			let appended: StoredSessionEvent[] | undefined;
			let alreadyTerminal = false;
			// 终态追加与压缩提交共享 state.version 镜像（BUG-0110）：load+append 必须排进
			// serializeAppend，否则取消/超时路径的终态可能落在压缩闭包的 load 与 append 之间，
			// 把 VERSION_CONFLICT 转嫁给压缩提交。发布与通知留在锁外，与 append() 一致。
			await this.serializeAppend(async () => {
				const conversation = await this.repository.load(state.sessionId);
				const existingTerminal = conversation.events.find(
					(candidate) =>
						candidate.turnId === event.turnId &&
						(candidate.type === "turn.completed" ||
							candidate.type === "turn.cancelled" ||
							candidate.type === "turn.failed" ||
							candidate.type === "turn.transferred"),
				);
				if (existingTerminal) {
					state.version = conversation.version;
					alreadyTerminal = true;
					return;
				}
				const recovery = this.recoveryPolicy.plan(conversation);
				if (recovery.status !== "interrupt" || recovery.turnId !== event.turnId) {
					throw turnProtocolError(
						`Conversation ${state.sessionId} cannot append terminal event for turn ${event.turnId}`,
					);
				}
				const terminalEvents = [
					event,
					...this.taskFactEvents(
						state.sessionId,
						planTaskEventsForTurnOutcome(projectRuntimeSessionTaskState(conversation.events).tasks, {
							turnId: event.turnId,
							outcome:
								event.type === "turn.completed"
									? "completed"
									: event.type === "turn.failed"
										? "failed"
										: "cancelled",
							at: event.timestamp,
							...(event.type === "turn.cancelled" && event.reason !== undefined ? { reason: event.reason } : {}),
							...(event.type === "turn.failed" ? { reason: event.error.code } : {}),
						}),
					),
				];
				try {
					const result = await this.repository.append(
						conversation.sessionId,
						conversation.version,
						terminalEvents,
					);
					state.version = result.version;
					appended = terminalEvents;
				} catch (error) {
					if (attempt === 0) return;
					throw error;
				}
			});
			if (alreadyTerminal) return;
			if (appended) {
				for (const terminalEvent of appended) {
					await this.publishSafely(terminalEvent);
					await this.notifyObserversSafely(state.snapshot, terminalEvent, signal);
				}
				return;
			}
		}
	}

	private async appendRuntimeContext(turnId: string, state: MutableTurnState, signal: AbortSignal): Promise<void> {
		await this.runtimeContext?.flush(async (records) => {
			const timestamp = this.clock.now();
			await this.append(
				state,
				signal,
				records.map((record: SessionContextRecord) => ({
					type: "context.appended" as const,
					sessionId: state.sessionId,
					turnId,
					record,
					timestamp: record.timestamp ?? timestamp,
				})),
			);
		});
	}

	private async enterStage(sessionId: string, turnId: string, stage: TurnPipelineStage): Promise<void> {
		await this.publishSafely({
			type: "pipeline.stage",
			sessionId,
			turnId,
			stage,
			timestamp: this.clock.now(),
		});
	}

	private async publishObservation(
		sessionId: string,
		turnId: string,
		observation: RuntimeSessionObservationEvent,
	): Promise<void> {
		await this.publishSafely({
			type: "session.observation",
			sessionId,
			turnId,
			observation,
			timestamp: observation.timestamp ?? this.clock.now(),
		});
	}

	private async publishExecutionObservation(
		sessionId: string,
		turnId: string,
		observation: RuntimeExecutionObservationEvent,
	): Promise<void> {
		await this.publishSafely({
			type: "execution.observation",
			sessionId,
			turnId,
			observation,
			timestamp: this.clock.now(),
		});
	}

	private async notifyObserversSafely(
		snapshot: RuntimeSnapshot | undefined,
		event: StoredSessionEvent,
		signal: AbortSignal,
	): Promise<void> {
		if (!snapshot) return;
		for (const observer of snapshot.observers) {
			try {
				await observer.observe(event, signal);
			} catch (error) {
				await this.publishSafely({
					type: "observer.failed",
					sessionId: event.sessionId,
					turnId: event.turnId ?? "manual-context-compaction",
					observerId: observer.id,
					error: errorMessage(error),
					timestamp: this.clock.now(),
				});
			}
		}
	}

	private async publishSafely(event: KernelEvent): Promise<void> {
		try {
			await this.eventSink.publish(event);
		} catch {
			// Event sinks are observational and cannot change turn semantics.
		}
	}

	private async reportPersistenceFailure(
		sessionId: string,
		turnId: string,
		diagnostic: NonNullable<RuntimeFailure["persistence"]>,
	): Promise<void> {
		this.observationPublisher?.record(
			RUNTIME_PROVIDER_FAILURE_OBSERVATION,
			{
				phase: "stream",
				persistence: {
					code: diagnostic.code,
					stage: diagnostic.stage,
					...(diagnostic.path ? { path: diagnostic.path } : {}),
				},
			},
			{ sessionId, turnId },
		);
		await this.publishSafely({
			type: "observer.failed",
			sessionId,
			turnId,
			observerId: "conversation-repository",
			error: `${diagnostic.code} stage=${diagnostic.stage} path=${diagnostic.path ?? "/"}`,
			timestamp: this.clock.now(),
		});
	}

	private async releaseSnapshotSafely(
		lease: RuntimeSnapshotLease | undefined,
		sessionId: string,
		turnId: string,
	): Promise<void> {
		if (!lease) return;
		try {
			await lease.release();
		} catch (error) {
			await this.publishSafely({
				type: "observer.failed",
				sessionId,
				turnId,
				observerId: "runtime-snapshot-provider",
				error: errorMessage(error),
				timestamp: this.clock.now(),
			});
		}
	}
}

function isAbortError(error: unknown): boolean {
	return error instanceof Error && error.name === "AbortError";
}

function abortReason(signal: AbortSignal): string | undefined {
	if (typeof signal.reason === "string") return signal.reason;
	if (signal.reason instanceof Error) return signal.reason.message;
	return undefined;
}

function normalizeError(error: unknown): RuntimeFailure {
	if (error instanceof TurnExecutionError) return error.failure;
	if (isTurnPersistenceError(error) && error.failure) return error.failure;
	if (error instanceof KernelError) {
		return {
			code: error.code,
			message: error.message,
			retryable: false,
			origin: "runtime",
		};
	}
	return {
		code: KERNEL_ERROR_CODES.TURN_FAILED,
		message: errorMessage(error),
		retryable: false,
		origin: "runtime",
	};
}

function describePersistenceFailure(error: unknown, fallbackPath: string): NonNullable<RuntimeFailure["persistence"]> {
	const candidate =
		typeof error === "object" && error !== null
			? (error as { code?: unknown; stage?: unknown; path?: unknown; message?: unknown })
			: {};
	return {
		code: typeof candidate.code === "string" && candidate.code ? candidate.code : "conversation_write_failed",
		stage: typeof candidate.stage === "string" && candidate.stage ? candidate.stage : "append",
		path: typeof candidate.path === "string" && candidate.path ? candidate.path : fallbackPath,
		...(typeof candidate.message === "string" && candidate.message
			? { message: candidate.message.slice(0, 300) }
			: {}),
	};
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/**
 * 仓储在 expectedVersion 落后时抛出的类型化冲突码（runtime-storage
 * `CONVERSATION_STORAGE_ERROR_CODES.VERSION_CONFLICT`）。kernel 不依赖 runtime-storage，
 * 这里按错误码字符串判别，只用于「刷新一次版本再重试」的定向恢复，不吞其他失败。
 */
function isConversationVersionConflict(error: unknown): boolean {
	return error instanceof Error && (error as { code?: unknown }).code === "conversation_version_conflict";
}

function extractAssistantText(content: Message["content"]): string {
	if (typeof content === "string") return content;
	return content
		.filter((part): part is Extract<Message["content"][number], { type: "text" }> => part.type === "text")
		.map((part) => part.text)
		.join("");
}

function normalizeSessionIdentity(identity: string | TurnSessionIdentity): TurnSessionIdentity {
	if (typeof identity !== "string") return identity;
	let sessionId = identity;
	return {
		get sessionId() {
			return sessionId;
		},
		transition(nextSessionId) {
			sessionId = nextSessionId;
		},
	};
}

function assertTurnResult(result: TurnResult | HandledSessionInputResult): TurnResult {
	if (result.status === "handled") throw new Error("A prepared SessionInput cannot produce a handled result");
	return result;
}

async function attachInputRequestPreparer(
	lease: RuntimeSnapshotLease,
	preparer: RuntimeInputRequestPreparer,
	context: RuntimeSnapshotAcquireContext,
): Promise<RuntimeSnapshotLease> {
	let bound: RuntimeInputRequestPreparer;
	try {
		bound = (await preparer.bindForTurn?.(context)) ?? preparer;
	} catch (error) {
		await lease.release();
		throw error;
	}
	let released = false;
	return {
		...lease,
		snapshot: Object.freeze({ ...lease.snapshot, inputRequestPreparer: bound }),
		async release() {
			if (released) return;
			released = true;
			const results = await Promise.allSettled([bound.releaseTurnBinding?.(), lease.release()]);
			const errors = results
				.filter((result): result is PromiseRejectedResult => result.status === "rejected")
				.map(({ reason }) => reason);
			if (errors.length > 0) throw new AggregateError(errors, "Failed to release Prompt input generation");
		},
	};
}

function projectConversationContext(
	snapshot: RuntimeSnapshot,
	document: ConversationDocument | undefined,
	fallbackMessages: readonly Message[],
): readonly RuntimeMessageEnvelope[] {
	return document && snapshot.conversationContextProjector
		? snapshot.conversationContextProjector.project(document)
		: fallbackMessages.map(toRuntimeMessageEnvelope);
}

function projectRuntimeModelMessages(envelopes: readonly RuntimeMessageEnvelope[]): readonly Message[] {
	return envelopes.flatMap((envelope) => {
		const message = projectRuntimeMessageEnvelope(envelope);
		return message ? [message] : [];
	});
}

function omitLastFailedAssistant(envelopes: readonly RuntimeMessageEnvelope[]): readonly RuntimeMessageEnvelope[] {
	let failedAssistantIndex = -1;
	for (let index = envelopes.length - 1; index >= 0; index -= 1) {
		const envelope = envelopes[index];
		if (!envelope) continue;
		const message = projectRuntimeMessageEnvelope(envelope);
		if (message?.role === "assistant" && message.stopReason === "error") {
			failedAssistantIndex = index;
			break;
		}
	}
	if (failedAssistantIndex < 0) return envelopes;
	return envelopes.filter((_, index) => index !== failedAssistantIndex);
}
