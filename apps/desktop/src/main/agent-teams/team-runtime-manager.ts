// Modified by The Open Forge contributors.
import {
	type AgentTeamDocument,
	buildTeamMemberOperatingContext,
	buildTeamRosterSnapshot,
	buildTeamSharedOperatingContext,
	filterTeamMemberActiveToolNames,
	resolveMemberProfile,
	stableTeamEventId,
	type TeamMember,
	type TeamSessionDocument,
	teamMemberAssignmentFingerprint,
	teamRosterFingerprint,
} from "@vetta/agent-team";
import type {
	CodingAgentPinnedModelContextBinder,
	CodingAgentRuntimeToolRegistration,
} from "@vetta/coding-agent/runtime";
import type { RuntimeHost, SessionExecutionMode } from "@vetta/runtime-core";
import type { SessionExtensionFunctionSource } from "@vetta/runtime-core/session-extensions";
import { resolveDesktopSessionConfig } from "../conversations/resolve-session-config.js";
import { getAppLogger } from "../logger.js";
import { toAgentConfigurationOverrides } from "./agent-ability-overrides.js";
import { pinnedAbilityContext, resolveAgentBlueprint } from "./agent-blueprint-registry.js";
import type { TeamCollaborationStore } from "./team-collaboration-store.js";
import { restoreTeamMemberPinnedContext } from "./team-member-context.js";
import { reconfigureTeamMemberRuntime } from "./team-member-runtime-reconfiguration.js";
import { restoreTeamMemberRuntimes } from "./team-runtime-restorer.js";
import type { TeamSessionStateRepository } from "./team-session-state-repository.js";

const log = getAppLogger("agent-team-runtime-manager");

/**
 * 团队 Runtime 的档位两轴裁决：与单 Agent 的 code 模式会话等同，能力轴与行为轴都钉在
 * coding——两轴分工不同，缺一不可：
 * - 能力轴 capabilityProfile（TASK-0078）：决定默认工具子集。成员与协调 Runtime 是
 *   委派合同的执行者（TASK-0069 自包含任务书、实现并自验证），必须保有 bash 等
 *   全量工具面，静默收窄到 WORK_PROFILE 没有产品依据。
 * - 行为轴 agentMode（BUG-0187）：决定 mode 提示词、项目 AI 工作区注入与
 *   Memory/Journal 落点。不显式声明时缺省推导为 work（新建回落全局默认、恢复回落
 *   LEGACY 常量，两者都是 work），成员会拿到 work.md「不做软件工程」的先验，
 *   与 coding 工具面自相矛盾。
 * 团队会话绕过 desktop-conversation-service 创建，agent-modes.json 永不落盘——共享
 * 索引会放大 listSessions 全量解析，且 TeamSessionStateRepository.persist 是高频咽喉。
 * 代价是档位由本常量每次裁决而非「创建时固化」：三处建/恢复 Runtime 的入口都必须
 * 显式声明两轴（含恢复链的显式请求优先于 LEGACY 回落，见 resolveSessionAgentMode），
 * 不依赖缺省推导。
 */
const TEAM_CAPABILITY_PROFILE = "coding" as const;
const TEAM_AGENT_MODE = "coding" as const;

export interface TeamMemberPromptContext {
	readonly systemPromptCachePrefixAddon: string;
	readonly systemPromptVolatileAddon: string;
	readonly bindPinnedModelContext: CodingAgentPinnedModelContextBinder;
	readonly promptCacheKey: string;
}

export interface TeamRuntimeManagerOptions {
	readonly runtime: () => RuntimeHost;
	readonly createTeamToolRegistrations: (teamSessionId: string) => readonly CodingAgentRuntimeToolRegistration[];
	readonly sessionState: TeamSessionStateRepository;
	readonly collaborationStore: TeamCollaborationStore;
	/**
	 * 成员会话的 Session Extension 函数源（TASK-0123）：由宿主收窄桌面共享源，
	 * 隐藏无 WebView 后端的 browser_tab；缺省回落 Composition 默认源。
	 */
	readonly memberSessionExtensionFunctions?: () => SessionExtensionFunctionSource | undefined;
	/**
	 * 协调（队长）会话的 Session Extension 函数源：由宿主把团队会话 workspaceId
	 * 注入 browser_tab 请求；缺省回落 Composition 默认源。
	 */
	readonly coordinationSessionExtensionFunctions?: (
		teamSessionId: string,
	) => SessionExtensionFunctionSource | undefined;
}

