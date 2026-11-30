// @vitest-environment jsdom
// Copyright The Open Forge contributors.
import enBatchTasks from "@/shared/i18n/locales/en/batch-tasks.json";
import zhBatchTasks from "@/shared/i18n/locales/zh/batch-tasks.json";
import type { BatchProject, BatchTask } from "@shared/store/atoms";
import { confirmDialogAtom } from "@shared/store/atoms";
import { act, render, renderHook, screen, within } from "@testing-library/react";
import { createInstance } from "i18next";
import { createStore, Provider } from "jotai";
import type { PropsWithChildren } from "react";
import { I18nextProvider, initReactI18next, useTranslation } from "react-i18next";
import { describe, expect, it, vi } from "vitest";
import { BatchQueueStatus } from "../components/BatchQueueStatus";
import { useBatchQueueStatusModel } from "./useBatchQueueStatusModel";

const batchActions = vi.hoisted(() => ({
	runTask: vi.fn(),
	retryTask: vi.fn(),
	stopTask: vi.fn(),
	batchStart: vi.fn(),
	batchStop: vi.fn(),
	batchReset: vi.fn(),
}));

vi.mock("../../batch-tasks/hooks/useBatchTasks", () => ({
	useBatchTasks: () => batchActions,
}));

function task(id: string, status: BatchTask["status"], overrides: Partial<BatchTask> = {}): BatchTask {
	return {
		id,
		name: `Task ${id}`,
		cwd: `/repo/${id}`,
		sourcePath: `/repo/${id}`,
		status,
		createdAt: 1,
		updatedAt: Date.now(),
		...overrides,
	};
}

function project(tasks: BatchTask[]): BatchProject {
	return {
		id: "project-1",
		name: "Project",
		prompt: "prompt",
		concurrency: 2,
		tasks,
		createdAt: 1,
		updatedAt: 1,
	};
}

async function renderModel(tasks: BatchTask[], language: "en" | "zh") {
	const i18n = createInstance();
	await i18n.use(initReactI18next).init({
		lng: language,
		fallbackLng: "en",
		resources: {
			en: { "batch-tasks": enBatchTasks },
			zh: { "batch-tasks": zhBatchTasks },
		},
		ns: ["batch-tasks"],
		interpolation: { escapeValue: false },
	});
	const store = createStore();
	const wrapper = ({ children }: PropsWithChildren): JSX.Element => (
		<Provider store={store}>
			<I18nextProvider i18n={i18n}>{children}</I18nextProvider>
		</Provider>
	);
	return {
		i18n,
		store,
		...renderHook(
			() => {
				const { t } = useTranslation("batch-tasks");
				return useBatchQueueStatusModel(project(tasks), t);
			},
			{ wrapper },
		),
	};
}


async function renderComponent(tasks: BatchTask[], language: "en" | "zh") {
	const i18n = createInstance();
	await i18n.use(initReactI18next).init({
		lng: language,
		fallbackLng: "en",
		resources: {
			en: { "batch-tasks": enBatchTasks },
			zh: { "batch-tasks": zhBatchTasks },
		},
		ns: ["batch-tasks"],
		interpolation: { escapeValue: false },
	});
	const store = createStore();
	render(
		<Provider store={store}>
			<I18nextProvider i18n={i18n}>
				<BatchQueueStatus project={project(tasks)} />
			</I18nextProvider>
		</Provider>,
	);
	return { i18n };
}

const mixedTasks = [
	task("running", "running", { sessionId: "s-running", sessionPath: "/sessions/running.jsonl" }),
	task("completed", "completed", { sessionId: "s-completed", sessionPath: "/sessions/completed.jsonl" }),
	task("failed", "failed", { sessionId: "s-failed", sessionPath: "/sessions/failed.jsonl" }),
	task("pending-new", "pending"),
	task("paused", "paused", { sessionId: "s-paused", sessionPath: "/sessions/paused.jsonl" }),
	task("pending-waiting", "pending", { sessionId: "s-waiting" }),
];

describe("useBatchQueueStatusModel", () => {
	it("英文界面使用 batch-tasks catalog，不输出硬编码中文", async () => {
		const { result } = await renderModel(mixedTasks, "en");

		expect(result.current.labels.progressTitle).toBe("Execution progress");
		expect(result.current.labels.queueTitle).toBe("Task queue");
		expect(Object.values(result.current.labels).join("\n")).not.toMatch(/[\u4e00-\u9fff]/);
		expect(result.current.filteredTasks.map((item) => item.statusLabel)).toEqual([
			"Running",
			"Done",
			"Failed",
			"Not run",
			"Paused",
			"Waiting",
		]);
	});

	it("中文界面沿用共享批量任务状态映射", async () => {
		const { result } = await renderModel(mixedTasks, "zh");

		expect(result.current.labels.progressTitle).toBe("执行进度");
		expect(result.current.filteredTasks.map((item) => item.statusLabel)).toEqual([
			"运行中",
			"已完成",
			"失败",
			"未执行",
			"已暂停",
			"等待中",
		]);
	});

	it("一次聚合并暴露各状态计数与进度", async () => {
		const { result } = await renderModel(mixedTasks, "en");

		expect(result.current.total).toBe(6);
		expect(result.current.running).toBe(1);
		expect(result.current.completed).toBe(1);
		expect(result.current.failed).toBe(1);
		expect(result.current.neverExecuted).toBe(1);
		expect(result.current.progress).toBe(17);
	});

	it("开始确认框使用当前语言并保留仅未执行任务的计数", async () => {
		const { result, store } = await renderModel(mixedTasks, "en");

		result.current.onBatchStart();

		const confirm = store.get(confirmDialogAtom);
		expect(confirm?.title).toBe("Start execution?");
		expect(confirm?.message).toContain('1 "not run"');
		expect(confirm?.message).toContain('1 "paused"');
		expect(confirm?.message).not.toMatch(/[\u4e00-\u9fff]/);
	});
	it("语言切换后重新解析队列状态与标签", async () => {
		const { i18n, result } = await renderModel(mixedTasks, "zh");

		expect(result.current.labels.queueTitle).toBe("任务队列");
		expect(result.current.filteredTasks[0]?.statusLabel).toBe("运行中");

		await act(async () => {
			await i18n.changeLanguage("en");
		});

		expect(result.current.labels.queueTitle).toBe("Task queue");
		expect(result.current.filteredTasks[0]?.statusLabel).toBe("Running");
	});

	it("仅暂停任务时可开始并只报告暂停计数", async () => {
		const { result, store } = await renderModel([task("paused-only", "paused", { sessionId: "s-paused" })], "en");

		result.current.onBatchStart();

		const confirm = store.get(confirmDialogAtom);
		expect(confirm?.title).toBe("Start execution?");
		expect(confirm?.message).toContain('1 "paused"');
		expect(confirm?.message).not.toContain('not run');
	});

	it("实际连接组件在语言切换后重新渲染", async () => {
		const { i18n } = await renderComponent(mixedTasks, "zh");

		expect(screen.getByText("任务队列")).toBeTruthy();
		expect(screen.getAllByText("运行中").length).toBeGreaterThan(0);

		await act(async () => {
			await i18n.changeLanguage("en");
		});

		expect(screen.getByText("Task queue")).toBeTruthy();
		const row = screen.getByText("Task running").closest(".group");
		expect(row).not.toBeNull();
		expect(within(row as HTMLElement).getByText("Running")).toBeTruthy();
	});

});
