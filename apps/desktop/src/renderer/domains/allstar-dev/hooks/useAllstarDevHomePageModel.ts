// Modified by The Open Forge contributors.

import { useProjectActions } from "@domains/project/hooks/useProjects";
import { notifyTeamSessionsChanged } from "@shared/agent-teams/team-session-events";
import { classifyTeamSessionRenameFailure } from "@shared/agent-teams/team-session-rename-failure";
import { useOpenProjectSession } from "@shared/app-shell/session-open-context";
import { useTeamSidebarConversations } from "@shared/hooks/useTeamSidebarConversations";
import {
	beginCodingSessionCreation,
	confirmDialogAtom,
	defaultConversationCwdAtom,
	getProjectDisplayName,
	projectsInitializedAtom,
	sessionDisplayLabel,
	sessionsMapAtom,
	showToast,
} from "@shared/store/atoms";
import { useNavigate } from "@tanstack/react-router";
import { useAtomValue, useSetAtom } from "jotai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type projectCatalog from "../../../../shared/i18n/locales/en/project.json";
import { type AllstarProjectConfigModel, useAllstarProjectConfig } from "./useAllstarProjectConfig";

type ProjectListSnapshot = Awaited<ReturnType<typeof window.vetta.project.list>>;

/**
 * 挂载期并发调用（含 StrictMode 双调用）共享同一趟 IPC；手动刷新（openAllstar/removeAllstar
 * 之后）才强制发新请求，避免拿到配置变更前的旧快照。请求结束即释放。
 */
let inFlightProjectList: Promise<ProjectListSnapshot> | null = null;

function requestAllstarProjectList(force: boolean): Promise<ProjectListSnapshot> {
	if (!force && inFlightProjectList) return inFlightProjectList;
	const request = window.vetta.project.list().finally(() => {
		if (inFlightProjectList === request) inFlightProjectList = null;
	});
	inFlightProjectList = request;
	return request;
}

export type AllstarProjectConfigLabels = typeof projectCatalog.allstarDev.projectConfig;

export interface AllstarDevCardSession {
	/** 会话种类（BUG-0187）：团队会话打开走团队路由，不是 JSONL 打开链路。 */
	readonly kind: "chat" | "team";
	/**
	 * Session JSONL 路径（chat 会话打开的唯一标识）；团队会话为协调会话路径，
	 * 仅作列表 key 使用，打开分派走 teamId/teamSessionId。
	 */
	readonly path: string;
	readonly title: string;
	/** 最近更新时间（ms）：卡片列表按其降序排列，第二批会话弹窗沿用。 */
	readonly modifiedAt: number;
	/** 团队会话专属：打开目标 /agent-teams/$teamId/sessions/$sessionId。 */
	readonly teamId?: string;
	readonly teamSessionId?: string;
	/**
	 * 团队会话专属：协调会话数据文件已丢失（BUG-0195）。行置灰、不可打开，
	 * 菜单只保留「删除」；打开与改名对该条目必失败。
	 */
	readonly dataFileMissing?: boolean;
}

export interface AllstarDevProjectCard {
	/** 项目根（sessionsMap 的 bucket key），新建/打开会话都以此为 cwd。 */
	readonly cwd: string;
	/** ADR-0151：是否已登记版块册（allstarProjects）。false = 仅有 coding 会话但未归册。 */
	readonly registered: boolean;
	readonly projectName: string;
	/** 该项目全部开发会话，按 modifiedAt 降序；卡片截取展示由 View 决定。 */
	readonly sessions: readonly AllstarDevCardSession[];
	/** 该项目的开发会话总数（= sessions.length，「全部 N 个」入口的口径）。 */
	readonly totalSessions: number;
}

