// Modified by The Open Forge contributors.
import { lstat } from "node:fs/promises";
import {
	type AgentTeamDocument,
	type AgentTeamExtensionRegistry,
	createTeamCancelTaskTool,
	createTeamContinueTaskTool,
	createTeamDelegateTaskTool,
	createTeamGetTaskTool,
	createTeamListMembersTool,
	createTeamObservationPublisher,
	createTeamReadSharedHistoryTool,
	createTeamRetryTaskTool,
	createTeamSendMessageTool,
	createTeamWaitTasksTool,
	DEFAULT_AGENT_TEAM_EXTENSIONS,
	parseTeamSessionDocument,
	type SendTeamMessageInput,
	type TeamExternalConditionChange,
	type TeamMemberTurnAttemptMode,
	type TeamMessageControlPort,
	type TeamObservationPublisher,
	type TeamSessionDocument,
	type TeamSessionListItem,
	type TeamSessionReference,
	type TeamSessionSnapshot,
	type TeamSessionStateRecord,
	type TeamSharedHistoryPort,
	type TeamTaskControlPort,
	type UpdateTeamSessionModelSettingsInput,
} from "@vetta/agent-team";
import type { CodingAgentRuntimeToolRegistration } from "@vetta/coding-agent/runtime";
import { CODING_AGENT_SESSION_TITLE_GENERATE } from "@vetta/coding-agent/session-extensions";
import type { ConversationDocument, RuntimeHost, SessionExecutionMode } from "@vetta/runtime-core";
import type {
	DesktopTeamConversationDisplay,
	DesktopTeamSessionStreamEvent,
} from "../../preload/api-types/team-conversation-display.js";
import { getDesktopCodingAgentFunctionSource } from "../agent-runtime/function-extension-source.js";
import {
	type ConversationOwnershipCatalogPort,
	conversationOwnershipCatalog,
	conversationOwnershipPathKey,
} from "../conversations/conversation-ownership-catalog.js";
import {
	InteractiveSessionResidencyTracker,
	selectIdleSessionsToEvict,
} from "../conversations/idle-session-residency.js";
import { readDesktopConfig } from "../ipc/fs.js";
import { describeError } from "../logger/describe-error.js";
import { getAppLogger } from "../logger.js";
import { getSharedRuntime } from "../runtime.js";
import { assertSandboxAvailableForMode } from "../sandbox/capability.js";
import { agentTeamExtensionHost } from "./agent-team-extension-host.js";
import { agentTeamStore } from "./agent-team-store.js";
import { type TeamCollaborationState, TeamCollaborationStore } from "./team-collaboration-store.js";
import { createTeamCoordinationFunctionSource } from "./team-coordination-function-source.js";
import { agentTeamExternalConditionChanges } from "./team-external-condition-channel.js";
import {
	ensureTeamConversationBinding,
	migrateLegacyTeamSessionEvents,
	type TeamLegacySessionMigrationPort,
} from "./team-legacy-session-migration.js";
import { TeamMemberAttemptRunner } from "./team-member-attempt-runner.js";
import { createTeamMemberFunctionSource } from "./team-member-function-source.js";
import { type TeamMemberModelPreference, teamMemberModelPreferences } from "./team-member-model-preferences.js";
import { ensureLegacyAgentTeamOwnershipCatalog } from "./team-ownership-backfill.js";
import { TeamPublicationWorkflow } from "./team-publication-workflow.js";
import { TeamRuntimeManager } from "./team-runtime-manager.js";
import { TeamSessionDisplayService } from "./team-session-display-service.js";
import { TeamSessionEventHub } from "./team-session-event-hub.js";
import { readTeamConversationDocument, resolveTeamConversationSessionId } from "./team-session-file-reader.js";
import {
	isTeamSessionDataFileMissing,
	renameTeamSessionWithoutRuntime,
	teamSessionDataFileMissingError,
} from "./team-session-offline-rename.js";
import { type LegacyTeamSessionRepository, legacyTeamSessionRepository } from "./team-session-repository.js";
import { TeamSessionStateRepository } from "./team-session-state-repository.js";
import { TeamSessionUpdatePublisher } from "./team-session-update-publisher.js";
import { TeamSharedContextService } from "./team-shared-context-service.js";
import { TeamTurnCoordinator } from "./team-turn-coordinator.js";
import type { TeamSessionWorkspace } from "./team-workspace.js";

const log = getAppLogger("agent-team-sessions");

/** 空闲 team 会话的热窗口大小；交互会话为 3（IDLE_RESIDENT_SESSION_LIMIT）。 */
const IDLE_RESIDENT_TEAM_SESSION_LIMIT = 2;

interface TeamSessionCreationOptions {
	readonly sessionId?: string;
	readonly executionMode?: SessionExecutionMode;
}

export interface AgentTeamSessionServiceOptions {
	readonly runtime?: RuntimeHost;
	readonly extensions?: AgentTeamExtensionRegistry;
	readonly repository?: LegacyTeamSessionRepository;
	readonly readDocument?: () => Promise<AgentTeamDocument>;
	readonly readMemberModelPreference?: (
		teamId: string,
		memberId: string,
	) => Promise<TeamMemberModelPreference | undefined>;
	readonly ownershipCatalog?: ConversationOwnershipCatalogPort;
	readonly externalConditionChanges?: {
		subscribe(listener: (change: TeamExternalConditionChange) => void): () => void;
	};
	readonly sharedContextCompaction?: {
		readonly maxCharacters: number;
		readonly keepRecentCharacters: number;
	};
}

export interface TeamSessionSubscription {
	readonly unsubscribe: () => void;
	readonly snapshot?: Extract<DesktopTeamSessionStreamEvent, { type: "session-snapshot" }>;
}

export type TeamRunningChangedListener = (
	coordinationSessionPath: string,
	running: boolean,
	teamSessionId: string,
) => void;

export class AgentTeamSessionService {
	private readonly autoTitleScheduledSessions = new Set<string>();
	private readonly runningChangedListeners = new Set<TeamRunningChangedListener>();
	private runtime: RuntimeHost | undefined;
	private readonly deletingSessions = new Set<string>();
	/** Known coordination paths let the bootstrap reader start restoration without blocking IPC. */
	private readonly warmingSessions = new Map<string, Promise<unknown>>();
	/** Per-member readiness lets the first addressed member proceed without waiting for siblings. */
	private readonly warmingMemberRuntimes = new Map<string, Promise<void>>();
	/**
	 * 空闲 team 会话热窗口（对齐交互会话的 conversations/idle-session-residency 策略）：
	 * 超出上限的空闲会话被逐出内存（dispose 全部 runtime、保留文件），重开走协调
	 * 会话 JSONL 事实源。受保护会话（运行中 / 未决工作 / 有订阅 / 预热中）不占名额。
	 */
	private readonly teamResidency = new InteractiveSessionResidencyTracker();
	private idleResidencyReconcileScheduled = false;
	private readonly extensions: AgentTeamExtensionRegistry;
	private readonly repository: LegacyTeamSessionRepository;
	private readonly readDocument: () => Promise<AgentTeamDocument>;
	private readonly ownershipCatalog: ConversationOwnershipCatalogPort | undefined;
	private readonly collaborationStore: TeamCollaborationStore;
	private readonly sessionState: TeamSessionStateRepository;
	private readonly turnCoordinator: TeamTurnCoordinator;
	private readonly displayService: TeamSessionDisplayService;
	private readonly eventHub: TeamSessionEventHub;
	private readonly runtimeManager: TeamRuntimeManager;
	private readonly sharedContextService: TeamSharedContextService;
	private readonly publicationWorkflow: TeamPublicationWorkflow;
	private readonly memberAttemptRunner: TeamMemberAttemptRunner;
	private readonly updatePublisher: TeamSessionUpdatePublisher;