/** Owns Team Runtime creation, restoration, configuration, policy, and disposal boundaries. */
export class TeamRuntimeManager {
	private readonly options: TeamRuntimeManagerOptions;

	constructor(options: TeamRuntimeManagerOptions) {
		this.options = options;
	}

	applyDefaultTeamToolPolicy(runtimeSessionId: string): void {
		const runtime = this.options.runtime();
		if (
			typeof runtime.readSessionActiveToolNames !== "function" ||
			typeof runtime.setSessionActiveToolNames !== "function"
		) {
			return;
		}
		const current = runtime.readSessionActiveToolNames(runtimeSessionId);
		const filtered = filterTeamMemberActiveToolNames(current);
		if (filtered.length !== current.length) runtime.setSessionActiveToolNames(runtimeSessionId, filtered);
	}

	async createMemberRuntime(
		teamSessionId: string,
		member: AgentTeamDocument["teams"][number]["members"][number],
		team: AgentTeamDocument["teams"][number],
		document: AgentTeamDocument,
		cwd: string,
		executionMode: SessionExecutionMode,
	): Promise<TeamSessionDocument["memberRuntime"][string]> {
		const profile = resolveMemberProfile(document, member);
		const blueprint = resolveAgentBlueprint(profile.blueprintId);
		const systemPrompt = profile.systemPrompt ?? blueprint?.systemPrompt;
		if (!systemPrompt) throw new Error(`Agent profile has no system prompt: ${profile.id}`);
		const roster = buildTeamRosterSnapshot(document, team);
		const promptContext = this.createMemberPromptContext(
			teamSessionId,
			member.id,
			roster,
			systemPrompt,
			member.assignment?.instructions,
		);
		const resolved = await resolveDesktopSessionConfig(
			{
				cwd,
				executionMode,
				automaticRetry: false,
				agentMode: TEAM_AGENT_MODE,
				capabilityProfile: TEAM_CAPABILITY_PROFILE,
				...promptContext,
				agentConfiguration: {
					template: null,
					overrides: toAgentConfigurationOverrides(profile.abilities, pinnedAbilityContext(blueprint)),
				},
				sessionRuntimeTools: this.options.createTeamToolRegistrations(teamSessionId),
				sessionExtensionFunctions: this.options.memberSessionExtensionFunctions?.(),
			},
			"other",
			"interactive",
		);
		const created = await this.options.runtime().createSession(resolved.config);
		this.applyDefaultTeamToolPolicy(created.sessionId);
		const sessionPath = this.options.runtime().getSessionPath(created.sessionId);
		if (!sessionPath) throw new Error("Runtime did not expose team member session path");
		return {
			sessionId: created.sessionId,
			sessionPath,
			agentProfileId: profile.id,
			agentProfileRevision: profile.revision,
			assignmentFingerprint: teamMemberAssignmentFingerprint(member.assignment),
			rosterFingerprint: teamRosterFingerprint(roster),
			deliveredEventIds: [],
		};
	}

