// @vitest-environment jsdom
// Modified by The Open Forge contributors.

import { render, screen } from "@testing-library/react";
import { createConversationAgentMessage } from "@shared/conversation";
import type { Usage } from "@vetta/ai";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const useExpansionMock = vi.hoisted(() => vi.fn(() => [false, vi.fn()] as const));
const useAssistantMessageModelMock = vi.hoisted(() =>
	vi.fn(() => ({
		conclusionText: "",
		exportProcessSegments: [],
		foldData: null,
		isCurrentlyStreaming: true,
		isPredicting: false,
		segments: [],
		durationAvailable: false,
		streamingTailIndex: -1,
		workFoldCount: 0,
	})),
);

vi.mock("react-i18next", () => ({
	useTranslation: () => ({
		t: (key: string, values?: Record<string, unknown>) => {
			if (key === "messageList.streamingPhrases") return [];
			if (key.startsWith("messageList.duration.")) return `${values?.seconds ?? 0}s`;
			if (key === "messageList.assistantFoldTip.waiting") return `waited ${values?.duration}`;
			return key;
		},
	}),
}));

vi.mock("@vetta-org/theme-sdk/appearance", () => ({ useThemeSurface: () => null }));
vi.mock("@shared/components/BotAvatar", () => ({ BotAvatar: () => null }));
vi.mock("../../hooks/useAssistantMessageModel", () => ({ useAssistantMessageModel: useAssistantMessageModelMock }));
vi.mock("../MessageCardsHost", () => ({ MessageCardsHost: () => null }));
vi.mock("./MessageActions", () => ({
	CopyButton: () => <span data-testid="copy-action" />,
	RelativeTimeLabel: () => <span data-testid="time-action" />,
	formatTime: () => "",
}));
vi.mock("./MessageTokenUsage", () => ({ MessageTokenUsage: () => <span data-testid="usage-action" /> }));
vi.mock("./MessageBlockSegments", () => ({ SegmentRenderer: ({ children }: { children?: ReactNode }) => children }));
vi.mock("./expansionStore", () => ({ useExpansion: useExpansionMock }));
vi.mock("./WorkSegmentRenderer", () => ({ WorkSegmentRenderer: () => null }));

import { AssistantMessage } from "./AssistantMessage";

describe("AssistantMessage first-response waiting state", () => {
	beforeEach(() => {
		useExpansionMock.mockClear();
		useAssistantMessageModelMock.mockReturnValue({
		conclusionText: "",
		exportProcessSegments: [],
		foldData: null,
		isCurrentlyStreaming: true,
		isPredicting: false,
		segments: [],
		durationAvailable: false,
		streamingTailIndex: -1,
		workFoldCount: 0,
		});
	});

	it("projects an empty streaming draft as a waiting assistant message without an ellipsis body", () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date(13_000));
		render(
			<AssistantMessage
				isStreaming
				isTailMessage
				message={createConversationAgentMessage({
					id: "assistant-waiting",
					phase: "streaming",
					text: "",
					blocks: [],
					startedAt: 1_000,
				})}
			/>,
		);

		expect(screen.getByText("messageList.assistantMessage.waiting")).toBeTruthy();
		expect(screen.getByText("waited 12s")).toBeTruthy();
		expect(screen.queryByText("…")).toBeNull();
		expect(useExpansionMock).toHaveBeenCalledWith("fold:assistant-waiting", false);
		vi.useRealTimers();
	});

	it("uses the caller-provided phase label while the first activity is pending", () => {
		render(
			<AssistantMessage
				isStreaming
				isTailMessage
				pendingLabel="团队正在加载"
				message={createConversationAgentMessage({
					id: "assistant-team-loading",
					phase: "pending",
					text: "",
					blocks: [],
				})}
			/>,
		);

		expect(screen.getByText("团队正在加载")).toBeTruthy();
		expect(screen.queryByText("messageList.assistantMessage.waiting")).toBeNull();
	});

	it("places token usage before the relative time in completed message actions", () => {
		useAssistantMessageModelMock.mockReturnValue({
			conclusionText: "done",
			exportProcessSegments: [],
			foldData: null,
			isCurrentlyStreaming: false,
			isPredicting: false,
			segments: [],
			durationAvailable: false,
			streamingTailIndex: -1,
			workFoldCount: 0,
		});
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
					endedAt: 2_000,
					usages: [usage],
				})}
			/>,
		);

		const copy = screen.getByTestId("copy-action");
		const usageAction = screen.getByTestId("usage-action");
		const time = screen.getByTestId("time-action");
		expect(copy.compareDocumentPosition(usageAction) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(usageAction.compareDocumentPosition(time) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});
});