	constructor(options: AgentTeamSessionServiceOptions = {}) {
		this.runtime = options.runtime;
		this.extensions = options.extensions ?? DEFAULT_AGENT_TEAM_EXTENSIONS;
		this.repository = options.repository ?? legacyTeamSessionRepository;
		this.readDocument =
			options.readDocument ?? (() => Promise.reject(new Error("Agent Team configuration reader is unavailable")));
		this.ownershipCatalog = options.ownershipCatalog;
		const sharedContextCompaction = options.sharedContextCompaction ?? {
			maxCharacters: 48_000,
			keepRecentCharacters: 16_000,
		};
		this.collaborationStore = new TeamCollaborationStore(
			{
				readSessionDocument: (sessionId) => this.getRuntime().readSessionDocument(sessionId),
				appendSessionMetadataEntry: (sessionId, customType, data) =>
					this.getRuntime().appendSessionMetadataEntry(sessionId, customType, data),
			},
			async (session) =>
				(await this.readDocument()).teams.find((team) => team.id === session.teamId)?.maxAutomaticRetries,
		);
		this.sessionState = new TeamSessionStateRepository({
			runtime: () => this.getRuntime(),
			...(this.ownershipCatalog ? { ownershipCatalog: this.ownershipCatalog } : {}),
		});
		this.displayService = new TeamSessionDisplayService(() => this.getRuntime(), this.collaborationStore);
		this.eventHub = new TeamSessionEventHub({
			runtime: () => this.getRuntime(),
			getSession: (sessionId) => this.sessionState.get(sessionId),
			observe: (session) => this.observations(session),
			onRunningChanged: (sessionId, running) => this.publishRunningChanged(sessionId, running),
		});
		// session-updated 携带全量快照：短窗合并爆发式状态迁移、无订阅者跳过构建。
		this.updatePublisher = new TeamSessionUpdatePublisher({
			getSession: (sessionId) => this.sessionState.get(sessionId),
			hasSubscribers: (sessionId) => this.eventHub.hasSubscribers(sessionId),
			publish: (session) => this.publishSessionUpdated(session),
		});
		this.turnCoordinator = new TeamTurnCoordinator({
			runtime: () => this.getRuntime(),
			extensions: this.extensions,
			collaborationStore: this.collaborationStore,
			sessionState: this.sessionState,
			eventHub: this.eventHub,
			readSession: (sessionId) => this.read(sessionId),
			readDocument: () => this.readDocument(),
			readMemberModelPreference: options.readMemberModelPreference,
			observations: (session) => this.observations(session),
			publishSessionUpdated: (session) => this.requestSessionUpdate(session),
		});
		this.runtimeManager = new TeamRuntimeManager({
			runtime: () => this.getRuntime(),
			createTeamToolRegistrations: (teamSessionId) => this.createTeamToolRegistrations(teamSessionId),
			sessionState: this.sessionState,
			collaborationStore: this.collaborationStore,
			// 成员会话无应用内 WebView 后端（ISSUE-0026）：收窄函数源隐藏 browser_tab。
			memberSessionExtensionFunctions: () => {
				const base = getDesktopCodingAgentFunctionSource();
				return base ? createTeamMemberFunctionSource(base) : undefined;
			},
			// 协调会话的 browser_tab 操作 UI 绑定的团队工作空间，而不是按 cwd 猜。
			coordinationSessionExtensionFunctions: (teamSessionId) => {
				const base = getDesktopCodingAgentFunctionSource();
				if (!base) return undefined;
				return createTeamCoordinationFunctionSource(base, () => this.sessionState.get(teamSessionId)?.workspaceId);
			},
		});
		this.sharedContextService = new TeamSharedContextService({
			runtime: () => this.getRuntime(),
			collaborationStore: this.collaborationStore,
			sessionState: this.sessionState,
			extensions: this.extensions,
			readSession: (teamSessionId) => this.read(teamSessionId),
			observations: (session) => this.observations(session),
			compaction: sharedContextCompaction,
		});
		this.publicationWorkflow = new TeamPublicationWorkflow({
			runtime: () => this.getRuntime(),
			collaborationStore: this.collaborationStore,
			sessionState: this.sessionState,
			observations: (session) => this.observations(session),
		});
		this.memberAttemptRunner = new TeamMemberAttemptRunner({
			extensions: this.extensions,
			collaborationStore: this.collaborationStore,
			sharedContextService: this.sharedContextService,
			publicationWorkflow: this.publicationWorkflow,
			eventHub: this.eventHub,
			runtime: () => this.getRuntime(),
			readDocument: () => this.readDocument(),
			runtimeManager: this.runtimeManager,
			sessionState: this.sessionState,
			settleAttempt: (session, workItem, attempt, terminal, resultMessageId) =>
				this.turnCoordinator.settleMemberAttempt(session, workItem, attempt, terminal, resultMessageId),
			observations: (session) => this.observations(session),
			publishSessionUpdated: (session) => this.requestSessionUpdate(session),
		});
		this.turnCoordinator.setAttemptRunner(this.memberAttemptRunner);
		options.externalConditionChanges?.subscribe((change) => {
			void this.notifyExternalConditionChanged(change).catch((error: unknown) => {
				log.warn("Agent Team external-condition recovery failed", {
					category: change.category,
					provider: change.provider,
					errorName: error instanceof Error ? error.name : "UnknownError",
				});
			});
		});
	}

	taskControls(sessionId: string): TeamTaskControlPort {
		return this.turnCoordinator.taskControls(sessionId);
	}

	sharedHistoryControls(sessionId: string): TeamSharedHistoryPort {
		return {
			readSharedHistory: (input) => this.sharedContextService.readSharedHistory(sessionId, input),
		};
	}

	messageControls(sessionId: string): TeamMessageControlPort {
		return this.turnCoordinator.messageControls(sessionId);
	}

	private getRuntime(): RuntimeHost {
		this.runtime ??= getSharedRuntime();
		return this.runtime;
	}

	private observations(session: TeamSessionDocument): TeamObservationPublisher | undefined {
		const coordinationConversationId = session.coordinationRuntime?.sessionId;
		if (!coordinationConversationId) return undefined;
		const runtime = this.getRuntime();
		if (typeof runtime.createObservationScope !== "function") return undefined;
		return createTeamObservationPublisher(
			runtime.createObservationScope({ sessionId: coordinationConversationId }),
			coordinationConversationId,
		);
	}

	private legacyMigrationPort(): TeamLegacySessionMigrationPort {
		return {
			readDocument: (sessionId) => this.getRuntime().readSessionDocument(sessionId),
			appendMessage: (sessionId, message) => this.getRuntime().appendConversationMessage(sessionId, message),
			appendMetadata: (sessionId, customType, data) =>
				this.getRuntime().appendSessionMetadataEntry(sessionId, customType, data),
		};
	}

	snapshot(session: TeamSessionDocument, coordinationDocument?: ConversationDocument): TeamSessionSnapshot {
		return this.displayService.snapshot(session, coordinationDocument);
	}

	displayProjection(session: TeamSessionDocument): Promise<DesktopTeamConversationDisplay> {
		return this.displayService.displayProjection(session);
	}

	getRunningCoordinationSessionPaths(): string[] {
		return this.eventHub.runningSessionIds().flatMap((sessionId) => {
			const path = this.coordinationSessionPath(sessionId);
			return path ? [path] : [];
		});
	}

	/**
	 * BUG-0126：session-interrupt 巡检装配证据用——该会话是否为「主控等子代理」
	 * 的团队协调会话。协调 runtime 的 sessionId 即团队会话 id（创建即同 id、恢复
	 * 校验 identity），成员 runtime 的 session 不在缓存键上，天然返回 false。
	 * 只认内存态在途工作（成员 attempt / 自动重试 / 调度等待），不读 I/O。
	 */
	isAwaitingSubAgents(sessionId: string): boolean {
		const session = this.sessionState.get(sessionId);
		if (!session?.coordinationRuntime || session.coordinationRuntime.sessionId !== sessionId) return false;
		return this.turnCoordinator.hasPending(sessionId);
	}

	onRunningChanged(listener: TeamRunningChangedListener): () => void {
		this.runningChangedListeners.add(listener);
		return () => this.runningChangedListeners.delete(listener);
	}

	private coordinationSessionPath(sessionId: string): string | undefined {
		return (
			this.sessionState.get(sessionId)?.coordinationRuntime?.sessionPath ??
			this.sessionState.coordinationPath(sessionId)
		);
	}

	private publishRunningChanged(sessionId: string, running: boolean): void {
		this.teamResidency.touch(sessionId);
		const path = this.coordinationSessionPath(sessionId);
		if (!path) return;
		for (const listener of this.runningChangedListeners) listener(path, running, sessionId);
		if (!running) this.scheduleIdleTeamSessionReconcile();
	}

