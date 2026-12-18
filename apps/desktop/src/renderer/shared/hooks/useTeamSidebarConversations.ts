// Modified by The Open Forge contributors.
import { TEAM_CONFIGURATION_CHANGED_EVENT, TEAM_SESSIONS_CHANGED_EVENT } from "@shared/agent-teams/team-session-events";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DesktopTeamSidebarConversation } from "@/shared/sidebar-conversation";

/**
 * 挂载期并发调用（含 StrictMode 双调用）共享同一趟 IPC；事件与项目名单变化触发的刷新
 * 强制发新请求，避免复用配置变更前的旧快照。请求结束即释放。
 */
let inFlightSidebarConversations: Promise<readonly DesktopTeamSidebarConversation[]> | null = null;

function requestSidebarConversations(force: boolean): Promise<readonly DesktopTeamSidebarConversation[]> {
	if (!force && inFlightSidebarConversations) return inFlightSidebarConversations;
	const request = window.vetta.agentTeams.listSidebarConversations().finally(() => {
		if (inFlightSidebarConversations === request) inFlightSidebarConversations = null;
	});
	inFlightSidebarConversations = request;
	return request;
}

export function useTeamSidebarConversations(projectPaths: readonly string[]): {
	readonly conversations: readonly DesktopTeamSidebarConversation[];
	readonly loading: boolean;
} {
	const [conversations, setConversations] = useState<readonly DesktopTeamSidebarConversation[]>([]);
	const [loading, setLoading] = useState(true);
	const requestRevisionRef = useRef(0);
	const projectPathsKey = [...projectPaths].sort().join("\u0000");
	const previousProjectPathsKeyRef = useRef<string | null>(null);

	const load = useCallback((force = false) => {
		const requestRevision = ++requestRevisionRef.current;
		// loading 只代表首次加载：Team 发起会话期间会连续派发多次变更事件，
		// 刷新时若回到 loading，侧栏会整段换成骨架屏再换回，造成闪烁。
		void requestSidebarConversations(force)
			.then((next) => {
				if (requestRevisionRef.current === requestRevision) setConversations(next);
			})
			.catch(() => undefined)
			.finally(() => {
				if (requestRevisionRef.current === requestRevision) setLoading(false);
			});
	}, []);

	useEffect(() => {
		load();
		const refresh = () => load(true);
		window.addEventListener(TEAM_SESSIONS_CHANGED_EVENT, refresh);
		window.addEventListener(TEAM_CONFIGURATION_CHANGED_EVENT, refresh);
		return () => {
			requestRevisionRef.current += 1;
			window.removeEventListener(TEAM_SESSIONS_CHANGED_EVENT, refresh);
			window.removeEventListener(TEAM_CONFIGURATION_CHANGED_EVENT, refresh);
		};
	}, [load]);

	useEffect(() => {
		const previous = previousProjectPathsKeyRef.current;
		previousProjectPathsKeyRef.current = projectPathsKey;
		// 首次空名单到回填名单只是项目册加载完成：挂载请求已经读取主进程当前配置，
		// 再按 key 重拉一次只会造成首页/侧栏重复请求。运行中名单真正变化才刷新投影。
		if (previous === null || previous === "" || previous === projectPathsKey) return;
		load(true);
	}, [load, projectPathsKey]);

	return { conversations, loading };
}