export interface AllstarDevHomePageModel {
	readonly loading: boolean;
	readonly labels: {
		readonly title: string;
		readonly intro: string;
		readonly loading: string;
		readonly projectsTitle: string;
		readonly projectCount: (count: number) => string;
		readonly newSession: string;
		readonly moreSessions: (count: number) => string;
		readonly emptyTitle: string;
		readonly emptyHint: string;
		/** 已登记项目的空卡片文案（项目在册但尚无 coding 会话）。 */
		readonly emptyCardHint: string;
		readonly openProject: string;
		readonly configureProject: string;
		/** 卡片「···」菜单的 aria-label。 */
		readonly projectActions: string;
		readonly sessionCount: (count: number) => string;
		readonly revealInFolder: string;
		readonly removeFromBoard: string;
		/** 会话行「···」菜单的 aria-label 与动作名（第三批）。 */
		readonly sessionActions: string;
		readonly renameSession: string;
		readonly revealSessionInFolder: string;
		readonly deleteSession: string;
		/** 团队会话标题为空时的兜底名（BUG-0195）。 */
		readonly untitledTeamSession: string;
		/** 卡片底部「+ 新建会话」。 */
		readonly cardNewSession: string;
		/** 全部会话弹窗的 sr-only 语义描述（DialogDescription）。 */
		readonly sessionsDialogDescription: string;
		/** 全部会话弹窗的搜索占位文案。 */
		readonly sessionsDialogSearchPlaceholder: string;
		/** 全部会话弹窗搜索无结果的提示。 */
		readonly sessionsDialogNoResults: string;
		/** 全部会话弹窗关闭按钮的 aria-label。 */
		readonly sessionsDialogClose: string;
		readonly projectConfig: AllstarProjectConfigLabels;
	};
	/** 按项目分组的开发会话卡片，按最近活跃排序；空 = 尚无任何 coding 会话。 */
	readonly projectCards: readonly AllstarDevProjectCard[];
	/** 新建开发会话的项目候选：版块册条目（ADR-0151 决策 7）；空 = 册为空，走「打开已有项目」登记。 */
	readonly projects: readonly { cwd: string; name: string }[];
	/** 打开卡片上的会话：chat 会话走 openProjectSession，团队会话分派团队路由。 */
	onOpenSession: (cwd: string, session: AllstarDevCardSession) => void;
	onStartNewSession: (cwd: string) => void;
	/** ADR-0151 决策 7：打开已有项目 = 在版块册登记（弹系统目录选择器）。 */
	onOpenExistingProject: () => void;
	/** 打开项目的全部会话弹窗：只携带状态 { open, cwd }，会话数据由 View 按 cwd 从 projectCards 查。 */
	onOpenAllSessions: (cwd: string) => void;
	/** 关闭全部会话弹窗（×、Esc、遮罩点击与跳转前收口共用）。 */
	onCloseSessions: () => void;
	/** 全部会话弹窗状态：open + 目标项目 cwd；不走路由、不进全局 store。 */
	readonly sessionsDialog: { readonly open: boolean; readonly cwd: string | null };
	/** 在系统文件管理器中显示项目目录。 */
	onRevealProject: (cwd: string) => void;
	/** 会话行菜单：重命名（chat 走会话文件改名，团队走团队级改名）。 */
	onRenameSession: (cwd: string, session: AllstarDevCardSession, name: string) => void;
	/** 会话行菜单：在系统文件管理器中定位该会话的数据文件（落到会话数据目录，不是项目目录）。 */
	onRevealSession: (session: AllstarDevCardSession) => void;
	/** 会话行菜单：删除会话（确认后按会话种类分派）。 */
	onDeleteSession: (cwd: string, session: AllstarDevCardSession) => void;
	/** 从版块册移除登记（不删除磁盘上的任何内容）。 */
	onRemoveFromBoard: (cwd: string) => void;
	readonly projectConfig: AllstarProjectConfigModel;
	onConfigureProject: (cwd: string, projectName: string) => void;
}

/**
 * 「Allstar 自主开发」版块首页（/allstar）的连接层。版块态的可见性按 ADR-0151 决策 5/7：
 * 版块只承载 coding 会话（普通侧栏已按同一决策过滤），项目卡片从会话池按模式分组派生
 * ——版块册（allstarProjects）与已加载的 coding 会话共同决定卡片集合，未归册项目的
 * coding 会话是 ADR 允许的聚合路径（可达，不保证冷启动补拉）。
 *
 * 创建候选与历史补拉的事实源是版块册本身（BUG-0154）：普通项目清单不再兜底——
 * 只登记在版块册的项目同样可补拉历史、可从选择器新建开发会话。
 *
 * 会话数据复用 project 域的 sessionsMap（useProjectActions.loadSessions 填充、
 * onSessionsChanged 全局刷新），不建第二份列表事实源。
 */