	/** 三族预热键形状统一判定：裸 id、`runtime:${id}`、成员级 `runtime:${id}:${memberId}`。 */
	private isWarmingTeamSession(sessionId: string): boolean {
		if (this.warmingSessions.has(sessionId) || this.warmingSessions.has(`runtime:${sessionId}`)) return true;
		for (const key of this.warmingMemberRuntimes.keys()) {
			if (key.startsWith(`runtime:${sessionId}:`)) return true;
		}
		return false;
	}

	/** 是否可参与空闲逐出：全部守卫（含持久化未决工作）命中即受保护。 */
	private isEvictableIdleTeamSession(sessionId: string): boolean {
		if (this.turnCoordinator.hasPending(sessionId)) return false;
		if (this.eventHub.hasSubscribers(sessionId)) return false;
		if (this.isWarmingTeamSession(sessionId)) return false;
		const session = this.sessionState.get(sessionId);
		if (!session) return false;
		try {
			return !this.turnCoordinator.hasDurableUnsettledWork(session);
		} catch {
			// 读不到协调文档时按受保护处理（安全侧：宁可多驻留，不可误逐出）。
			return false;
		}
	}

	/**
	 * 逐出一个空闲 team 会话：dispose 协调 + 全部成员 runtime session（只卸载内存
	 * 句柄、不删文件），脱离事件订阅并移除内存缓存条目（保留 coordination path，
	 * 无参 read(id) 仍可恢复）。守卫在逐出前完整重查；任何失败都安全侧保留。
	 */
	private async releaseIdleTeamSession(sessionId: string): Promise<void> {
		const session = this.sessionState.get(sessionId);
		if (!session) {
			this.teamResidency.forget(sessionId);
			return;
		}
		if (this.eventHub.runningSessionIds().includes(sessionId) || !this.isEvictableIdleTeamSession(sessionId)) {
			return;
		}
		await this.sessionState.coordinateLoaded(sessionId, async (current) => {
			if (current.coordinationRuntime) {
				// 逐出前记住协调会话路径，保证之后无参 read(id) 仍能重开。
				this.sessionState.rememberCoordinationPath(sessionId, current.coordinationRuntime.sessionPath);
			}
			const runtimeIds = [
				...(current.coordinationRuntime ? [current.coordinationRuntime.sessionId] : []),
				...Object.values(current.memberRuntime).map((runtimeState) => runtimeState.sessionId),
			];
			const disposals = await Promise.allSettled(
				runtimeIds.map((runtimeId) => this.getRuntime().disposeSession(runtimeId)),
			);
			for (const result of disposals) {
				if (result.status !== "rejected") continue;
				log.warn("Agent Team idle session dispose failed", {
					teamSessionId: sessionId,
					error: describeError(result.reason),
				});
			}
			for (const runtimeId of runtimeIds) this.eventHub.detach(runtimeId);
			// 挂起中的 session-updated 不再发布（会话即将离开内存）。
			this.updatePublisher.drop(sessionId);
			// 个别 dispose 失败也移除缓存条目：保留条目会让缓存路径继续引用已释放的
			// runtime；残留句柄无害，下次 read 走完整恢复重建。
			this.sessionState.removeCached(sessionId);
			this.teamResidency.forget(sessionId);
			log.info("Agent Team idle session released", { teamSessionId: sessionId });
		});
	}

	/** 合并同一 tick 内的多次触发（运行结束、订阅离开、读取），推迟到事件循环空隙执行。 */
	scheduleIdleTeamSessionReconcile(): void {
		if (this.idleResidencyReconcileScheduled) return;
		this.idleResidencyReconcileScheduled = true;
		const timer = setTimeout(() => {
			this.idleResidencyReconcileScheduled = false;
			void this.reconcileIdleTeamSessions().catch((error: unknown) => {
				log.warn("Agent Team idle residency reconcile failed", { error: describeError(error) });
			});
		}, 0);
		timer.unref?.();
	}

	async reconcileIdleTeamSessions(): Promise<readonly string[]> {
		const running = new Set(this.eventHub.runningSessionIds());
		const candidates = this.teamResidency
			.snapshot(running)
			.filter((entry) => this.isEvictableIdleTeamSession(entry.sessionId));
		const evicted: string[] = [];
		for (const sessionId of selectIdleSessionsToEvict(candidates, IDLE_RESIDENT_TEAM_SESSION_LIMIT)) {
			try {
				await this.releaseIdleTeamSession(sessionId);
				evicted.push(sessionId);
			} catch (error) {
				log.warn("Agent Team idle session release failed", {
					teamSessionId: sessionId,
					error: describeError(error),
				});
			}
		}
		return evicted;
	}

	async readSnapshot(id: string, coordinationSessionPath?: string): Promise<TeamSessionSnapshot> {
		if (this.deletingSessions.has(id)) throw new Error("Team session is being deleted");
		const cached = this.sessionState.get(id);
		if (cached) {
			this.teamResidency.touch(id);
			return this.snapshot(cached);
		}
		const path = coordinationSessionPath ?? this.sessionState.coordinationPath(id);
		if (!path) return this.snapshot(await this.read(id));
		this.sessionState.rememberCoordinationPath(id, path);
		const conversationSessionId = resolveTeamConversationSessionId(path);
		const document = await readTeamConversationDocument(conversationSessionId, path);
		const session = readTeamSessionStateFromDocument(id, document);
		const snapshot = this.snapshot(session, document);
		this.startSessionWarming(id, path);
		return snapshot;
	}

	private startSessionWarming(id: string, coordinationSessionPath: string): void {
		if (this.deletingSessions.has(id) || this.sessionState.get(id) !== undefined || this.warmingSessions.has(id))
			return;
		const warming = this.read(id, coordinationSessionPath).catch((error: unknown) => {
			log.error("failed to warm team session after bootstrap", { teamSessionId: id, error: describeError(error) });
			throw error;
		});
		this.warmingSessions.set(id, warming);
		void warming.then(
			() => this.warmingSessions.delete(id),
			() => this.warmingSessions.delete(id),
		);
	}

	subscribe(sessionId: string, handler: (event: DesktopTeamSessionStreamEvent) => void): TeamSessionSubscription {
		this.teamResidency.touch(sessionId);
		const unsubscribeEvents = this.eventHub.addSubscriber(sessionId, handler);
		const session = this.sessionState.get(sessionId);
		if (!session) {
			const path = this.sessionState.coordinationPath(sessionId);
			if (path) {
				this.startSessionWarming(sessionId, path);
				const warming = this.warmingSessions.get(sessionId);
				if (warming) {
					void warming.then(
						() => {
							const current = this.sessionState.get(sessionId);
							if (!current || !this.eventHub.hasSubscribers(sessionId)) return;
							this.eventHub.attach(current);
							this.publishSessionSnapshot(current);
						},
						() => undefined,
					);
				}
			}
		}
		const snapshot = session ? this.sessionSnapshotEvent(session) : undefined;
		if (session) this.eventHub.attach(session);
		return {
			...(snapshot ? { snapshot } : {}),
			unsubscribe: () => {
				unsubscribeEvents();
				// 最后一个订阅者离开后（event hub 会 detachIdle），考虑逐出空闲会话。
				this.scheduleIdleTeamSessionReconcile();
			},
		};
	}

	private sessionSnapshotEvent(
		session: TeamSessionDocument,
	): Extract<DesktopTeamSessionStreamEvent, { type: "session-snapshot" }> {
		return {
			type: "session-snapshot",
			teamSessionId: session.id,
			snapshot: this.snapshot(session),
			activeMessageEvents: this.eventHub.activeMessageEvents(session.id),
			activeStreamEvents: this.eventHub.activeStreamEvents(session.id),
		};
	}

	private publishSessionSnapshot(session: TeamSessionDocument): void {
		this.eventHub.publish(this.sessionSnapshotEvent(session));
	}

	private publishSessionUpdated(session: TeamSessionDocument): void {
		// Attempts and deliveries publish the document they started from. A newer one
		// (e.g. a model switch made while the turn ran) must win, or the renderer adopts
		// the old modelSettings and sends its next request to the replaced model.
		const loaded = this.sessionState.get(session.id);
		const latest = loaded && loaded.revision >= session.revision ? loaded : session;
		this.eventHub.publish({
			type: "session-updated",
			teamSessionId: latest.id,
			snapshot: this.snapshot(latest),
		});
	}

	/**
	 * 请求一次 `session-updated` 发布。事件携带全量快照且渲染端按 revision 拒收
	 * 旧帧，状态迁移爆发只发末帧即可；无订阅者时连快照构建一并跳过。
	 */
	private requestSessionUpdate(session: TeamSessionDocument): void {
		this.updatePublisher.request(session);
	}

