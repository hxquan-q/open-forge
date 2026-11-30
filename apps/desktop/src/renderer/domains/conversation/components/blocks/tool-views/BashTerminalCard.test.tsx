// @vitest-environment jsdom
// Copyright The Open Forge contributors.
import enChat from "@/shared/i18n/locales/en/chat.json";
import zhChat from "@/shared/i18n/locales/zh/chat.json";
import { render, screen } from "@testing-library/react";
import { createInstance } from "i18next";
import type { PropsWithChildren } from "react";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { describe, expect, it } from "vitest";
import { BashTerminalCard } from "./BashTerminalCard";

async function renderCard(language: "en" | "zh", options: Parameters<typeof BashTerminalCard>[0]) {
	const i18n = createInstance();
	await i18n.use(initReactI18next).init({
		lng: language,
		fallbackLng: "en",
		resources: {
			en: { chat: enChat },
			zh: { chat: zhChat },
		},
		ns: ["chat"],
		interpolation: { escapeValue: false },
	});
	const wrapper = ({ children }: PropsWithChildren): JSX.Element => (
		<I18nextProvider i18n={i18n}>{children}</I18nextProvider>
	);
	return render(<BashTerminalCard {...options} />, { wrapper });
}

const base = {
	command: "bun run build",
	result: undefined,
	isError: false,
	startedAt: undefined,
	durationMs: undefined,
	phases: undefined,
};

describe("BashTerminalCard i18n", () => {
	it("英文执行中状态不显示硬编码中文", async () => {
		const { container } = await renderCard("en", { ...base, status: "pending" });
		expect(screen.getByText("Running…")).toBeTruthy();
		expect(container.textContent).not.toMatch(/[\u4e00-\u9fff]/);
	});

	it("英文后台任务状态随 catalog 渲染", async () => {
		const { container } = await renderCard("en", {
			...base,
			status: "success",
			backgroundTask: { id: "task-1", status: "running", tail: "line" },
		});
		expect(screen.getByText("Background task task-1 running…")).toBeTruthy();
		expect(container.textContent).not.toMatch(/[\u4e00-\u9fff]/);
	});

	it("英文后台任务完成状态保留 exit code", async () => {
		await renderCard("en", {
			...base,
			status: "success",
			backgroundTask: { id: "task-2", status: "completed", exitCode: 0 },
		});
		expect(screen.getByText("Background task task-2 completed (exit 0)")).toBeTruthy();
	});

	it("英文后台任务失败状态保留 exit code", async () => {
		await renderCard("en", {
			...base,
			status: "success",
			backgroundTask: { id: "task-4", status: "failed", exitCode: 2 },
		});
		expect(screen.getByText("Background task task-4 failed (exit 2)")).toBeTruthy();
	});

	it("中文后台任务状态保持既有语义", async () => {
		await renderCard("zh", {
			...base,
			status: "success",
			backgroundTask: { id: "task-3", status: "killed" },
		});
		expect(screen.getByText("后台任务 task-3 已终止")).toBeTruthy();
	});
});
