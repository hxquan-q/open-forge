// Modified by The Open Forge contributors.
// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { getDefaultStore } from "jotai";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));

import {
	activeSessionAtom,
	type ActiveSession,
	projectsAtom,
	recordRecentSessionVisitAtom,
	recentSessionVisitsAtom,
	type SessionInfo,
	sessionsMapAtom,
} from "@shared/store/atoms";
import { useSwitchToPreviousSession } from "./useSwitchToPreviousSession";

const store = getDefaultStore();
const PROJECT = "/w/proj";

function session(path: string): SessionInfo {
	return { id: path, path, cwd: PROJECT, name: path, firstMessage: "", modifiedAt: 1 };
}

/**
 * 宿主的会话打开实现是外部边界：这里模拟它的可见结果——会话成为当前会话，并像根布局那样记一次最近打开。
 */
function render() {
	const state = { current: null as string | null };
	const onOpenSession = async (cwd: string, sessionPath?: string) => {
		state.current = sessionPath ?? null;
		if (sessionPath) {
			store.set(activeSessionAtom, { runtimeId: sessionPath, sessionPath, cwd } as ActiveSession);
			store.set(recordRecentSessionVisitAtom, sessionPath, cwd);
		}
	};
	const { result } = renderHook(() => useSwitchToPreviousSession({ onOpenSession }));
	const press = (currentPath: string | null = state.current) => {
		store.set(
			activeSessionAtom,
			currentPath ? ({ runtimeId: currentPath, sessionPath: currentPath, cwd: PROJECT } as ActiveSession) : null,
		);
		let switched = false;
		act(() => {
			switched = result.current(currentPath);
		});
		return switched;
	};
	return { state, press, result };
}

beforeEach(() => {
	store.set(projectsAtom, [{ cwd: PROJECT, name: "proj", sessionCount: 3, type: "normal" }]);
	store.set(sessionsMapAtom, new Map([[PROJECT, [session("/s/a"), session("/s/b"), session("/s/c")]]]));
	store.set(recentSessionVisitsAtom, []);
	store.set(recordRecentSessionVisitAtom, "/s/c", PROJECT);
	store.set(recordRecentSessionVisitAtom, "/s/b", PROJECT);
	store.set(recordRecentSessionVisitAtom, "/s/a", PROJECT);
});

it("pressing Ctrl+Tab goes to the previous session and pressing again comes back", () => {
	const { state, press } = render();
	state.current = "/s/a";
	expect(press()).toBe(true);
	expect(state.current).toBe("/s/b");
	expect(press()).toBe(true);
	expect(state.current).toBe("/s/a");
	expect(press()).toBe(true);
	expect(state.current).toBe("/s/b");
});

it("from a page without an open session it returns to the last one", () => {
	const { state, press } = render();
	expect(press(null)).toBe(true);
	expect(state.current).toBe("/s/a");
});

it("does nothing when there is no other session", () => {
	store.set(recentSessionVisitsAtom, [{ path: "/s/a", openedAt: 1 }]);
	const { state, press } = render();
	state.current = "/s/a";
	expect(press()).toBe(false);
	expect(state.current).toBe("/s/a");
});

it("falls back to the recorded project for recent sessions not loaded after restart", async () => {
	store.set(sessionsMapAtom, new Map([[PROJECT, [session("/s/c")]]]));
	const listSessions = vi.fn(async (_cwd: string) => [session("/s/a")]);
	Object.defineProperty(window, "vetta", {
		configurable: true,
		value: { session: { listSessions } },
	});
	const { state, press } = render();
	state.current = "/s/b";

	expect(press()).toBe(true);
	await act(async () => {
		await Promise.resolve();
		await Promise.resolve();
	});
	expect(listSessions.mock.calls[0]?.[0]).toBe(PROJECT);
	expect(state.current).toBe("/s/a");
});

