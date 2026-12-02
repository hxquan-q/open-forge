// @vitest-environment jsdom
// Modified by The Open Forge contributors.

import { render, screen } from "@testing-library/react";
import { createConversationAgentMessage } from "@shared/conversation";
import type { Usage } from "@vetta/ai";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
	useTranslation: () => ({
		t: (key: string) => (key === "messageList.streamingPhrases" ? [] : key),
		i18n: { language: "zh-CN", resolvedLanguage: "zh-CN" },
	}),
}));
vi.mock("@vetta-org/theme-sdk/appearance", () => ({ useThemeSurface: () => null }));
vi.mock("@shared/components/BotAvatar", () => ({ BotAvatar: () => null }));
vi.mock("../../hooks/useAssistantMessageModel", () => ({
	useAssistantMessageModel: () => ({
		conclusionText: "done",
		exportProcessSegments: [],
		foldData: null,
		isCurrentlyStreaming: false,
		isPredicting: false,
		segments: [],
		durationAvailable: false,
		streamingTailIndex: -1,
		workFoldCount: 0,
	}),
}));
vi.mock("../MessageCardsHost", () => ({ MessageCardsHost: () => null }));
vi.mock("./MessageBlockSegments", () => ({ SegmentRenderer: ({ children }: { children?: ReactNode }) => children }));
vi.mock("./expansionStore", () => ({ useExpansion: () => [false, vi.fn()] as const }));
vi.mock("./WorkSegmentRenderer", () => ({ WorkSegmentRenderer: () => null }));

import { AssistantMessage } from "./AssistantMessage";

describe("AssistantMessage completed action order", () => {
	it("places real token usage control before the real relative time label", () => {
		const usage: Usage = {
			input: 1,
			output: 1,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 2,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		};
		render(
			<AssistantMessage
				isStreaming={false}
				isTailMessage
				message={createConversationAgentMessage({
					id: "assistant-actions",
					text: "done",
					blocks: [],
					endedAt: Date.now() - 10 * 60_000,
					usages: [usage],
				})}
			/>,
		);

		const copy = screen.getByRole("button", { name: "messageList.copyButton.copy" });
		const usageAction = screen.getByRole("button", { name: "messageList.tokenUsage.trigger" });
		const time = screen.getByText("10分钟前");
		expect(copy.compareDocumentPosition(usageAction) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(usageAction.compareDocumentPosition(time) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});
});
