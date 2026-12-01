// Modified by The Open Forge contributors.
// @vitest-environment jsdom

import { backgroundTasksBySessionAtom, type BackgroundTask } from "@shared/store/atoms";
import { cleanup, renderHook } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActivityPanelContextProvider } from "../registry/context";
import { useBackgroundTasksTabPanelModel } from "./useBackgroundTasksTabPanelModel";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const killBackgroundTask = vi.fn();

function task(startedAt: number): BackgroundTask {
	return {
		id: "b1",
		command: "sleep 30 &",
		cwd: "/workspace",
		status: "running",
		outputFile: "/tmp/b1.log",
		exitCode: undefined,
		startedAt,
		tail: "",
	};
}

function installWindowVetta(): void {
	Object.assign(window, {
		vetta: {
			session: {
				killBackgroundTask: (...args: unknown[]) => killBackgroundTask(...args),
				clearFinishedBackgroundTasks: vi.fn(),
				clearFinishedMcpTasks: vi.fn(),
				cancelMcpTask: vi.fn(),
				interruptSubagent: vi.fn(),
			},
		},
	});
}

function wrapperFor(store: ReturnType<typeof createStore>) {
	return ({ children }: { children: ReactNode }) => (
		<Provider store={store}>
			<ActivityPanelContextProvider
				value={{
					workspace: { id: "workspace", cwd: null, runtimeIds: ["runtime-a", "runtime-b"] },
					knowledgeHistory: false,
				}}
			>
				{children}
			</ActivityPanelContextProvider>
		</Provider>
	);
}

describe("useBackgroundTasksTabPanelModel", () => {
	afterEach(() => {
		cleanup();
		killBackgroundTask.mockReset();
	});

	it("routes duplicate bash task ids back to their owning runtime", () => {
		installWindowVetta();
		const store = createStore();
		store.set(
			backgroundTasksBySessionAtom,
			new Map([
				["runtime-a", [task(1)]],
				["runtime-b", [task(2)]],
			]),
		);
		const view = renderHook(() => useBackgroundTasksTabPanelModel(), { wrapper: wrapperFor(store) });
		const runtimeAAction = JSON.stringify(["runtime-a", "b1"]);
		const runtimeBAction = JSON.stringify(["runtime-b", "b1"]);

		expect(view.result.current.items.map((item) => item.actionId)).toEqual(
			expect.arrayContaining([runtimeAAction, runtimeBAction]),
		);
		view.result.current.onStop(runtimeAAction, "bash");
		view.result.current.onStop(runtimeBAction, "bash");

		expect(killBackgroundTask.mock.calls).toEqual([
			["runtime-a", "b1"],
			["runtime-b", "b1"],
		]);
	});
});
