// @vitest-environment jsdom
// Copyright The Open Forge contributors.

import { UserMessage } from "@domains/conversation/components/message-list/UserMessage";
import { createConversationUserMessage } from "@shared/conversation";
import { cleanup, render } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@domains/conversation/hooks/useSkillTokenMeta", () => ({ useSkillTokenMeta: () => vi.fn() }));

beforeAll(() => {
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe(): void {}
			disconnect(): void {}
		},
	);
});

afterAll(() => vi.unstubAllGlobals());
afterEach(cleanup);

it("用户气泡正文把单个换行渲染为可见换行", () => {
	const text = "1.检查输入\n2.修复焦点\n3.回归测试\n4.发布说明";
	const { container } = render(
		<UserMessage message={createConversationUserMessage({ id: "user-multiline", text })} />,
	);

	const bubble = container.querySelector("[data-message-visual='outgoingbubble']");
	const paragraph = bubble?.querySelector("p");
	expect(paragraph?.querySelectorAll("br")).toHaveLength(3);
	expect(paragraph?.innerHTML.replace(/\n/g, "")).toBe(
		"1.检查输入<br>2.修复焦点<br>3.回归测试<br>4.发布说明",
	);
});
