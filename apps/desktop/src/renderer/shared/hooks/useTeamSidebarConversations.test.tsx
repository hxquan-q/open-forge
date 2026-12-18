// @vitest-environment jsdom
// Modified by The Open Forge contributors.

import { notifyTeamSessionsChanged } from "@shared/agent-teams/team-session-events";
import { act, renderHook, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vitest";
import { useTeamSidebarConversations } from "./useTeamSidebarConversations";

function stubSidebarConversations(list: () => Promise<unknown[]>): void {
	Object.defineProperty(window, "vetta", {
		configurable: true,
		value: { agentTeams: { listSidebarConversations: list } },
	});
}

describe("useTeamSidebarConversations", () => {
	it("keeps the loaded list on screen while team sessions refresh", async () => {
		let titles = ["first"];
		const list = vi.fn(async () => titles.map((title) => ({ id: title, title })));
		stubSidebarConversations(list);
		const loadingHistory: boolean[] = [];
		const { result } = renderHook(() => {
			const state = useTeamSidebarConversations(["/project"]);
			loadingHistory.push(state.loading);
			return state;
		});

		await waitFor(() => expect(result.current.loading).toBe(false));
		expect(result.current.conversations).toHaveLength(1);
		loadingHistory.length = 0;

		titles = ["first", "second"];
		act(() => notifyTeamSessionsChanged("team-1"));
		await waitFor(() => expect(result.current.conversations).toHaveLength(2));

		expect(list).toHaveBeenCalledTimes(2);
		expect(loadingHistory).not.toContain(true);
	});

	it("stops showing the loading state when the first load fails", async () => {
		stubSidebarConversations(vi.fn(async () => Promise.reject(new Error("ipc down"))));
		const { result } = renderHook(() => useTeamSidebarConversations(["/project"]));

		await waitFor(() => expect(result.current.loading).toBe(false));
		expect(result.current.conversations).toEqual([]);
	});

	it("StrictMode 挂载与项目名单回填只拉取一次，运行中名单变化才刷新", async () => {
		const list = vi.fn(async () => [{ id: "a", title: "A" }]);
		stubSidebarConversations(list);
		const { result, rerender } = renderHook(({ paths }: { paths: string[] }) => useTeamSidebarConversations(paths), {
			initialProps: { paths: [] as string[] },
			wrapper: ({ children }) => <StrictMode>{children}</StrictMode>,
		});

		await waitFor(() => expect(result.current.loading).toBe(false));
		expect(list).toHaveBeenCalledTimes(1);

		// 项目册回填：首次空名单 -> 实际名单不重复拉取。
		rerender({ paths: ["/proj/a"] });
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(list).toHaveBeenCalledTimes(1);
		expect(result.current.conversations).toHaveLength(1);

		// 运行中项目名单真正变化才刷新投影。
		rerender({ paths: ["/proj/a", "/proj/b"] });
		await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
	});
});
