// Modified by The Open Forge contributors.
import { isSubPath } from "@shared/lib/utils";
import {
	activeSessionAtom,
	defaultConversationCwdAtom,
	defaultImConversationCwdAtom,
	projectsAtom,
	recentSessionVisitsAtom,
	type SessionExecutionMode,
	type SessionInfo,
	sessionsMapAtom,
} from "@shared/store/atoms";
import { useNavigate } from "@tanstack/react-router";
import { useStore } from "jotai";
import { useCallback, useEffect, useRef } from "react";
import { openSessionResult } from "../lib/open-session-result";
import { pickPreviousSession } from "../lib/previous-session";
import { findSidebarSessions, sidebarSessionToSearchResult } from "../lib/sidebar-sessions";

export interface UseSwitchToPreviousSessionArgs {
	readonly onOpenSession: (cwd: string, sessionPath?: string, executionMode?: SessionExecutionMode) => Promise<void>;
}

/**
 * 返回「回到上一个会话」的动作。优先同步读侧栏内存并立刻打开；重启后未展开的项目会话
 * 不在内存里，则按最近记录携带的 cwd 只重载对应项目。返回是否真的接受了切换请求。
 */
export function useSwitchToPreviousSession({
	onOpenSession,
}: UseSwitchToPreviousSessionArgs): (currentPath: string | null) => boolean {
	const store = useStore();
	const navigate = useNavigate();
	const lookupGenerationRef = useRef(0);
	useEffect(
		() => () => {
			lookupGenerationRef.current += 1;
		},
		[],
	);
	return useCallback(
		(currentPath: string | null) => {
			const visits = store.get(recentSessionVisitsAtom);
			const recentPaths = visits.map((visit) => visit.path);
			const candidates = visits.filter((visit) => visit.path !== currentPath);
			if (candidates.length === 0) return false;
			const context = {
				sessionsByBucket: store.get(sessionsMapAtom),
				projects: store.get(projectsAtom),
				defaultConversationCwd: store.get(defaultConversationCwdAtom),
				imConversationCwd: store.get(defaultImConversationCwdAtom),
			};
			const sidebar = findSidebarSessions(recentPaths, context);
			const target = pickPreviousSession(recentPaths, currentPath, (path) => sidebar.get(path));
			const missing = candidates.filter((visit) => !sidebar.has(visit.path));
			// 升级前的持久化记录没有 cwd，无法精确重载；把它们当作不可用候选跳过，
			// 否则一条旧记录会永久挡住后面已经加载、可以立即打开的会话。
			const resolvableMissing = missing.filter((visit) => visit.cwd);
			const targetIndex = target ? recentPaths.indexOf(target.session.path) : -1;
			const missingBeforeTarget = resolvableMissing.some(
				(visit) => targetIndex < 0 || recentPaths.indexOf(visit.path) < targetIndex,
			);
			if (target && !missingBeforeTarget) return openSessionResult(target, { navigate, store, onOpenSession });

			const lookupCwd = (cwd: string): string => {
				const samePath = (left: string, right: string) => isSubPath(left, right) && isSubPath(right, left);
				// 普通项目即使嵌在批量目录里也按自身 cwd 精确列出；只有任务子目录这类未登记 cwd
				// 才回落到包含它的最深层批量项目根，避免把普通项目或项目内子目录错误归并。
				if (context.projects.some((project) => samePath(cwd, project.cwd))) return cwd;
				const batchRoots = context.projects
					.filter((project) => project.type === "batch" && isSubPath(cwd, project.cwd))
					.map((project) => project.cwd)
					.sort((left, right) => right.length - left.length);
				return batchRoots[0] ?? cwd;
			};
			const cwds = [...new Set(resolvableMissing.flatMap((visit) => (visit.cwd ? [lookupCwd(visit.cwd)] : [])))];
			if (cwds.length === 0) return false;
			const generation = ++lookupGenerationRef.current;
			const activePathAtPress = store.get(activeSessionAtom)?.sessionPath ?? null;
			const missingPaths = new Set(resolvableMissing.map((visit) => visit.path));
			void Promise.all(
				cwds.map(async (cwd) => ({
					cwd,
					sessions: await window.vetta.session.listSessions(cwd).catch(() => [] as readonly SessionInfo[]),
				})),
			).then((groups) => {
				if (generation !== lookupGenerationRef.current) return;
				// 精确列表返回前用户可能已经自己切走；过期结果不能再次抢会话。
				if ((store.get(activeSessionAtom)?.sessionPath ?? null) !== activePathAtPress) return;
				const loaded = new Map(
					groups.flatMap((group) =>
						group.sessions.flatMap((session) =>
							missingPaths.has(session.path)
								? [[session.path, sidebarSessionToSearchResult(group.cwd, session, context)] as const]
								: [],
						),
					),
				);
				const resolved = pickPreviousSession(
					recentPaths,
					currentPath,
					(path) => loaded.get(path) ?? sidebar.get(path),
				);
				if (resolved) openSessionResult(resolved, { navigate, store, onOpenSession });
			});
			return true;
		},
		[store, navigate, onOpenSession],
	);
}