	async create(
		team: AgentTeamDocument["teams"][number],
		document: AgentTeamDocument,
		workspace: TeamSessionWorkspace,
		options: TeamSessionCreationOptions = {},
	): Promise<TeamSessionDocument> {
		const { cwd } = workspace;
		const id = options.sessionId ?? crypto.randomUUID();
		const now = Date.now();
		const executionMode = options.executionMode ?? (await readDesktopConfig()).defaultExecutionMode ?? "full-access";
		const memberRuntime: Record<string, TeamSessionDocument["memberRuntime"][string]> = {};
		let coordinationRuntime: TeamSessionDocument["coordinationRuntime"];

		try {
			await assertSandboxAvailableForMode(executionMode, async () => executionMode);
			coordinationRuntime = await this.runtimeManager.createCoordinationRuntime(cwd, undefined, id, executionMode);
			for (const member of team.members) {
				memberRuntime[member.id] = await this.runtimeManager.createMemberRuntime(
					id,
					member,
					team,
					document,
					cwd,
					executionMode,
				);
			}
		} catch (error) {
			await Promise.allSettled(
				[
					...Object.values(memberRuntime).map((runtimeState) => runtimeState.sessionId),
					...(coordinationRuntime ? [coordinationRuntime.sessionId] : []),
				].map((sessionId) => this.getRuntime().disposeSession(sessionId)),
			);
			log.error("team session creation rolled back", {
				teamId: team.id,
				teamSessionId: id,
				createdMemberCount: Object.keys(memberRuntime).length,
				error: describeError(error),
			});
			throw error;
		}

		const session: TeamSessionDocument = {
			schemaVersion: 1,
			revision: 0,
			id,
			teamId: team.id,
			workspaceId: workspace.id,
			workspaceKind: workspace.kind,
			executionMode,
			teamRevision: team.revision,
			name: team.name,
			cwd,
			orchestrationPolicyId: team.orchestrationPolicyId,
			contextPolicyId: team.contextPolicyId,
			leaderMemberId: team.leaderMemberId,
			activeMemberIds: team.members.map((member) => member.id),
			memberHandles: Object.fromEntries(team.members.map((member) => [member.id, member.handle])),
			createdAt: now,
			updatedAt: now,
			coordinationRuntime,
			runtimeStatus: "ready",
			events: [],
			memberRuntime,
		};

		try {
			await ensureTeamConversationBinding(session, this.legacyMigrationPort());
			await this.persist(session);
		} catch (error) {
			await Promise.allSettled(
				[
					...Object.values(memberRuntime).map((runtimeState) => runtimeState.sessionId),
					coordinationRuntime.sessionId,
				].map((sessionId) => this.getRuntime().disposeSession(sessionId)),
			);
			throw error;
		}
		this.sessionState.set(session);
		log.info("team session created", {
			teamId: team.id,
			teamSessionId: id,
			memberCount: team.members.length,
		});
		this.observations(session)?.publishLifecycle({
			teamId: session.teamId,
			coordinationConversationId: coordinationRuntime.sessionId,
			phase: "create",
			teamRevision: team.revision,
			memberCount: team.members.length,
		});
		return session;
	}

	/**
	 * Creates the durable coordination record without blocking the first paint on
	 * member runtimes. Member runtimes are warmed eagerly by `warmup` afterwards.
	 */
	async createRecord(
		team: AgentTeamDocument["teams"][number],
		document: AgentTeamDocument,
		workspace: TeamSessionWorkspace,
		options: TeamSessionCreationOptions = {},
	): Promise<TeamSessionDocument> {
		const { cwd } = workspace;
		const id = options.sessionId ?? crypto.randomUUID();
		const now = Date.now();
		const executionMode = options.executionMode ?? (await readDesktopConfig()).defaultExecutionMode ?? "full-access";
		await assertSandboxAvailableForMode(executionMode, async () => executionMode);
		const coordinationRuntime = await this.runtimeManager.createCoordinationRuntime(
			cwd,
			undefined,
			id,
			executionMode,
		);
		const session: TeamSessionDocument = {
			schemaVersion: 1,
			revision: 0,
			id,
			teamId: team.id,
			workspaceId: workspace.id,
			workspaceKind: workspace.kind,
			executionMode,
			teamRevision: team.revision,
			name: team.name,
			cwd,
			orchestrationPolicyId: team.orchestrationPolicyId,
			contextPolicyId: team.contextPolicyId,
			leaderMemberId: team.leaderMemberId,
			activeMemberIds: team.members.map((member) => member.id),
			memberHandles: Object.fromEntries(team.members.map((member) => [member.id, member.handle])),
			createdAt: now,
			updatedAt: now,
			coordinationRuntime,
			runtimeStatus: "preparing",
			events: [],
			memberRuntime: {},
		};
		try {
			await ensureTeamConversationBinding(session, this.legacyMigrationPort());
			await this.persist(session);
			this.sessionState.set(session);
			void this.warmup(id, team, document).catch((error: unknown) => {
				log.warn("team runtime warmup failed", { teamId: team.id, teamSessionId: id, error: describeError(error) });
			});
			log.info("team session record created", { teamId: team.id, teamSessionId: id });
			return session;
		} catch (error) {
			await this.getRuntime()
				.disposeSession(coordinationRuntime.sessionId)
				.catch(() => undefined);
			throw error;
		}
	}

	/** Eager background preparation: leader first, remaining members in parallel. */
	async warmup(
		sessionId: string,
		team: AgentTeamDocument["teams"][number],
		document: AgentTeamDocument,
	): Promise<void> {
		if (this.deletingSessions.has(sessionId)) return;
		const existing = this.warmingSessions.get(`runtime:${sessionId}`);
		if (existing) {
			await existing;
			return;
		}
		const warming = this.warmupInternal(sessionId, team, document);
		this.warmingSessions.set(`runtime:${sessionId}`, warming);
		try {
			await warming;
		} catch (error) {
			await this.sessionState.coordinateLoaded(sessionId, async (session) => {
				const next: TeamSessionDocument = {
					...session,
					revision: session.revision + 1,
					updatedAt: Date.now(),
					runtimeStatus: "failed",
				};
				await this.persist(next);
				this.requestSessionUpdate(next);
			});
			throw error;
		} finally {
			if (this.warmingSessions.get(`runtime:${sessionId}`) === warming)
				this.warmingSessions.delete(`runtime:${sessionId}`);
		}
	}

	private async warmupInternal(
		sessionId: string,
		team: AgentTeamDocument["teams"][number],
		document: AgentTeamDocument,
	): Promise<void> {
		const leader = team.members.find((member) => member.id === team.leaderMemberId);
		if (!leader) throw new Error(`Team leader not found: ${team.leaderMemberId}`);
		const leaderWarming = this.warmMemberRuntime(sessionId, leader, team, document);
		// Give the leader preparation lane the first scheduling opportunity, then
		// warm the rest eagerly instead of waiting for the leader to become ready.
		await Promise.resolve();
		const others = team.members.filter((member) => member.id !== leader.id);
		const results = await Promise.allSettled([
			leaderWarming,
			...others.map((member) => this.warmMemberRuntime(sessionId, member, team, document)),
		]);
		const failed = results.some((result) => result.status === "rejected");
		await this.sessionState.coordinateLoaded(sessionId, async (session) => {
			const next: TeamSessionDocument = {
				...session,
				revision: session.revision + 1,
				updatedAt: Date.now(),
				runtimeStatus: failed ? "failed" : "ready",
			};
			await this.persist(next);
			this.requestSessionUpdate(next);
		});
	}

	private warmMemberRuntime(
		sessionId: string,
		member: AgentTeamDocument["teams"][number]["members"][number],
		team: AgentTeamDocument["teams"][number],
		document: AgentTeamDocument,
	): Promise<void> {
		if (this.deletingSessions.has(sessionId)) return Promise.reject(new Error("Team session is being deleted"));
		const key = `runtime:${sessionId}:${member.id}`;
		const existing = this.warmingMemberRuntimes.get(key);
		if (existing) return existing;
		const warming = this.ensureMemberRuntime(sessionId, member, team, document);
		this.warmingMemberRuntimes.set(key, warming);
		void warming.then(
			() => {
				if (this.warmingMemberRuntimes.get(key) === warming) this.warmingMemberRuntimes.delete(key);
			},
			() => {
				if (this.warmingMemberRuntimes.get(key) === warming) this.warmingMemberRuntimes.delete(key);
			},
		);
		return warming;
	}

