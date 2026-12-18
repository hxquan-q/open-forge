// @vitest-environment jsdom
// Copyright The Open Forge contributors.

import type { RendererMarkdownModel } from "@shared/models/renderer-markdown-model";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RendererMarkdownContent } from "./RendererMarkdownContent";
import { RendererMarkdownScope } from "./RendererMarkdownScope";

afterEach(cleanup);

const model: RendererMarkdownModel = {
	theme: "dark",
	labels: { copy: "Copy", copied: "Copied" },
	getFileIconClass: () => "",
	onOpenFile: vi.fn(),
	onOpenUrl: vi.fn(),
};

const userInlineTokens = {
	parse: (text: string) => [{ kind: "text" as const, text }],
	annotations: [],
	getImageLabel: (path: string) => path,
};

describe("RendererMarkdownContent 用户气泡多行渲染", () => {
	it("用户消息（带 inlineTokens）保留单行换行", () => {
		const text = "1.检查输入\n2.修复焦点\n3.回归测试\n4.发布说明";
		const { container } = render(
			<RendererMarkdownScope value={model}>
				<RendererMarkdownContent text={text} inlineTokens={userInlineTokens} />
			</RendererMarkdownScope>,
		);

		const paragraph = container.querySelector("p");
		expect(paragraph?.querySelectorAll("br")).toHaveLength(3);
		expect(paragraph?.innerHTML.replace(/\n/g, "")).toBe(
			"1.检查输入<br>2.修复焦点<br>3.回归测试<br>4.发布说明",
		);
	});

	it("助手消息（无 inlineTokens）保持原有软换行行为", () => {
		const { container } = render(
			<RendererMarkdownScope value={model}>
				<RendererMarkdownContent text={"1.检查输入\n2.修复焦点\n3.回归测试\n4.发布说明"} />
			</RendererMarkdownScope>,
		);

		expect(container.querySelectorAll("br")).toHaveLength(0);
	});
});
