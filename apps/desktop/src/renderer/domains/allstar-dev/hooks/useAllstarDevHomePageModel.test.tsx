// Modified by The Open Forge contributors.
// @vitest-environment jsdom
/**
 * 版块首页 model 的团队会话并入合同（BUG-0187）：团队会话按 cwd 并入项目卡片、
 * 与普通 coding 会话混排；work 会话仍被过滤；团队条目点击分派团队路由而不是
 * openProjectSession。旧实现完全不消费团队侧栏投影——「卡片含团队会话」必红。
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { getDefaultStore } from "jotai";
import { StrictMode } from "react";
import { beforeEach, expect, it, vi } from "vitest";

const navigate = vi.hoisted(() => vi.fn(async () => undefined));
const loadSessions = vi.hoisted(() => vi.fn(async (_cwd: string): Promise<void> => undefined));

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@shared/app-shell/session-open-context", () => ({ useOpenProjectSession: vi.fn(async () => undefined) }));
vi.mock("@domains/project/hooks/useProjects", () => ({ useProjectActions: () => ({ loadSessions }) }));

import { projectsInitializedAtom, sessionsMapAtom, showToast } from "@shared/store/atoms";
import { TEAM_SESSIONS_CHANGED_EVENT } from "@shared/agent-teams/team-session-events";
import { useAllstarDevHomePageModel } from "./useAllstarDevHomePageModel";

vi.mock("@shared/store/atoms", async (importOriginal) => {
	const original = await importOriginal<typeof import("@shared/store/atoms")>();
	return { ...original, showToast: vi.fn() };
});

const store = getDefaultStore();

function stubWindow(
	teamConversations: readonly Record<string, unknown>[],
	allstarProjects: readonly { path: string; name?: string }[] = [{ path: "/proj/a", name: "A" }],
): void {
	Object.defineProperty(window, "vetta", {
		configurable: true,
		value: {
			project: { list: vi.fn(async () => ({ allstarProjects })) },
			agentTeams: { listSidebarConversations: vi.fn(async () => teamConversations) },
		},
	});
}

function teamConversation(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		kind: "agent-team",
		teamId: "team-1",
		teamSessionId: "ts-1",
		coordinationSessionPath: "C:/sessions/coord.jsonl",
		cwd: "/proj/a",
		memberAvatarUrls: [],
		sessionTitle: "团队彩排",
		createdAt: 1,
		updatedAt: 5,
		placement: { kind: "project", projectPath: "/proj/a" },
		...overrides,
	};
}

beforeEach(() => {
	navigate.mockClear();
	loadSessions.mockReset();
	loadSessions.mockImplementation(async () => undefined);
	vi.mocked(showToast).mockClear();
	store.set(projectsInitializedAtom, true);
	store.set(sessionsMapAtom, new Map());
	stubWindow([]);
});

it("StrictMode 下进入 /allstar 时项目册、团队会话与会话列表各只拉取一次", async () => {
	// 第二次及之后的响应都返回可辨识的“重复”数据：若发生重复请求，最终卡片会体现后者。
	let projectCall = 0;
	const projectList = vi.fn(async () => ({
		allstarProjects:
			projectCall++ === 0
				? [{ path: "/proj/a", name: "A" }]
				: [{ path: "/proj/duplicate", name: "重复拉取" }],
	}));
	let teamCall = 0;
	const listSidebar = vi.fn(async () => [
		teamConversation({ sessionTitle: teamCall++ === 0 ? "团队彩排" : "重复拉取" }),
	]);
	let sessionCall = 0;
	loadSessions.mockImplementation(async (cwd: string) => {
		sessionCall += 1;
		store.set(
			sessionsMapAtom,
			new Map([
				[
					cwd,
					[
						{
							id: `s${sessionCall}`,
							path: `/proj/a/s${sessionCall}.jsonl`,
							cwd,
							firstMessage: "coding 会话",
							modifiedAt: 3,
							agentMode: "coding" as const,
						},
					],
				],
			]),
		);
	});
	Object.defineProperty(window, "vetta", {
		configurable: true,
		value: { project: { list: projectList }, agentTeams: { listSidebarConversations: listSidebar } },
	});
	const { result } = renderHook(() => useAllstarDevHomePageModel(), {
		wrapper: ({ children }) => <StrictMode>{children}</StrictMode>,
	});

	await waitFor(() => expect(result.current.loading).toBe(false));
	expect(result.current.projectCards.map((card) => card.cwd)).toEqual(["/proj/a"]);
	const card = result.current.projectCards.find((candidate) => candidate.cwd === "/proj/a");
	expect(card?.sessions.filter((session) => session.kind === "team").map((session) => session.title)).toEqual([
		"团队彩排",
	]);
	expect(card?.sessions.filter((session) => session.kind === "chat").map((session) => session.path)).toEqual([
		"/proj/a/s1.jsonl",
	]);
});

it("首页加载态覆盖项目册、团队会话与会话列表，全部就绪后才结束", async () => {
	let resolveProjects: (value: { allstarProjects: { path: string; name?: string }[] }) => void = () => undefined;
	let resolveTeam: (value: Record<string, unknown>[]) => void = () => undefined;
	let resolveSessions: () => void = () => undefined;
	let sessionsRequested = false;
	const projectList = vi.fn(
		() =>
			new Promise<{ allstarProjects: { path: string; name?: string }[] }>((resolve) => {
				resolveProjects = resolve;
			}),
	);
	const listSidebar = vi.fn(
		() =>
			new Promise<Record<string, unknown>[]>((resolve) => {
				resolveTeam = resolve;
			}),
	);
	loadSessions.mockImplementationOnce(() => {
		sessionsRequested = true;
		return new Promise<void>((resolve) => {
			resolveSessions = resolve;
		});
	});
	Object.defineProperty(window, "vetta", {
		configurable: true,
		value: { project: { list: projectList }, agentTeams: { listSidebarConversations: listSidebar } },
	});
	const { result } = renderHook(() => useAllstarDevHomePageModel());
	expect(result.current.loading).toBe(true);

	await act(async () => {
		resolveProjects({ allstarProjects: [{ path: "/proj/a", name: "A" }] });
	});
	await waitFor(() => expect(sessionsRequested).toBe(true));
	expect(result.current.loading).toBe(true);

	await act(async () => {
		resolveTeam([teamConversation()]);
	});
	expect(result.current.loading).toBe(true);

	await act(async () => {
		resolveSessions();
	});
	await waitFor(() => expect(result.current.loading).toBe(false));
	expect(result.current.projectCards[0]?.cwd).toBe("/proj/a");
});

it("团队会话按 cwd 并入项目卡片，与普通 coding 会话混排", async () => {
	stubWindow([teamConversation()]);
	store.set(
		sessionsMapAtom,
		new Map([
			[
				"/proj/a",
				[
					{
						id: "s1",
						path: "/proj/a/s1.jsonl",
						cwd: "/proj/a",
						firstMessage: "普通 coding 会话",
						modifiedAt: 3,
						agentMode: "coding",
					},
					{
						id: "s2",
						path: "/proj/a/s2.jsonl",
						cwd: "/proj/a",
						firstMessage: "work 会话不得出现",
						modifiedAt: 9,
						agentMode: "work",
					},
				],
			],
		]),
	);

	const { result } = renderHook(() => useAllstarDevHomePageModel());
	await waitFor(() => {
		const card = result.current.projectCards.find((candidate) => candidate.cwd === "/proj/a");
		expect(card).toBeDefined();
		expect(card?.totalSessions).toBe(2);
		expect(card?.sessions.map((session) => session.kind)).toEqual(["team", "chat"]);
	});
	const teamRow = result.current.projectCards[0]?.sessions.find((session) => session.kind === "team");
	expect(teamRow).toMatchObject({ teamId: "team-1", teamSessionId: "ts-1", title: "团队彩排" });
});

it("团队条目点击分派团队路由，不走 openProjectSession 的 JSONL 打开链路", async () => {
	stubWindow([teamConversation()]);
	const { result } = renderHook(() => useAllstarDevHomePageModel());
	await waitFor(() => {
		expect(result.current.projectCards[0]?.sessions.some((session) => session.kind === "team")).toBe(true);
	});

	const teamRow = result.current.projectCards[0]?.sessions.find((session) => session.kind === "team");
	expect(teamRow).toBeDefined();
	act(() => {
		result.current.onOpenSession("/proj/a", teamRow!);
	});
	expect(navigate).toHaveBeenCalledWith({
		to: "/agent-teams/$teamId/sessions/$sessionId",
		params: { teamId: "team-1", sessionId: "ts-1" },
	});
});

it("团队会话落在未登记项目 cwd 下时按 cwd 自成卡片（不依赖 placement 归组）", async () => {
	stubWindow([teamConversation({ cwd: "/proj/b", placement: { kind: "default" } })]);
	const { result } = renderHook(() => useAllstarDevHomePageModel());
	await waitFor(() => {
		expect(result.current.projectCards.some((card) => card.cwd === "/proj/b")).toBe(true);
	});
});

it("onOpenAllSessions/onCloseSessions 维护全部会话弹窗状态 { open, cwd }", async () => {
	stubWindow([]);
	const { result } = renderHook(() => useAllstarDevHomePageModel());
	await waitFor(() => {
		expect(result.current.projectCards.some((card) => card.cwd === "/proj/a")).toBe(true);
	});

	act(() => {
		result.current.onOpenAllSessions("/proj/a");
	});
	expect(result.current.sessionsDialog).toEqual({ open: true, cwd: "/proj/a" });

	act(() => {
		result.current.onCloseSessions();
	});
	expect(result.current.sessionsDialog).toEqual({ open: false, cwd: null });
});

it("数据文件缺失的团队会话并入卡片时携带 dataFileMissing 标记（BUG-0195）", async () => {
	stubWindow([teamConversation({ dataFileMissing: true })]);
	const { result } = renderHook(() => useAllstarDevHomePageModel());
	await waitFor(() => {
		const teamRow = result.current.projectCards[0]?.sessions.find((session) => session.kind === "team");
		expect(teamRow).toMatchObject({ teamSessionId: "ts-1", dataFileMissing: true });
	});
});

async function renderWithTeamRow() {
	const { result } = renderHook(() => useAllstarDevHomePageModel());
	await waitFor(() => {
		expect(result.current.projectCards[0]?.sessions.some((session) => session.kind === "team")).toBe(true);
	});
	const teamRow = result.current.projectCards[0]?.sessions.find((session) => session.kind === "team");
	if (!teamRow) throw new Error("team session row is missing");
	return { result, teamRow };
}

function stubRenameSession(implementation: (reference: unknown, name: string) => Promise<unknown>): void {
	const agentTeams = window.vetta.agentTeams as unknown as {
		renameSession: (reference: unknown, name: string) => Promise<unknown>;
	};
	agentTeams.renameSession = implementation;
}

it("团队改名失败按锚点归类：数据文件缺失落到「只能删除」文案（BUG-0195）", async () => {
	stubWindow([teamConversation()]);
	stubRenameSession(async () => {
		throw new Error("Team session data file is missing: C:/sessions/coord.jsonl");
	});
	const { result, teamRow } = await renderWithTeamRow();

	act(() => {
		result.current.onRenameSession("/proj/a", teamRow, "新名字");
	});

	await waitFor(() => {
		expect(showToast).toHaveBeenCalledWith(
			expect.objectContaining({ variant: "error", message: "allstarDev.home.sessions.renameFailedDataMissing" }),
		);
	});
});

it("团队改名普通失败维持「稍后重试」文案；成功后派发列表刷新事件", async () => {
	stubWindow([teamConversation()]);
	const renameSession = vi.fn(async () => undefined);
	stubRenameSession(renameSession);
	const dispatch = vi.spyOn(window, "dispatchEvent");
	const { result, teamRow } = await renderWithTeamRow();

	act(() => {
		result.current.onRenameSession("/proj/a", teamRow, "新名字");
	});
	await waitFor(() => {
		const names = dispatch.mock.calls.map(([event]) => (event as Event).type);
		expect(names).toContain(TEAM_SESSIONS_CHANGED_EVENT);
	});
	expect(showToast).not.toHaveBeenCalled();

	renameSession.mockRejectedValueOnce(new Error("boom"));
	dispatch.mockClear();
	act(() => {
		result.current.onRenameSession("/proj/a", { ...teamRow, title: "另一个名字" }, "更新的名字");
	});
	await waitFor(() => {
		expect(showToast).toHaveBeenCalledWith(
			expect.objectContaining({ variant: "error", message: "allstarDev.home.sessions.renameFailed" }),
		);
	});
});