	async createCoordinationRuntime(
		cwd: string,
		sessionPath?: string,
		sessionId?: string,
		executionMode: SessionExecutionMode = "full-access",
	): Promise<NonNullable<TeamSessionDocument["coordinationRuntime"]>> {
		const sessionExtensionFunctions = sessionId
			? this.options.coordinationSessionExtensionFunctions?.(sessionId)
			: undefined;
		const resolved = await resolveDesktopSessionConfig(
			{
				cwd,
				executionMode,
				agentMode: TEAM_AGENT_MODE,
				capabilityProfile: TEAM_CAPABILITY_PROFILE,
				...(sessionPath ? { sessionPath } : {}),
				...(sessionId ? { sessionId } : {}),
				...(sessionExtensionFunctions ? { sessionExtensionFunctions } : {}),
			},
			"other",
			"interactive",
		);
		const created = await this.options.runtime().createSession(resolved.config);
		if (sessionId && created.sessionId !== sessionId) {
			await this.options.runtime().disposeSession(created.sessionId);
			throw new Error("Restored team coordination session identity changed");
		}
		const resolvedPath = this.options.runtime().getSessionPath(created.sessionId);
		if (!resolvedPath) throw new Error("Runtime did not expose team coordination session path");
		if (sessionPath && resolvedPath !== sessionPath) {
			await this.options.runtime().disposeSession(created.sessionId);
			throw new Error("Restored team coordination session path changed");
		}
		return { sessionId: created.sessionId, sessionPath: resolvedPath };
	}

	async ensureCoordinationRuntime(session: TeamSessionDocument): Promise<TeamSessionDocument> {
		const current = session.coordinationRuntime;
		if (current) {
			const activePath = this.options.runtime().getSessionPath(current.sessionId);
			if (activePath) {
				if (activePath !== current.sessionPath) {
					throw new Error(`Runtime session id is already bound to another path: ${current.sessionId}`);
				}
				return session;
			}
		}
		const coordinationRuntime = await this.createCoordinationRuntime(
			session.cwd,
			current?.sessionPath,
			current?.sessionId ?? session.id,
			session.executionMode ?? "full-access",
		);
		const next: TeamSessionDocument = {
			...session,
			revision: session.revision + 1,
			updatedAt: Date.now(),
			coordinationRuntime,
		};
		await this.options.sessionState.persist(next);
		return next;
	}

	async restoreMembers(session: TeamSessionDocument, document: AgentTeamDocument): Promise<TeamSessionDocument> {
		const restored = await restoreTeamMemberRuntimes({
			session,
			runtime: this.options.runtime(),
			createRuntimeTools: () => this.options.createTeamToolRegistrations(session.id),
			resolveConfig: async ({ memberId, sessionPath, runtimeTools }) => {
				const profile = this.resolveMemberProfile(session, document, memberId);
				return {
					config: await this.resolveMemberSessionConfig(
						session,
						document,
						memberId,
						sessionPath,
						runtimeTools,
						session.executionMode ?? "full-access",
					),
					agentProfileId: profile.id,
					agentProfileRevision: profile.revision,
					assignmentFingerprint: teamMemberAssignmentFingerprint(
						this.resolveMember(session, document, memberId).assignment,
					),
					rosterFingerprint: teamRosterFingerprint(this.resolveRoster(session, document)),
				};
			},
			persist: (next) => this.options.sessionState.persist(next),
			logger: log,
		});
		for (const runtimeState of Object.values(restored.memberRuntime)) {
			this.applyDefaultTeamToolPolicy(runtimeState.sessionId);
		}
		return restored;
	}

	async ensureMemberConfiguration(
		session: TeamSessionDocument,
		document: AgentTeamDocument,
		memberId: string,
	): Promise<TeamSessionDocument> {
		const profile = this.resolveMemberProfile(session, document, memberId);
		const configured = await reconfigureTeamMemberRuntime({
			session,
			memberId,
			agentProfileId: profile.id,
			agentProfileRevision: profile.revision,
			assignmentFingerprint: teamMemberAssignmentFingerprint(
				this.resolveMember(session, document, memberId).assignment,
			),
			rosterFingerprint: teamRosterFingerprint(this.resolveRoster(session, document)),
			runtime: this.options.runtime(),
			resolveConfig: (sessionPath) =>
				this.resolveMemberSessionConfig(
					session,
					document,
					memberId,
					sessionPath,
					this.options.createTeamToolRegistrations(session.id),
					session.executionMode ?? "full-access",
				),
			persist: (next) => this.options.sessionState.persist(next),
			logger: log,
		});
		const runtimeState = configured.memberRuntime[memberId];
		if (runtimeState) this.applyDefaultTeamToolPolicy(runtimeState.sessionId);
		return configured;
	}

