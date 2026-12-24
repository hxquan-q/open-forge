// Copyright The Open Forge contributors.
import {
	CODING_AGENT_BROWSER_TAB_FUNCTION,
	type CodingAgentBrowserTabFunctionRequest,
} from "@vetta/coding-agent/function-extensions";
import type { RuntimeHost, SessionConfig } from "@vetta/runtime-core";
import type {
	SessionExtensionFunctionSource,
	SessionExtensionFunctionToken,
} from "@vetta/runtime-core/session-extensions";
import { describe, expect, it, vi } from "vitest";
import {
	invokeDesktopBrowserTab,
	resetDesktopBrowserTabHostForTests,
} from "../browser-automation/in-app-browser-tab-host.js";
import {
	InAppBrowserSessionController,
	type InAppBrowserWebContents,
} from "../browser-automation/webview-session-controller.js";
import { resolveDesktopSessionConfig } from "../conversations/resolve-session-config.js";
import type { TeamCollaborationStore } from "./team-collaboration-store.js";
import { createTeamCoordinationFunctionSource } from "./team-coordination-function-source.js";
import { TeamRuntimeManager } from "./team-runtime-manager.js";
import type { TeamSessionStateRepository } from "./team-session-state-repository.js";

vi.mock("../conversations/resolve-session-config.js", () => ({
	resolveDesktopSessionConfig: vi.fn(async (config: SessionConfig) => ({ config })),
}));
vi.mock("../logger.js", () => ({
	getAppLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

const SIGNAL = new AbortController().signal;

function runtimeStub(): RuntimeHost {
	let created = 0;
	return {
		getSessionPath: (sessionId: string) => `C:/sessions/${sessionId}.jsonl`,
		createSession: vi.fn(async (config: SessionConfig) => {
			const sessionId = config.sessionId ?? `coord-${++created}`;
			return { sessionId };
		}),
	} as unknown as RuntimeHost;
}

function browserContents(): InAppBrowserWebContents {
	return {
		id: 5,
		isDestroyed: () => false,
		getURL: () => "https://example.com/start",
		getTitle: () => "Start",
		executeJavaScript: async () => ({ nodes: [], truncated: false }),
		capturePage: async () => {
			throw new Error("not used");
		},
		loadURL: async () => undefined,
	};
}

/**
 * 团队协调（队长）会话的 browser_tab 真实请求链：TeamRuntimeManager 创建协调 Runtime 时
 * 下发的 sessionExtensionFunctions → 函数源补 workspaceId → 桌面 browser_tab 宿主命中
 * UI 按团队 workspaceId 挂载的 WebView。未选项目（agent-team:... 会话工作空间）与
 * 选项目（项目路径即 workspaceId）两种都必须成功；旧实现协调会话未注入 workspaceId，
 * 请求只能按 cwd 落到一个不存在的 WebView（no_browser_session）。
 */
describe("团队协调会话 browser_tab 工作空间寻址", () => {
	for (const workspaceId of ["agent-team:team-1:session:session-1", "D:/projects/demo"]) {
		it(`workspace=${workspaceId} 下 navigate 与 snapshot 命中团队工作空间的 WebView`, async () => {
			resetDesktopBrowserTabHostForTests();
			vi.clearAllMocks();
			const controller = new InAppBrowserSessionController(
				() => undefined,
				async () => [{ path: "C:/tmp/shot.png", width: 100, height: 60 }],
			);
			controller.attachWebContents(workspaceId, browserContents());

			const received: CodingAgentBrowserTabFunctionRequest[] = [];
			const base: SessionExtensionFunctionSource = {
				has: () => true,
				async invoke<Input, Output>(
					token: SessionExtensionFunctionToken<Input, Output>,
					input: Input,
					signal?: AbortSignal,
				): Promise<Output> {
					if (token.id !== CODING_AGENT_BROWSER_TAB_FUNCTION.id) throw new Error("unexpected token");
					const request = input as CodingAgentBrowserTabFunctionRequest;
					received.push(request);
					const result = await invokeDesktopBrowserTab(request, signal ?? SIGNAL, {
						// 旧宿主解析：显式 workspaceId 优先，否则按会话 cwd。团队未选项目时 cwd 与
						// workspaceId 不同，正是缺省路径失败的原因。
						resolveWorkspaceId: (_sessionId, requested) => requested?.trim() || "C:/team/session/cwd",
						controller,
					});
					return result as Output;
				},
			};

			const runtime = runtimeStub();
			const manager = new TeamRuntimeManager({
				runtime: () => runtime,
				createTeamToolRegistrations: () => [],
				sessionState: { persist: vi.fn(async () => undefined) } as unknown as TeamSessionStateRepository,
				collaborationStore: {} as unknown as TeamCollaborationStore,
				coordinationSessionExtensionFunctions: (teamSessionId) =>
					createTeamCoordinationFunctionSource(base, () =>
						teamSessionId === "team-session-1" ? workspaceId : undefined,
					),
			});
			await manager.createCoordinationRuntime("C:/team/session/cwd", undefined, "team-session-1", "full-access");
			const config = vi.mocked(resolveDesktopSessionConfig).mock.calls[0]?.[0];
			const functions = config?.sessionExtensionFunctions;
			expect(functions).toBeDefined();

			const navigate = await functions!.invoke(
				CODING_AGENT_BROWSER_TAB_FUNCTION,
				{
					sessionId: "coord-1",
					turnId: "turn-1",
					input: { action: "navigate", url: "https://example.com/form" },
				},
				SIGNAL,
			);
			expect(navigate).toMatchObject({ ok: true, action: "navigate", pageUrl: "https://example.com/form" });

			const snapshot = await functions!.invoke(
				CODING_AGENT_BROWSER_TAB_FUNCTION,
				{ sessionId: "coord-1", turnId: "turn-1", input: { action: "snapshot" } },
				SIGNAL,
			);
			expect(snapshot).toMatchObject({ ok: true, action: "snapshot" });

			expect(received).toHaveLength(2);
			for (const request of received) expect(request.workspaceId).toBe(workspaceId);
		});
	}

	it("对照：不带 workspaceId 的旧请求路径在团队未选项目工作空间下返回 no_browser_session", async () => {
		resetDesktopBrowserTabHostForTests();
		const controller = new InAppBrowserSessionController(() => undefined);
		controller.attachWebContents("agent-team:team-1:session:session-1", browserContents());
		const result = await invokeDesktopBrowserTab(
			{ sessionId: "coord-1", turnId: "turn-1", input: { action: "snapshot" } },
			SIGNAL,
			{ resolveWorkspaceId: () => "C:/team/session/cwd", controller },
		);
		expect(result).toMatchObject({ ok: false, code: "no_browser_session", action: "snapshot" });
	});
});
