// Modified by The Open Forge contributors.
import {
	defaultConversationCwdAtom,
	defaultImConversationCwdAtom,
	projectsAtom,
	recentSessionVisitsAtom,
	type SessionExecutionMode,
	sessionsMapAtom,
} from "@shared/store/atoms";
import { useNavigate } from "@tanstack/react-router";
import { useStore } from "jotai";
import { useCallback, useEffect, useRef } from "react";
import type { DesktopSessionSearchResult } from "@/shared/session-search";
import { openSessionResult } from "../lib/open-session-result";
import { pickPreviousSession } from "../lib/previous-session";
import { findSidebarSessions } from "../lib/sidebar-sessions";

export interface UseSwitchToPreviousSessionArgs {
	readonly onOpenSession: (cwd: string, sessionPath?: string, executionMode?: SessionExecutionMode) => Promise<void>;
}

/**
 * 返回「回到上一个会话」的动作。优先同步读侧栏内存并立刻打开；重启后未展开的项目会话
 * 不在内存里，则按持久化路径做一次精确检索。返回是否真的接受了切换请求。
 */
export function useSwitchToPreviousSession({
	onOpenSession,
}: UseSwitchToPreviousSessionArgs): (currentPath: string | null) => boolean {
	const store = useStore();
	const navigate = useNavigate();
	const cancelSearchRef = useRef<(() => void) | null>(null);
	useEffect(() => () => cancelSearchRef.current?.(), []);
	return useCallback(
		(currentPath: string | null) => {
			const recentPaths = store.get(recentSessionVisitsAtom).map((visit) => visit.path);
			const candidates = recentPaths.filter((path) => path !== currentPath);
			if (candidates.length === 0) return false;
			const sidebar = findSidebarSessions(recentPaths, {
				sessionsByBucket: store.get(sessionsMapAtom),
				projects: store.get(projectsAtom),
				defaultConversationCwd: store.get(defaultConversationCwdAtom),
				imConversationCwd: store.get(defaultImConversationCwdAtom),
			});
			const target = pickPreviousSession(recentPaths, currentPath, (path) => sidebar.get(path));
			const missing = candidates.filter((path) => !sidebar.has(path));
			const targetIndex = target ? recentPaths.indexOf(target.session.path) : -1;
			const missingBeforeTarget = missing.some((path) => targetIndex < 0 || recentPaths.indexOf(path) < targetIndex);
			if (target && !missingBeforeTarget) return openSessionResult(target, { navigate, store, onOpenSession });
			if (missing.length === 0) return false;
			cancelSearchRef.current?.();
			const found = new Map<string, DesktopSessionSearchResult>();
			const finish = () => {
				cancelSearchRef.current = null;
				const resolved = pickPreviousSession(
					recentPaths,
					currentPath,
					(path) => found.get(path) ?? sidebar.get(path),
				);
				if (resolved) openSessionResult(resolved, { navigate, store, onOpenSession });
			};
			cancelSearchRef.current = window.vetta.session.searchSessions(
				{ query: "", limit: missing.length, activePaths: missing },
				(event) => {
					for (const result of event.results ?? []) found.set(result.session.path, result);
					if (event.done || event.error) finish();
				},
			);
			return true;
		},
		[store, navigate, onOpenSession],
	);
}