	private async ensureMemberRuntime(
		sessionId: string,
		member: AgentTeamDocument["teams"][number]["members"][number],
		team: AgentTeamDocument["teams"][number],
		document: AgentTeamDocument,
	): Promise<void> {
		const current = this.sessionState.get(sessionId);
		if (!current) throw new Error(`Team session is not loaded: ${sessionId}`);
		if (current.memberRuntime[member.id]) return;
		// Runtime construction may load providers, plugins and histories. Keep it
		// outside the session transaction so coordination messages remain writable.
		const runtimeState = await this.runtimeManager.createMemberRuntime(
			sessionId,
			member,
			team,
			document,
			current.cwd,
			current.executionMode ?? "full-access",
		);
		let adopted = false;
		try {
			await this.sessionState.coordinateLoaded(sessionId, async (session) => {
				if (session.memberRuntime[member.id]) return;
				const activeMemberIds = session.activeMemberIds ?? Object.keys(session.memberRuntime);
				if (!activeMemberIds.includes(member.id)) return;
				if (session.executionMode && session.executionMode !== current.executionMode) {
					await this.getRuntime().setExecutionMode(runtimeState.sessionId, session.executionMode);
				}
				const next: TeamSessionDocument = {
					...session,
					revision: session.revision + 1,
					updatedAt: Date.now(),
					memberRuntime: { ...session.memberRuntime, [member.id]: runtimeState },
				};
				await ensureTeamConversationBinding(next, this.legacyMigrationPort());
				await this.persist(next);
				adopted = true;
				this.requestSessionUpdate(next);
			});
		} finally {
			if (!adopted) await this.getRuntime().disposeSession(runtimeState.sessionId);
		}
	}

	async listHistoryTeamIds(): Promise<readonly string[]> {
		if (!this.ownershipCatalog) return [];
		await ensureLegacyAgentTeamOwnershipCatalog(this.repository, this.ownershipCatalog);
		return [...new Set((await this.ownershipCatalog.list()).map((record) => record.owner.teamId))];
	}

	async listSessions(teamId: string): Promise<readonly TeamSessionListItem[]> {
		if (!this.ownershipCatalog) return [];
		await ensureLegacyAgentTeamOwnershipCatalog(this.repository, this.ownershipCatalog);
		const records = (await this.ownershipCatalog.listByTeam(teamId)).filter(
			(record) => record.owner.role === "coordination",
		);
		// BUG-0195：按 ENOENT 实测标记数据文件缺失的条目；其余 stat 失败（EACCES/EBUSY 等）
		// 一律视为可用，瞬时不可 stat 不能把侧栏条目误标成不可用。
		return (
			await Promise.all(
				records.map(async (record) => ({
					id: record.owner.teamSessionId,
					coordinationSessionPath: record.sessionPath,
					title: record.title,
					createdAt: record.createdAt,
					updatedAt: record.updatedAt,
					...(record.workspaceKind ? { workspaceKind: record.workspaceKind } : {}),
					...(record.workspaceId ? { workspaceId: record.workspaceId } : {}),
					...(record.cwd ? { cwd: record.cwd } : {}),
					...((await isTeamSessionDataFileMissing(record.sessionPath)) ? { dataFileMissing: true } : {}),
				})),
			)
		).sort((left, right) => right.updatedAt - left.updatedAt);
	}

	async updateModelSettings(id: string, settings: UpdateTeamSessionModelSettingsInput): Promise<TeamSessionDocument> {
		return this.coordinate(id, async (session) => {
			const next: TeamSessionDocument = {
				...session,
				modelSettings: { ...settings },
				revision: session.revision + 1,
				updatedAt: Date.now(),
			};
			await this.persist(next);
			this.requestSessionUpdate(next);
			return next;
		});
	}

	async setExecutionMode(id: string, mode: SessionExecutionMode): Promise<TeamSessionDocument> {
		await assertSandboxAvailableForMode(mode, async () => mode);
		return this.coordinate(id, async (session) => {
			if (session.executionMode === mode) return session;
			const runtimeIds = [
				...(session.coordinationRuntime ? [session.coordinationRuntime.sessionId] : []),
				...Object.values(session.memberRuntime).map((runtime) => runtime.sessionId),
			];
			await Promise.all(runtimeIds.map((runtimeId) => this.getRuntime().setExecutionMode(runtimeId, mode)));
			const next: TeamSessionDocument = {
				...session,
				executionMode: mode,
				revision: session.revision + 1,
				updatedAt: Date.now(),
			};
			await this.persist(next);
			this.requestSessionUpdate(next);
			return next;
		});
	}

	async read(id: string, coordinationSessionPath?: string): Promise<TeamSessionDocument> {
		if (this.deletingSessions.has(id)) throw new Error("Team session is being deleted");
		if (coordinationSessionPath) this.sessionState.rememberCoordinationPath(id, coordinationSessionPath);
		return this.sessionState.coordinate(
			id,
			() => this.readInternal(id, coordinationSessionPath ?? this.sessionState.coordinationPath(id)),
			async (session) => {
				await this.registerSessionOwnership(session);
				return session;
			},
		);
	}

	private async readInternal(id: string, coordinationSessionPath?: string): Promise<TeamSessionDocument> {
		if (this.deletingSessions.has(id)) throw new Error("Team session is being deleted");
		const cached = this.sessionState.get(id);
		if (cached) {
			this.teamResidency.touch(id);
			// BUG-0116：缓存命中不代表 coordination runtime 还在内存（空闲逐出或收尾
			// 竞态后可能已卸载），而后续绑定校验第一步就按 id 读协调文档。先确认已加载，
			// 缺了按持久路径原 id 重开；重开失败归一为带恢复指引的可读错误，不让用户
			// 陷入「每次 send 必败、只能重启应用」。
			const session = await this.ensureCoordinationRuntimeLoaded(cached);
			const reconciled = await this.reconcileTeamRoster(session, await this.readDocument());
			return this.migrateLoadedSession(reconciled);
		}

		try {
			const persisted = coordinationSessionPath
				? await this.readConversationSessionState(id, coordinationSessionPath)
				: await this.repository.read(id);
			const document = await this.readDocument();
			const team = document.teams.find((candidate) => candidate.id === persisted.teamId);
			if (!team) throw new Error(`Agent team not found: ${persisted.teamId}`);
			const desiredMemberIds = new Set(team.members.map((member) => member.id));
			const prepared: TeamSessionDocument = {
				...persisted,
				workspaceId: persisted.workspaceId ?? `agent-team:${persisted.teamId}`,
				workspaceKind:
					persisted.workspaceKind ??
					(persisted.workspaceId && persisted.workspaceId !== `agent-team:${persisted.teamId}`
						? "project"
						: "team-default"),
				memberRuntime: Object.fromEntries(
					Object.entries(persisted.memberRuntime).filter(([memberId]) => desiredMemberIds.has(memberId)),
				),
			};
			const restored = await this.runtimeManager.restoreMembers(prepared, document);
			const coordinated = await this.migrateLoadedSession(
				await this.runtimeManager.ensureCoordinationRuntime(restored),
			);
			if (coordinated.coordinationRuntime && coordinated.executionMode) {
				await this.getRuntime().setExecutionMode(
					coordinated.coordinationRuntime.sessionId,
					coordinated.executionMode,
				);
			}
			this.sessionState.set(coordinated);
			const reconciled = await this.migrateLoadedSession(await this.reconcileTeamRoster(coordinated, document));
			this.sessionState.set(reconciled);
			this.teamResidency.touch(id);
			await this.recoverRestoredSession(reconciled);
			return this.sessionState.get(id) ?? reconciled;
		} catch (error) {
			log.error("failed to load team session", { teamSessionId: id, error: describeError(error) });
			throw new Error(`Team session could not be loaded: ${id}`, { cause: error });
		}
	}