it("ignores a stale project reload after a newer shortcut press", async () => {
	store.set(sessionsMapAtom, new Map());
	let resolveFirst!: (sessions: ReturnType<typeof session>[]) => void;
	let resolveSecond!: (sessions: ReturnType<typeof session>[]) => void;
	const first = new Promise<ReturnType<typeof session>[]>((resolve) => {
		resolveFirst = resolve;
	});
	const second = new Promise<ReturnType<typeof session>[]>((resolve) => {
		resolveSecond = resolve;
	});
	const listSessions = vi.fn().mockImplementationOnce(() => first).mockImplementationOnce(() => second);
	Object.defineProperty(window, "vetta", {
		configurable: true,
		value: { session: { listSessions } },
	});
	const { state, press } = render();
	state.current = "/s/b";

	expect(press()).toBe(true);
	expect(press()).toBe(true);
	resolveFirst([session("/s/a")]);
	await act(async () => {
		await first;
		await Promise.resolve();
	});
	expect(state.current).toBe("/s/b");
	resolveSecond([session("/s/a")]);
	await act(async () => {
		await second;
		await Promise.resolve();
	});
	expect(state.current).toBe("/s/a");
});

it("a legacy visit without cwd does not block an older loaded session", () => {
	store.set(recentSessionVisitsAtom, [
		{ path: "/s/legacy", openedAt: 4 },
		{ path: "/s/c", openedAt: 3, cwd: PROJECT },
		{ path: "/s/b", openedAt: 2, cwd: PROJECT },
		{ path: "/s/a", openedAt: 1, cwd: PROJECT },
	]);
	const { state, press } = render();
	state.current = "/s/a";

	expect(press()).toBe(true);
	expect(state.current).toBe("/s/c");
});

it("looks up batch task sessions from their batch project root", async () => {
	const batchProject = "/w/batch";
	store.set(projectsAtom, [{ cwd: batchProject, name: "batch", sessionCount: 1, type: "batch" }]);
	store.set(sessionsMapAtom, new Map());
	store.set(recentSessionVisitsAtom, [
		{ path: "/s/b", openedAt: 2, cwd: `${batchProject}/task-1` },
		{ path: "/s/a", openedAt: 1, cwd: `${batchProject}/task-1` },
	]);
	const listSessions = vi.fn(async (_cwd: string) => [{ ...session("/s/a"), cwd: `${batchProject}/task-1` }]);
	Object.defineProperty(window, "vetta", {
		configurable: true,
		value: { session: { listSessions } },
	});
	const { state, press } = render();
	state.current = "/s/b";

	expect(press()).toBe(true);
	await act(async () => {
		await Promise.resolve();
		await Promise.resolve();
	});
	expect(listSessions.mock.calls[0]?.[0]).toBe(batchProject);
	expect(state.current).toBe("/s/a");
});

it("keeps an async result when a background session stays unchanged outside chat", async () => {
	store.set(sessionsMapAtom, new Map([[PROJECT, [session("/s/c")]]]));
	const listSessions = vi.fn(async (_cwd: string) => [session("/s/a")]);
	Object.defineProperty(window, "vetta", {
		configurable: true,
		value: { session: { listSessions } },
	});
	const { state, result } = render();
	store.set(activeSessionAtom, { runtimeId: "assistant", sessionPath: "/s/assistant", cwd: PROJECT } as ActiveSession);
	let switched = false;

	act(() => {
		switched = result.current(null);
	});
	expect(switched).toBe(true);
	await act(async () => {
		await Promise.resolve();
		await Promise.resolve();
	});
	expect(state.current).toBe("/s/a");
});

it("keeps a normal project nested inside a batch directory on its own root", async () => {
	const batchProject = "/w/batch";
	const nestedProject = "/w/batch/normal";
	store.set(projectsAtom, [
		{ cwd: batchProject, name: "batch", sessionCount: 1, type: "batch" },
		{ cwd: nestedProject, name: "nested", sessionCount: 1, type: "normal" },
	]);
	store.set(sessionsMapAtom, new Map());
	store.set(recentSessionVisitsAtom, [
		{ path: "/s/b", openedAt: 2, cwd: nestedProject },
		{ path: "/s/a", openedAt: 1, cwd: nestedProject },
	]);
	const listSessions = vi.fn(async (_cwd: string) => [{ ...session("/s/a"), cwd: nestedProject }]);
	Object.defineProperty(window, "vetta", {
		configurable: true,
		value: { session: { listSessions } },
	});
	const { state, press } = render();
	state.current = "/s/b";

	expect(press()).toBe(true);
	await act(async () => {
		await Promise.resolve();
		await Promise.resolve();
	});
	expect(listSessions.mock.calls[0]?.[0]).toBe(nestedProject);
	expect(state.current).toBe("/s/a");
});