export function useAllstarDevHomePageModel(): AllstarDevHomePageModel {
	// 文案放 project ns：版块入口标签（sidebar.nav.allstarDev）已在其中，版块首页同域；
	// 域文案膨胀后再评估独立 ns。
	const { t } = useTranslation("project");
	const projectConfig = useAllstarProjectConfig();
	const navigate = useNavigate();
	const openProjectSession = useOpenProjectSession();
	const { loadSessions } = useProjectActions();

	const projectsInitialized = useAtomValue(projectsInitializedAtom);
	const sessionsMap = useAtomValue(sessionsMapAtom);
	const defaultConversationCwd = useAtomValue(defaultConversationCwdAtom);

	// ADR-0151 第二册：从主进程拉版块册清单（config.allstarProjects）。
	// 挂载时拉一次；openAllstar / removeAllstar 后手动 refresh。
	const [allstarProjects, setAllstarProjects] = useState<readonly { cwd: string; name?: string }[]>([]);
	const [allstarVersion, setAllstarVersion] = useState(0);
	const [projectsLoaded, setProjectsLoaded] = useState(false);
	const refreshAllstar = useCallback(() => setAllstarVersion((v) => v + 1), []);
	useEffect(() => {
		// allstarVersion 是手动刷新的重触发哨兵；非 0 表示配置已变，必须拿新快照。
		let cancelled = false;
		void requestAllstarProjectList(allstarVersion > 0)
			.then((snapshot) => {
				if (cancelled) return;
				setAllstarProjects(snapshot.allstarProjects.map((e) => ({ cwd: e.path, name: e.name })));
				setProjectsLoaded(true);
			})
			.catch(() => {
				// 拉不到版块册（非阻断性）：退化为仅会话池派生卡片，不影响首页可用。
				if (cancelled) return;
				setAllstarProjects([]);
				setProjectsLoaded(true);
			});
		return () => {
			cancelled = true;
		};
	}, [allstarVersion]);

	// 团队会话并入版块卡片（BUG-0187）：团队会话是天生 coding 档的一等开发会话，
	// 复用团队侧栏投影 hook；分组键用会话自身 cwd，不用 placement（placement 的
	// project 名单解析有自己的历史问题，且版块本来就按 cwd 归卡）。
	const teamSidebar = useTeamSidebarConversations(allstarProjects.map((project) => project.cwd));

	const projectCards = useMemo<AllstarDevProjectCard[]>(() => {
		interface Group {
			readonly projectName: string;
			readonly sessions: AllstarDevCardSession[];
			latestModifiedAt: number;
		}
		const registeredSet = new Set(allstarProjects.map((p) => p.cwd));
		const groups = new Map<string, Group>();
		const ensureGroup = (bucketCwd: string, fallbackName?: string): Group => {
			let group = groups.get(bucketCwd);
			if (!group) {
				group = {
					projectName:
						fallbackName ??
						allstarProjects.find((p) => p.cwd === bucketCwd)?.name ??
						getProjectDisplayName(bucketCwd, defaultConversationCwd),
					sessions: [],
					latestModifiedAt: 0,
				};
				groups.set(bucketCwd, group);
			}
			return group;
		};
		// 已归册的项目即使没有 coding 会话也出现（空卡片）。
		for (const entry of allstarProjects) ensureGroup(entry.cwd, entry.name);
		for (const [bucketCwd, sessions] of sessionsMap) {
			for (const session of sessions) {
				if (session.agentMode !== "coding") continue;
				const group = ensureGroup(bucketCwd);
				group.latestModifiedAt = Math.max(group.latestModifiedAt, session.modifiedAt);
				group.sessions.push({
					kind: "chat",
					path: session.path,
					title: sessionDisplayLabel(session),
					modifiedAt: session.modifiedAt,
				});
			}
		}
		// 团队会话按 cwd 并入同一张项目卡片：与普通 coding 会话混排、统一按
		// 最近活跃排序；总数与「还有 N 条」口径一并合并。
		for (const conversation of teamSidebar.conversations) {
			const group = ensureGroup(conversation.cwd);
			group.latestModifiedAt = Math.max(group.latestModifiedAt, conversation.updatedAt);
			group.sessions.push({
				kind: "team",
				path: conversation.coordinationSessionPath,
				title: conversation.sessionTitle,
				teamId: conversation.teamId,
				teamSessionId: conversation.teamSessionId,
				modifiedAt: conversation.updatedAt,
				...(conversation.dataFileMissing ? { dataFileMissing: true } : {}),
			});
		}
		return Array.from(groups.entries())
			.map(([cwd, group]) => ({
				cwd,
				projectName: group.projectName,
				registered: registeredSet.has(cwd),
				// 全量按 modifiedAt 降序交给 View 截取展示；不再剥离 modifiedAt（第二批会话弹窗沿用）。
				sessions: [...group.sessions].sort((left, right) => right.modifiedAt - left.modifiedAt),
				totalSessions: group.sessions.length,
				latestModifiedAt: group.latestModifiedAt,
			}))
			.sort((left, right) => right.latestModifiedAt - left.latestModifiedAt)
			.map(({ latestModifiedAt: _latest, ...card }) => card);
	}, [allstarProjects, defaultConversationCwd, sessionsMap, teamSidebar.conversations]);

	// 创建候选 = 版块册条目（BUG-0154）：册内登记名优先，缺省回落目录名归一。
	// 普通项目清单不再参与版块候选与补拉；未归册项目的 coding 会话只经会话池聚合进卡片。
	const projectOptions = useMemo(
		() =>
			allstarProjects.map((project) => ({
				cwd: project.cwd,
				name: project.name ?? getProjectDisplayName(project.cwd, defaultConversationCwd),
			})),
		[allstarProjects, defaultConversationCwd],
	);

	// 列表加载：ui-first-async——页面壳先渲染，会话数据 effect 内补齐（loadSessions 自带
	// 去重，与侧栏共用同一份请求）。项目清单变化（新增/移除）时对新 cwd 补拉。
	const projectCwds = useMemo(() => projectOptions.map((option) => option.cwd).join("\n"), [projectOptions]);
	const projectCwdList = useMemo(() => (projectCwds ? projectCwds.split("\n") : []), [projectCwds]);
	const [settledSessionCwds, setSettledSessionCwds] = useState<ReadonlySet<string>>(() => new Set());
	const startedSessionCwdsRef = useRef(new Set<string>());
	const settledSessionCwdsRef = useRef<ReadonlySet<string>>(settledSessionCwds);
	settledSessionCwdsRef.current = settledSessionCwds;
	useEffect(() => {
		if (!projectsInitialized) return;
		// 已加载（sessionsMap 命中）、已发起（StrictMode 第二次挂载或上一轮仍在途）与已结算的 cwd 都不重复请求；
		// sessionsMap 只用于判断是否已有数据，不驱动额外请求。
		const pending = projectCwdList.filter(
			(cwd) =>
				!sessionsMap.has(cwd) && !settledSessionCwdsRef.current.has(cwd) && !startedSessionCwdsRef.current.has(cwd),
		);
		if (pending.length === 0) return;
		for (const cwd of pending) startedSessionCwdsRef.current.add(cwd);
		void Promise.allSettled(pending.map((cwd) => loadSessions(cwd))).then(() => {
			// 失败的 cwd 也记入 settled：单个项目加载失败不应让首页一直停在加载态。
			const next = new Set(settledSessionCwdsRef.current);
			for (const cwd of pending) next.add(cwd);
			settledSessionCwdsRef.current = next;
			setSettledSessionCwds(next);
		});
	}, [loadSessions, projectCwdList, projectsInitialized, sessionsMap]);

	const onOpenSession = useCallback(
		(cwd: string, session: AllstarDevCardSession) => {
			// 团队会话不是 JSONL 打开链路（openProjectSession 只认会话文件路径），
			// 分派到团队会话路由。
			if (session.kind === "team" && session.teamId && session.teamSessionId) {
				void navigate({
					to: "/agent-teams/$teamId/sessions/$sessionId",
					params: { teamId: session.teamId, sessionId: session.teamSessionId },
				});
				return;
			}
			void openProjectSession(cwd, session.path);
		},
		[navigate, openProjectSession],
	);

	const onStartNewSession = useCallback(
		(cwd: string) => {
			if (!cwd) return;
			// 与 M0 版块入口同一条创建链路：写 coding 档并登记一次性布局初始化意图
			// （beginCodingSessionCreation），随后落新会话页，会话按代码模式创建。
			beginCodingSessionCreation(cwd);
			void navigate({ to: "/new-session/$cwd", params: { cwd: encodeURIComponent(cwd) } });
		},
		[navigate],
	);

	// ADR-0151 决策 7：版块内"打开已有项目"= 在版块册登记条目。系统对话框选目录 →
	// 主进程校验 → 落 config.allstarProjects + 信任种子 + 刷新清单。
	const onOpenExistingProject = useCallback(() => {
		void window.vetta.dialog.selectFolder().then((path) => {
			if (!path) return;
			void window.vetta.project
				.openAllstar({ path })
				.then(refreshAllstar)
				.catch(() => undefined);
		});
	}, [refreshAllstar]);

	// 全部会话弹窗（第二批）：状态只存 { open, cwd }；会话数据不复制第二份，
	// View 按 cwd 从 projectCards 现查（找得到就渲染，找不到静默不渲染）。
	const [sessionsDialog, setSessionsDialog] = useState<{ open: boolean; cwd: string | null }>({
		open: false,
		cwd: null,
	});

	const onOpenAllSessions = useCallback((cwd: string) => {
		setSessionsDialog({ open: true, cwd });
	}, []);

	const onCloseSessions = useCallback(() => {
		setSessionsDialog({ open: false, cwd: null });
	}, []);

	const onRevealProject = useCallback((cwd: string) => {
		void window.vetta.shell.showItemInFolder(cwd);
	}, []);

	/**
	 * 会话行 `···` 菜单（第三批）三项动作。全部复用既有 IPC 事实源：
	 * chat 会话走 `session.rename/delete`（与项目侧栏同链路），团队会话走
	 * `agentTeams.*`（团队级改名/删除，普通删除链路会拒绝团队会话）。
	 * 失败必须落地成用户可见反馈，否则就是静默丢失一次用户动作。
	 */
	const setConfirm = useSetAtom(confirmDialogAtom);

	const onRenameSession = useCallback(
		(cwd: string, session: AllstarDevCardSession, name: string) => {
			const nextName = name.trim();
			if (!nextName || nextName === session.title) return;
			// BUG-0195：数据文件缺失的主进程错误带稳定文案锚点，IPC 只保 message，
			// 在此按锚点归类成「只能删除」的可行动文案；其余失败维持通用提示。
			const failed = (error: unknown): void => {
				console.error("[allstar-dev] rename session failed", error);
				showToast({
					variant: "error",
					message:
						session.kind === "team" && classifyTeamSessionRenameFailure(error) === "data_file_missing"
							? t("allstarDev.home.sessions.renameFailedDataMissing")
							: t("allstarDev.home.sessions.renameFailed"),
				});
			};
			if (session.kind === "team" && session.teamId && session.teamSessionId) {
				const teamId = session.teamId;
				const teamSessionId = session.teamSessionId;
				void window.vetta.agentTeams
					.renameSession({ id: teamSessionId, coordinationSessionPath: session.path }, nextName)
					.then(() => notifyTeamSessionsChanged(teamId))
					.catch(failed);
				return;
			}
			// chat 会话：改名落盘后重拉本项目会话，卡片与弹窗共用同一份 sessionsMap 随之刷新。
			void window.vetta.session
				.rename(session.path, nextName)
				.then(() => loadSessions(cwd))
				.catch(failed);
		},
		[loadSessions, t],
	);

	// 定位会话自己的数据文件（JSONL / 团队协调会话文件），不是项目源码目录：
	// 这里回答的是「这条会话存在哪」，与卡片的「在文件夹中打开」（项目目录）是两件事。
	const onRevealSession = useCallback((session: AllstarDevCardSession) => {
		if (!session.path) return;
		void window.vetta.shell.showItemInFolder(session.path);
	}, []);

	const onDeleteSession = useCallback(
		(cwd: string, session: AllstarDevCardSession) => {
			setConfirm({
				title: t("sidebar.dialogs.deleteSessionTitle"),
				message: t("sidebar.dialogs.deleteSessionMessage", { name: session.title }),
				confirmLabel: t("sidebar.dialogs.deleteConfirm"),
				variant: "danger",
				onConfirm: () => {
					const failed = (error: unknown): void => {
						console.error("[allstar-dev] delete session failed", error);
						showToast({ variant: "error", message: t("sidebar.dialogs.deleteSessionFailedToast") });
					};
					if (session.kind === "team" && session.teamId && session.teamSessionId) {
						const teamId = session.teamId;
						const teamSessionId = session.teamSessionId;
						void window.vetta.agentTeams
							.deleteSession({ id: teamSessionId, coordinationSessionPath: session.path })
							.then(() => notifyTeamSessionsChanged(teamId))
							.catch(failed);
						return;
					}
					void window.vetta.session
						.delete(session.path)
						.then(() => loadSessions(cwd))
						.catch(failed);
				},
			});
		},
		[loadSessions, setConfirm, t],
	);

	// 只移除版块册登记，不动磁盘内容；移除后刷新册清单让卡片即时消失/重算。
	const onRemoveFromBoard = useCallback(
		(cwd: string) => {
			void window.vetta.project
				.removeAllstar(cwd)
				.then(refreshAllstar)
				.catch(() => undefined);
		},
		[refreshAllstar],
	);

	const sessionsPending = projectCwdList.some((cwd) => !sessionsMap.has(cwd) && !settledSessionCwds.has(cwd));

	return {
		// 首页加载态覆盖全部数据源：项目初始化、版块册、团队会话与会话列表都就绪后才结束，
		// 避免卡片先空后全地闪几次。
		loading: !projectsInitialized || !projectsLoaded || teamSidebar.loading || sessionsPending,
		labels: {
			title: t("allstarDev.home.title"),
			intro: t("allstarDev.home.intro"),
			loading: t("allstarDev.home.loading"),
			projectsTitle: t("allstarDev.home.projects.title"),
			projectCount: (count: number) => t("allstarDev.home.projects.count", { count }),
			newSession: t("allstarDev.home.projects.newSession"),
			moreSessions: (count: number) => t("allstarDev.home.projects.more", { count }),
			emptyTitle: t("allstarDev.home.empty.title"),
			emptyHint: t("allstarDev.home.empty.hint"),
			emptyCardHint: t("allstarDev.home.empty.cardHint"),
			openProject: t("allstarDev.home.projects.openProject"),
			configureProject: t("allstarDev.projectConfig.configure"),
			projectActions: t("allstarDev.home.projects.projectActions"),
			sessionCount: (count: number) => t("allstarDev.home.projects.sessionCount", { count }),
			revealInFolder: t("allstarDev.home.projects.revealInFolder"),
			removeFromBoard: t("allstarDev.home.projects.removeFromBoard"),
			sessionActions: t("allstarDev.home.sessions.actions"),
			// 与侧栏会话右键菜单共用同一批动作名，避免两处说法不一致。
			renameSession: t("contextMenu.rename"),
			// 这里定位的是会话数据文件，不是项目目录：文案与卡片的「在文件夹中打开」刻意区分。
			revealSessionInFolder: t("allstarDev.home.sessions.reveal"),
			deleteSession: t("contextMenu.delete"),
			// 团队会话标题为空时的兜底名，与侧栏（sidebar.session.untitledTeam）同口径。
			untitledTeamSession: t("sidebar.session.untitledTeam"),
			cardNewSession: t("allstarDev.home.projects.cardNewSession"),
			sessionsDialogDescription: t("allstarDev.sessionsDialog.description"),
			sessionsDialogSearchPlaceholder: t("allstarDev.sessionsDialog.searchPlaceholder"),
			sessionsDialogNoResults: t("allstarDev.sessionsDialog.noResults"),
			sessionsDialogClose: t("allstarDev.sessionsDialog.close"),
			projectConfig: t("allstarDev.projectConfig", { returnObjects: true }) as AllstarProjectConfigLabels,
		},
		projectCards,
		projects: projectOptions,
		onOpenSession,
		onStartNewSession,
		onOpenExistingProject,
		onOpenAllSessions,
		onCloseSessions,
		sessionsDialog,
		onRevealProject,
		onRenameSession,
		onRevealSession,
		onDeleteSession,
		onRemoveFromBoard,
		projectConfig,
		onConfigureProject: projectConfig.openForProject,
	};
}