	private async readConversationSessionState(id: string, sessionPath: string): Promise<TeamSessionDocument> {
		const coordination = await this.runtimeManager.createCoordinationRuntime(
			process.cwd(),
			sessionPath,
			id,
			"full-access",
		);
		const document = this.getRuntime().readSessionDocument(coordination.sessionId);
		for (let index = document.entries.length - 1; index >= 0; index -= 1) {
			const entry = document.entries[index];
			if (entry?.type !== "custom" || entry.customType !== "agent-team.session-state.v1") continue;
			if (!isTeamSessionStateRecord(entry.data)) continue;
			const session = parseTeamSessionDocument(entry.data.session);
			if (session.id !== id) throw new Error("Team coordination Conversation belongs to another session");
			if (
				session.coordinationRuntime?.sessionId !== coordination.sessionId ||
				session.coordinationRuntime.sessionPath !== coordination.sessionPath
			) {
				throw new Error("Team coordination Conversation binding changed");
			}
			return session;
		}
		throw new Error(`Team session state is missing from coordination Conversation: ${id}`);
	}

	private async migrateLoadedSession(session: TeamSessionDocument): Promise<TeamSessionDocument> {
		const migrated = await migrateLegacyTeamSessionEvents(session, this.legacyMigrationPort());
		if (!migrated.migrated) return migrated.session;
		await this.persist(migrated.session);
		return migrated.session;
	}

	private async recoverRestoredSession(session: TeamSessionDocument): Promise<void> {
		await this.publicationWorkflow.recover(session);
		const current = this.sessionState.get(session.id) ?? session;
		await this.turnCoordinator.recoverSession(current);
	}
	private async reconcileTeamRoster(
		session: TeamSessionDocument,
		document: AgentTeamDocument,
	): Promise<TeamSessionDocument> {
		const team = document.teams.find((candidate) => candidate.id === session.teamId);
		if (!team) throw new Error(`Agent team not found: ${session.teamId}`);
		const desiredIds = team.members.map((member) => member.id);
		const currentIds = session.activeMemberIds ?? Object.keys(session.memberRuntime);
		const handlesChanged = team.members.some((member) => session.memberHandles[member.id] !== member.handle);
		if (
			session.teamRevision === team.revision &&
			session.leaderMemberId === team.leaderMemberId &&
			sameMemberIds(currentIds, desiredIds) &&
			!handlesChanged
		) {
			return session;
		}
		if (this.turnCoordinator.hasPending(session.id)) {
			throw new Error("Team members cannot be refreshed while a request is running");
		}

		const desiredIdSet = new Set(desiredIds);
		const nextRuntime = Object.fromEntries(
			Object.entries(session.memberRuntime).filter(([memberId]) => desiredIdSet.has(memberId)),
		);
		const createdRuntimeIds: string[] = [];
		try {
			for (const member of team.members) {
				if (nextRuntime[member.id]) continue;
				const runtimeState = await this.runtimeManager.createMemberRuntime(
					session.id,
					member,
					team,
					document,
					session.cwd,
					session.executionMode ?? "full-access",
				);
				nextRuntime[member.id] = runtimeState;
				createdRuntimeIds.push(runtimeState.sessionId);
			}
			const next: TeamSessionDocument = {
				...session,
				revision: session.revision + 1,
				teamRevision: team.revision,
				name: team.name,
				orchestrationPolicyId: team.orchestrationPolicyId,
				contextPolicyId: team.contextPolicyId,
				leaderMemberId: team.leaderMemberId,
				activeMemberIds: desiredIds,
				memberHandles: {
					...session.memberHandles,
					...Object.fromEntries(team.members.map((member) => [member.id, member.handle])),
				},
				memberRuntime: nextRuntime,
				updatedAt: Date.now(),
			};
			await this.persist(next);
			for (const [memberId, runtimeState] of Object.entries(session.memberRuntime)) {
				if (desiredIdSet.has(memberId)) continue;
				this.eventHub.detach(runtimeState.sessionId);
				void this.getRuntime()
					.disposeSession(runtimeState.sessionId)
					.catch((error: unknown) => {
						log.warn("failed to dispose removed team member runtime", {
							teamSessionId: session.id,
							memberId,
							error: describeError(error),
						});
					});
			}
			this.eventHub.attach(next);
			this.requestSessionUpdate(next);
			return next;
		} catch (error) {
			await Promise.allSettled(createdRuntimeIds.map((runtimeId) => this.getRuntime().disposeSession(runtimeId)));
			throw error;
		}
	}

	async send(sessionId: string, input: SendTeamMessageInput): Promise<TeamSessionDocument> {
		// A newly created Team exposes its coordination Conversation before member
		// Runtimes finish warming. Admission must wait for that preparation instead
		// of enqueueing against an incomplete roster and then losing the request.
		// read 在缓存命中时会先自愈已卸载的 coordination runtime（BUG-0116）。
		const session = await this.read(sessionId);
		await this.waitForMemberRuntimeWarmup(this.sessionState.get(sessionId) ?? session, input.targetMemberIds ?? []);
		this.scheduleAutoTitle(this.sessionState.get(sessionId) ?? session, input);
		return this.turnCoordinator.send(sessionId, input);
	}

	/**
	 * 协调 runtime 已卸载时按持久路径原 id 重开（幂等：已加载直接返回）。
	 * 重开失败抛带重启指引的可读错误并保留原始 cause，供 send/展示层统一呈现。
	 */
	private async ensureCoordinationRuntimeLoaded(session: TeamSessionDocument): Promise<TeamSessionDocument> {
		const current = session.coordinationRuntime;
		if (!current) return session;
		if (this.getRuntime().getSessionPath(current.sessionId)) return session;
		log.warn("team session coordination runtime is unloaded; reloading", { teamSessionId: session.id });
		try {
			const healed = await this.runtimeManager.ensureCoordinationRuntime(session);
			if (healed.coordinationRuntime && healed.executionMode) {
				await this.getRuntime().setExecutionMode(healed.coordinationRuntime.sessionId, healed.executionMode);
			}
			return healed;
		} catch (error) {
			log.error("team session coordination runtime could not be reloaded", {
				teamSessionId: session.id,
				error: errorMessage(error),
			});
			throw new Error(
				`Team session runtime is unavailable and could not be reloaded: ${errorMessage(error)}. Restart the app to recover this session.`,
				{ cause: error },
			);
		}
	}

	private scheduleAutoTitle(session: TeamSessionDocument, input: SendTeamMessageInput): void {
		const runtime = this.getRuntime();
		const coordination = session.coordinationRuntime;
		const firstUser = this.snapshot(session).messages.find((message) => message.kind === "user");
		const firstContent = firstUser?.message.content;
		const firstText =
			typeof firstContent === "string"
				? firstContent
				: firstContent
						?.filter((item) => item.type === "text")
						.map((item) => item.text)
						.join("\n");
		const text = (firstText?.trim() || input.text.trim()).trim();
		if (
			!coordination ||
			!text ||
			session.title ||
			this.autoTitleScheduledSessions.has(session.id) ||
			typeof runtime.invokeSessionExtension !== "function"
		) {
			return;
		}

		this.autoTitleScheduledSessions.add(session.id);
		void (async () => {
			const modelKey = input.modelKey ?? session.modelSettings?.modelKey;
			if (modelKey) {
				try {
					await runtime.selectSessionModel(coordination.sessionId, modelKey, "if-changed");
				} catch (error) {
					log.warn("Agent Team auto-title model selection failed", {
						teamSessionId: session.id,
						error: describeError(error),
					});
				}
			}
			return runtime.invokeSessionExtension(coordination.sessionId, CODING_AGENT_SESSION_TITLE_GENERATE, {
				userText: text,
				assistantText: "",
			});
		})()
			.then(async (title) => {
				if (!title) return;
				await this.sessionState.coordinateLoaded(session.id, async (current) => {
					if (current.title) return;
					const next: TeamSessionDocument = {
						...current,
						title,
						revision: current.revision + 1,
						updatedAt: Date.now(),
					};
					await this.persist(next);
					this.requestSessionUpdate(next);
				});
			})
			.catch((error: unknown) => {
				log.warn("Agent Team auto-title failed", { teamSessionId: session.id, error: describeError(error) });
			})
			.finally(() => this.autoTitleScheduledSessions.delete(session.id));
	}