	private resolveMemberProfile(session: TeamSessionDocument, document: AgentTeamDocument, memberId: string) {
		return resolveMemberProfile(document, this.resolveMember(session, document, memberId));
	}

	private resolveRoster(session: TeamSessionDocument, document: AgentTeamDocument) {
		const team = document.teams.find((candidate) => candidate.id === session.teamId);
		if (!team) throw new Error(`Agent team not found: ${session.teamId}`);
		return buildTeamRosterSnapshot(document, team);
	}

	private resolveMember(session: TeamSessionDocument, document: AgentTeamDocument, memberId: string): TeamMember {
		const team = document.teams.find((candidate) => candidate.id === session.teamId);
		if (!team) throw new Error(`Agent team not found: ${session.teamId}`);
		const member = team.members.find((candidate) => candidate.id === memberId);
		if (!member) throw new Error(`Agent team member not found: ${memberId}`);
		return member;
	}

	private async resolveMemberSessionConfig(
		session: TeamSessionDocument,
		document: AgentTeamDocument,
		memberId: string,
		sessionPath: string,
		runtimeTools: readonly CodingAgentRuntimeToolRegistration[],
		executionMode: SessionExecutionMode,
	) {
		const profile = this.resolveMemberProfile(session, document, memberId);
		const team = document.teams.find((candidate) => candidate.id === session.teamId);
		if (!team) throw new Error(`Agent team not found: ${session.teamId}`);
		const member = team.members.find((candidate) => candidate.id === memberId);
		const blueprint = resolveAgentBlueprint(profile.blueprintId);
		const systemPrompt = profile.systemPrompt ?? blueprint?.systemPrompt;
		if (!systemPrompt) throw new Error(`Agent profile has no system prompt: ${profile.id}`);
		return (
			await resolveDesktopSessionConfig(
				{
					cwd: session.cwd,
					executionMode,
					sessionPath,
					automaticRetry: false,
					agentMode: TEAM_AGENT_MODE,
					capabilityProfile: TEAM_CAPABILITY_PROFILE,
					...this.createMemberPromptContext(
						session.id,
						memberId,
						buildTeamRosterSnapshot(document, team),
						systemPrompt,
						member?.assignment?.instructions,
					),
					agentConfiguration: {
						template: null,
						overrides: toAgentConfigurationOverrides(profile.abilities, pinnedAbilityContext(blueprint)),
					},
					sessionRuntimeTools: runtimeTools,
					sessionExtensionFunctions: this.options.memberSessionExtensionFunctions?.(),
				},
				"other",
				"interactive",
			)
		).config;
	}

	private createMemberPromptContext(
		teamSessionId: string,
		memberId: string,
		roster: ReturnType<typeof buildTeamRosterSnapshot>,
		roleInstructions: string,
		assignmentInstructions?: string,
	): TeamMemberPromptContext {
		return {
			systemPromptCachePrefixAddon: buildTeamSharedOperatingContext(roster),
			systemPromptVolatileAddon: buildTeamMemberOperatingContext(
				roster,
				memberId,
				roleInstructions,
				assignmentInstructions,
			),
			promptCacheKey: stableTeamEventId(["team-prompt-cache", teamSessionId]),
			bindPinnedModelContext: (context) => {
				context.signal.throwIfAborted();
				const session = this.options.sessionState.get(teamSessionId);
				const member = session?.memberRuntime[memberId];
				if (!session || !member?.sharedCheckpointId) return undefined;
				if (!session.coordinationRuntime) throw new Error("Team coordination conversation is unavailable");
				return restoreTeamMemberPinnedContext({
					memberId,
					participantConversationId: member.sessionId,
					checkpointId: member.sharedCheckpointId,
					coordinationConversationId: session.coordinationRuntime.sessionId,
					state: this.options.collaborationStore.read(session),
					memberDocument: this.options.runtime().readSessionDocument(member.sessionId),
				});
			},
		};
	}
}
