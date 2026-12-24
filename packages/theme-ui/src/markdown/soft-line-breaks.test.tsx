// @vitest-environment jsdom
// Copyright The Open Forge contributors.

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MarkdownContent } from "./MarkdownContent";

const environment = {
	theme: "dark" as const,
	labels: { copy: "Copy", copied: "Copied" },
	getFileIconClass: () => "",
	onOpenFile: vi.fn(),
	onOpenUrl: vi.fn(),
};

afterEach(cleanup);

describe("MarkdownContent preserveSoftLineBreaks", () => {
	it("把单个换行渲染成可见的换行，而不是折叠成空格", () => {
		const text = "1.检查输入\n2.修复焦点\n3.回归测试\n4.发布说明";
		const { container } = render(<MarkdownContent {...environment} text={text} preserveSoftLineBreaks />);

		const paragraph = container.querySelector("p");
		expect(paragraph).not.toBeNull();
		expect(paragraph?.querySelectorAll("br")).toHaveLength(3);
		expect(paragraph?.innerHTML.replace(/\n/g, "")).toBe(
			"1.检查输入<br>2.修复焦点<br>3.回归测试<br>4.发布说明",
		);
	});

	it("默认不改变其他 markdown 的软换行折叠行为", () => {
		const { container } = render(
			<MarkdownContent {...environment} text={"1.检查输入\n2.修复焦点\n3.回归测试\n4.发布说明"} />,
		);

		expect(container.querySelectorAll("br")).toHaveLength(0);
	});

	it("保留代码块内的换行，不插入 br", () => {
		const { container } = render(
			<MarkdownContent {...environment} text={"```\nline one\nline two\n```"} preserveSoftLineBreaks />,
		);

		expect(container.querySelectorAll("br")).toHaveLength(0);
		expect(container.textContent).toContain("line one\nline two");
	});

	it("标准 markdown 列表仍按列表结构渲染", () => {
		const { container } = render(
			<MarkdownContent {...environment} text={"1. 第一项\n2. 第二项\n3. 第三项"} preserveSoftLineBreaks />,
		);

		expect(container.querySelectorAll("ol li")).toHaveLength(3);
		expect(container.querySelectorAll("br")).toHaveLength(0);
	});
});