	private async waitForMemberRuntimeWarmup(
		session: TeamSessionDocument,
		requestedMemberIds: readonly string[],
	): Promise<void> {
		const targetMemberIds = requestedMemberIds.length > 0 ? requestedMemberIds : [session.leaderMemberId];
		if (targetMemberIds.every((memberId) => Boolean(session.memberRuntime[memberId]))) return;

		const document = await this.readDocument();
		const team = document.teams.find((candidate) => candidate.id === session.teamId);
		if (!team) throw new Error(`Agent team not found: ${session.teamId}`);
		const membersById = new Map(team.members.map((member) => [member.id, member]));
		const targetWarmups = targetMemberIds.map((memberId) => {
			const member = membersById.get(memberId);
			if (!member) throw new Error(`Team member not found: ${memberId}`);
			return this.warmMemberRuntime(session.id, member, team, document);
		});

		// Keep the remaining members warming in the background, but only hold
		// admission for the members this request actually addresses. This removes
		// unrelated provider/plugin initialization from the first visible reply.
		if (!this.warmingSessions.has(`runtime:${session.id}`)) {
			void this.warmup(session.id, team, document).catch((error: unknown) => {
				log.warn("team runtime warmup failed", {
					teamId: team.id,
					teamSessionId: session.id,
					error: describeError(error),
				});
			});
		}
		await Promise.all(targetWarmups);
	}

	abort(sessionId: string): Promise<void> {
		return this.turnCoordinator.abort(sessionId);
	}

	/**
	 * 改名是管理操作，不依赖整队恢复（BUG-0195 决策 1）：依赖集只有「协调会话文件
	 * 可读 + 能写盘 + 所有权索引可写」，团队文档、成员 runtime、roster 对账、恢复
	 * 工作流一律不进本路径。驻留与否在 lane 内判定才作数——冷加载走同一 per-session
	 * 队列，判定后、写盘前不会被并发加载插队把旧标题带回内存。
	 */
	async renameSession(
		reference: TeamSessionReference | { readonly id: string; readonly coordinationSessionPath?: string } | string,
		name: string,
	): Promise<TeamSessionSnapshot> {
		const sessionReference = teamSessionReferenceParts(reference);
		const nextTitle = name.trim();
		if (!nextTitle) throw new Error("Team session title must not be empty");
		return this.sessionState.runManagement(sessionReference.id, async () => {
			const cached = this.sessionState.get(sessionReference.id);
			if (cached) {
				// 内存路径（内存是事实源）：文件在应用运行期间被删也同样只指引删除。
				const coordinationPath = cached.coordinationRuntime?.sessionPath;
				if (coordinationPath && (await isTeamSessionDataFileMissing(coordinationPath))) {
					throw teamSessionDataFileMissingError(coordinationPath);
				}
				// 缓存命中不代表协调 runtime 还在内存（空闲逐出），先按需自愈再改名。
				const session = await this.ensureCoordinationRuntimeLoaded(cached);
				return this.renameLoadedSession(session, nextTitle);
			}
			const coordinationSessionPath =
				sessionReference.coordinationSessionPath ?? this.sessionState.coordinationPath(sessionReference.id);
			if (!coordinationSessionPath) {
				// 无路径（非 IPC 入口）：维持「整队恢复后在内存改名」的原语义。
				return this.renameLoadedSession(await this.readInternal(sessionReference.id, undefined), nextTitle);
			}
			// 未驻留：零 runtime 离线改名；文件缺失抛稳定文案锚点，不建任何 runtime。
			const { session, coordinationDocument } = await renameTeamSessionWithoutRuntime({
				id: sessionReference.id,
				coordinationSessionPath,
				title: nextTitle,
				...(this.ownershipCatalog ? { ownershipCatalog: this.ownershipCatalog } : {}),
			});
			// 不把离线读到的文档写进 sessionState 缓存；快照直接用刚读的协调文档计算。
			return this.snapshot(session, coordinationDocument);
		});
	}

	/** 内存路径改名：改 title/revision/updatedAt → persist → 请求发布 session-updated。 */
	private async renameLoadedSession(session: TeamSessionDocument, title: string): Promise<TeamSessionSnapshot> {
		const next: TeamSessionDocument = {
			...session,
			title,
			revision: session.revision + 1,
			updatedAt: Date.now(),
		};
		await this.persist(next);
		this.requestSessionUpdate(next);
		return this.snapshot(next);
	}

	async deleteSession(
		reference: TeamSessionReference | { readonly id: string; readonly coordinationSessionPath?: string } | string,
	): Promise<void> {
		const sessionReference = teamSessionReferenceParts(reference);
		// Deletion is a management operation, not a request to restore the old Team.
		if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(sessionReference.id)) {
			throw new Error("Invalid Team session id");
		}
		if (this.deletingSessions.has(sessionReference.id)) throw new Error("Team session is being deleted");
		this.deletingSessions.add(sessionReference.id);
		try {
			if (this.ownershipCatalog) await ensureLegacyAgentTeamOwnershipCatalog(this.repository, this.ownershipCatalog);
			// Validate first, then stop outside the lane: stopTeam itself uses it.
			await this.sessionState.runManagement(sessionReference.id, () =>
				this.resolveSessionDeletion(sessionReference),
			);
			await this.abort(sessionReference.id);
			await Promise.allSettled([
				...[
					this.warmingSessions.get(sessionReference.id),
					this.warmingSessions.get(`runtime:${sessionReference.id}`),
				].filter((pending): pending is Promise<unknown> => pending !== undefined),
				...[...this.warmingMemberRuntimes]
					.filter(([key]) => key.startsWith(`runtime:${sessionReference.id}:`))
					.map(([, pending]) => pending),
			]);
			await this.sessionState.runManagement(sessionReference.id, async () => {
				const { teamIds, runtimes, paths } = await this.resolveSessionDeletion(sessionReference);

				for (const path of paths.values()) {
					try {
						await this.getRuntime().deleteSession(path);
					} catch (error) {
						// Missing files have no backend to claim them. Only this absence is
						// idempotent; leases, permissions and other I/O failures stay visible.
						const unrecognized =
							hasErrorCode(error, "INVALID_REQUEST") &&
							typeof error === "object" &&
							error !== null &&
							"message" in error &&
							String(error.message).startsWith("Session is not recognized by this runtime:");
						if (!isSessionNotFoundFailure(error) && !hasErrorCode(error, "ENOENT") && !unrecognized) throw error;
						try {
							await lstat(path);
						} catch (fileError) {
							if (hasErrorCode(fileError, "ENOENT")) continue;
							throw fileError;
						}
						throw error;
					}
				}
				for (const runtime of runtimes) this.eventHub.detach(runtime.sessionId);
				await this.repository.delete?.(sessionReference.id);
				for (const teamId of teamIds)
					await this.ownershipCatalog?.removeByTeamSession?.(teamId, sessionReference.id);
				this.updatePublisher.drop(sessionReference.id);
				this.sessionState.remove(sessionReference.id);
				this.teamResidency.forget(sessionReference.id);
			});
		} finally {
			this.deletingSessions.delete(sessionReference.id);
		}
	}

	private async resolveSessionDeletion(sessionReference: {
		readonly id: string;
		readonly coordinationSessionPath?: string;
	}) {
		const records = (await this.ownershipCatalog?.list()) ?? [];
		const owned = records.filter((record) => record.owner.teamSessionId === sessionReference.id);
		let session = this.sessionState.get(sessionReference.id);
		if (!session && owned.length === 0) {
			try {
				session = await this.repository.read(sessionReference.id);
			} catch (error) {
				if (!hasErrorCode(error, "ENOENT")) throw error;
			}
		}
		if (!session && owned.length === 0 && sessionReference.coordinationSessionPath) {
			const path = sessionReference.coordinationSessionPath;
			let exists = true;
			try {
				await lstat(path);
			} catch (error) {
				if (!hasErrorCode(error, "ENOENT")) throw error;
				exists = false;
			}
			if (exists) {
				const runtimeId = resolveTeamConversationSessionId(path);
				session = readTeamSessionStateFromDocument(
					sessionReference.id,
					await readTeamConversationDocument(runtimeId, path),
				);
			}
		}
		if (session && session.id !== sessionReference.id) throw new Error("Team session identity conflict");
		const teamIds = new Set(owned.map((record) => record.owner.teamId));
		if (session) teamIds.add(session.teamId);
		if (teamIds.size > 1) throw new Error("Team session ownership conflict");
		const coordinationPaths = [
			...owned.filter((record) => record.owner.role === "coordination").map((record) => record.sessionPath),
			...(session?.coordinationRuntime ? [session.coordinationRuntime.sessionPath] : []),
		];
		if (new Set(coordinationPaths.map(conversationOwnershipPathKey)).size > 1) {
			throw new Error("Team coordination Conversation binding conflict");
		}
		const requestedPath = sessionReference.coordinationSessionPath;
		if (
			requestedPath &&
			(owned.length > 0 || session) &&
			!coordinationPaths.some(
				(path) => conversationOwnershipPathKey(path) === conversationOwnershipPathKey(requestedPath),
			)
		)
			throw new Error("Team coordination Conversation binding conflict");
		if (requestedPath) {
			const owner = await this.ownershipCatalog?.getOwner(requestedPath);
			if (owner && (owner.teamSessionId !== sessionReference.id || owner.role !== "coordination")) {
				throw new Error("Team coordination Conversation belongs to another session");
			}
		}
		const runtimes = [
			...(session?.coordinationRuntime ? [session.coordinationRuntime] : []),
			...Object.values(session?.memberRuntime ?? {}),
		];
		const paths = new Map([
			...owned.map((record) => [conversationOwnershipPathKey(record.sessionPath), record.sessionPath] as const),
			...runtimes.map(
				(runtime) => [conversationOwnershipPathKey(runtime.sessionPath), runtime.sessionPath] as const,
			),
		]);
		// Validate every association before stopping or removing anything.
		for (const path of paths.values()) {
			const owner = await this.ownershipCatalog?.getOwner(path);
			if (owner && (owner.teamSessionId !== sessionReference.id || !teamIds.has(owner.teamId))) {
				throw new Error("Team Conversation ownership conflict");
			}
		}
		return { teamIds, runtimes, paths };
	}

	readCollaborationState(sessionId: string): Promise<TeamCollaborationState> {
		return this.turnCoordinator.readCollaborationState(sessionId);
	}

	/**
	 * 该 runtime 会话是否属于某个仍有在途工作的团队（BUG-0126）：主控等成员、
	 * 成员等下一次委派都是合法安静，中断巡检不得把这种空闲判成 suspected。
	 */
	hasActiveTeamWorkForRuntimeSession(runtimeSessionId: string): boolean {
		for (const session of this.sessionState.values()) {
			const participating =
				session.coordinationRuntime?.sessionId === runtimeSessionId ||
				Object.values(session.memberRuntime).some((member) => member.sessionId === runtimeSessionId);
			if (!participating) continue;
			if (this.turnCoordinator.hasPending(session.id)) return true;
			if (this.turnCoordinator.hasDurableUnsettledWork(session)) return true;
		}
		return false;
	}

	/**
	 * runtime 会话（团队成员或协调）所属的团队会话 id（BUG-0187 授权主体）：
	 * O(1) 内存反向索引，供 computer-use 把工具调用方 runtime id 解析为团队授权主体；
	 * 非团队 runtime 或会话已被空闲逐出时返回 undefined，调用方按 fail-closed 处理。
	 */
	teamSessionIdForRuntimeSession(runtimeSessionId: string): string | undefined {
		return this.sessionState.teamSessionIdForRuntimeSession(runtimeSessionId);
	}

	/**
	 * 该 id 是否是当前驻留内存的团队会话（BUG-0187）：授权主体校验端口用它区分
	 * 「团队会话授权主体」与「runtime 会话 id」。只认内存驻留（O(1)、不读盘）：
	 * 团队会话在页面上打开即有订阅、受驻留保护不会被逐出，授权入口天然满足前提。
	 */
	isKnownTeamSession(teamSessionId: string): boolean {
		return this.sessionState.get(teamSessionId) !== undefined;
	}

	/** 团队会话标题（授权主体的展示名）；非驻留团队会话返回 undefined。 */
	teamSessionName(teamSessionId: string): string | undefined {
		return this.sessionState.get(teamSessionId)?.name;
	}

	notifyExternalConditionChanged(change: TeamExternalConditionChange): Promise<number> {
		return this.turnCoordinator.notifyExternalConditionChanged(change);
	}

	recoverWorkItem(
		sessionId: string,
		workItemId: string,
		mode: Extract<TeamMemberTurnAttemptMode, "continue" | "retry" | "recovery">,
	): Promise<TeamSessionDocument> {
		return this.turnCoordinator.recoverWorkItem(sessionId, workItemId, mode);
	}

	private createListMembersRegistration(teamSessionId: string) {
		const tool = createTeamListMembersTool({
			listMembers: ({ sourceRuntimeSessionId }) =>
				this.turnCoordinator.listMembers(teamSessionId, sourceRuntimeSessionId),
		});
		return {
			tool,
			scopeUse: ["project", "conversation"] as const,
			category: "agent-control" as const,
			modelOrder: 2430,
		};
	}

	private createTeamToolRegistrations(teamSessionId: string): readonly CodingAgentRuntimeToolRegistration[] {
		const port = this.taskControls(teamSessionId);
		const tools = [
			createTeamDelegateTaskTool(port),
			createTeamGetTaskTool(port),
			createTeamWaitTasksTool(port),
			createTeamContinueTaskTool(port),
			createTeamRetryTaskTool(port),
			createTeamCancelTaskTool(port),
			createTeamSendMessageTool(this.messageControls(teamSessionId)),
			createTeamReadSharedHistoryTool(this.sharedHistoryControls(teamSessionId)),
		];
		return [
			this.createListMembersRegistration(teamSessionId),
			...tools.map((tool, index) => ({
				tool,
				scopeUse: ["project", "conversation"] as const,
				category: "agent-control" as const,
				modelOrder: 2450 + index,
			})),
		];
	}

	private async persist(session: TeamSessionDocument): Promise<void> {
		await this.sessionState.persist(session);
	}

	private registerSessionOwnership(session: TeamSessionDocument): Promise<void> {
		return this.sessionState.registerOwnership(session);
	}

	/** Re-read inside the lane; callers must not return a document derived from a stale snapshot. */
	private coordinate<T>(
		sessionId: string,
		operation: (session: TeamSessionDocument) => Promise<T>,
		coordinationSessionPath?: string,
	): Promise<T> {
		return this.sessionState.coordinate(
			sessionId,
			() => this.readInternal(sessionId, coordinationSessionPath ?? this.sessionState.coordinationPath(sessionId)),
			operation,
		);
	}
}

export const agentTeamSessionService = new AgentTeamSessionService({
	extensions: agentTeamExtensionHost,
	readDocument: () => agentTeamStore.read(),
	readMemberModelPreference: (teamId, memberId) => teamMemberModelPreferences.get(teamId, memberId),
	ownershipCatalog: conversationOwnershipCatalog,
	externalConditionChanges: agentTeamExternalConditionChanges,
});

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/** runtime 对「会话不在内存目录」的统一判别：普通对象或挂了 code 的 Error 都算（BUG-0114）。 */
function hasErrorCode(error: unknown, code: string): boolean {
	return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

function isSessionNotFoundFailure(error: unknown): boolean {
	return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "SESSION_NOT_FOUND";
}

function sameMemberIds(left: readonly string[], right: readonly string[]): boolean {
	if (left.length !== right.length) return false;
	const sortedLeft = [...left].sort();
	const sortedRight = [...right].sort();
	return sortedLeft.every((memberId, index) => memberId === sortedRight[index]);
}

function teamSessionReferenceParts(
	reference: TeamSessionReference | { readonly id: string; readonly coordinationSessionPath?: string } | string,
): {
	readonly id: string;
	readonly coordinationSessionPath?: string;
} {
	if (typeof reference === "string") return { id: reference };
	return {
		id: reference.id,
		...(reference.coordinationSessionPath ? { coordinationSessionPath: reference.coordinationSessionPath } : {}),
	};
}

function isTeamSessionStateRecord(value: unknown): value is TeamSessionStateRecord {
	return (
		typeof value === "object" &&
		value !== null &&
		"customType" in value &&
		value.customType === "agent-team.session-state.v1" &&
		"session" in value
	);
}

function readTeamSessionStateFromDocument(id: string, document: ConversationDocument): TeamSessionDocument {
	for (let index = document.entries.length - 1; index >= 0; index -= 1) {
		const entry = document.entries[index];
		if (entry?.type !== "custom" || entry.customType !== "agent-team.session-state.v1") continue;
		if (!isTeamSessionStateRecord(entry.data)) continue;
		const session = parseTeamSessionDocument(entry.data.session);
		if (session.id !== id) throw new Error("Team coordination Conversation belongs to another session");
		return session;
	}
	throw new Error(`Team session state is missing from coordination Conversation: ${id}`);
}
