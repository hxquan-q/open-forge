// Modified by The Open Forge contributors.
import {
	CODING_AGENT_ARTIFACT_FUNCTION,
	CODING_AGENT_ASK_USER_QUESTION_FUNCTION,
	CODING_AGENT_BROWSER_TAB_FUNCTION,
	CODING_AGENT_PLAN_REVIEW_FUNCTION,
	CODING_AGENT_SANDBOX_AUTHORIZATION_FUNCTION,
	COMPUTER_USE_FUNCTION,
	type CodingAgentQuestionFunctionRequest,
} from "@vetta/coding-agent/function-extensions";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({
	app: { isPackaged: false, getPath: () => "", getAppPath: () => "", getVersion: () => "0.0.0" },
	ipcMain: { handle: () => undefined, removeHandler: () => undefined },
}));

import { getDesktopPlanReviewBroker } from "../conversations/plan-review-broker.js";
import { getDesktopSandboxAuthorizationBroker } from "../conversations/sandbox-authorization-broker.js";
import { getDesktopUserQuestionBroker } from "../conversations/user-question-broker.js";
import { createDesktopCodingAgentFunctionSource } from "./function-extension-source.js";

const TEST_LOGGER = { warn: vi.fn() };

describe("Desktop Coding Agent function source", () => {
	const disposals: Array<() => void> = [];

	afterEach(() => {
		for (const dispose of disposals.splice(0).reverse()) dispose();
	});

	it("routes computer use through the explicit host function without losing images or session identity", async () => {
		const invoke = vi.fn(async () => ({
			content: [{ type: "image" as const, data: "cG5n", mimeType: "image/png" }],
		}));
		const source = createDesktopCodingAgentFunctionSource({ logger: TEST_LOGGER, invokeComputerUse: invoke });
		expect(source.has(COMPUTER_USE_FUNCTION)).toBe(process.platform === "win32" && process.arch === "x64");
		const signal = new AbortController().signal;
		const request = {
			sessionId: "session-1",
			turnId: "turn-1",
			scope: "scope-1",
			input: { action: "observe" as const },
		};
		expect((await source.invoke(COMPUTER_USE_FUNCTION, request, signal)).content).toEqual([
			{ type: "image", data: "cG5n", mimeType: "image/png" },
		]);
		expect(invoke).toHaveBeenCalledWith(request, signal);
	});

	it("binds explicit questions to the rebindable question broker", async () => {
		const source = createDesktopCodingAgentFunctionSource({ logger: TEST_LOGGER });
		expect(source.has(CODING_AGENT_ASK_USER_QUESTION_FUNCTION)).toBe(false);

		const presented: CodingAgentQuestionFunctionRequest[] = [];
		const broker = getDesktopUserQuestionBroker();
		disposals.push(
			broker.setPresenter({
				present: (request) => {
					presented.push(request);
					broker.respond(request.requestId, {
						cancelled: false,
						answers: [{ question: request.questions[0]?.question ?? "", answers: ["允许"] }],
					});
				},
			}),
		);
		expect(source.has(CODING_AGENT_ASK_USER_QUESTION_FUNCTION)).toBe(true);
		const signal = new AbortController().signal;

		await expect(
			source.invoke(
				CODING_AGENT_ASK_USER_QUESTION_FUNCTION,
				{
					requestId: "question-1",
					sessionId: "session-1",
					questions: [{ question: "Choose?", header: "Choice", options: [] }],
				},
				signal,
			),
		).resolves.toEqual({
			cancelled: false,
			answers: [{ question: "Choose?", answers: ["允许"] }],
		});
		expect(presented).toEqual([
			expect.objectContaining({
				requestId: "question-1",
				questions: [{ question: "Choose?", header: "Choice", options: [] }],
			}),
		]);
	});

	it("binds Sandbox authorization without exposing the product protocol to Runtime", async () => {
		const source = createDesktopCodingAgentFunctionSource({ logger: TEST_LOGGER });
		expect(source.has(CODING_AGENT_SANDBOX_AUTHORIZATION_FUNCTION)).toBe(false);
		const handler = vi.fn(async () => "allow_once" as const);
		const unregister = getDesktopSandboxAuthorizationBroker().setInteractiveHandler(handler);
		disposals.push(unregister);
		expect(source.has(CODING_AGENT_SANDBOX_AUTHORIZATION_FUNCTION)).toBe(true);
		const request = {
			requestId: "sandbox-1",
			sessionId: "session-1",
			title: "Sandbox authorization",
			message: "Allow write",
			toolName: "write",
			capability: "file.write" as const,
			target: "../outside.txt",
			resolvedTarget: "/outside.txt",
			grantRoot: "/",
			sensitive: false,
		};
		const signal = new AbortController().signal;

		await expect(source.invoke(CODING_AGENT_SANDBOX_AUTHORIZATION_FUNCTION, request, signal)).resolves.toBe(
			"allow_once",
		);
		expect(handler).toHaveBeenCalledWith(request, signal);
		unregister();
		expect(source.has(CODING_AGENT_SANDBOX_AUTHORIZATION_FUNCTION)).toBe(false);
	});

	it("注入 artifact 宿主函数后才暴露工具，并委托给该实现", async () => {
		expect(createDesktopCodingAgentFunctionSource({ logger: TEST_LOGGER }).has(CODING_AGENT_ARTIFACT_FUNCTION)).toBe(
			false,
		);
		const invokeArtifact = vi.fn(async () => ({
			ok: true as const,
			action: "list" as const,
			items: [],
		}));
		const source = createDesktopCodingAgentFunctionSource({ logger: TEST_LOGGER, invokeArtifact });
		expect(source.has(CODING_AGENT_ARTIFACT_FUNCTION)).toBe(true);
		const signal = new AbortController().signal;
		const request = { sessionId: "session-1", turnId: "turn-1", input: { action: "list" as const } };
		await expect(source.invoke(CODING_AGENT_ARTIFACT_FUNCTION, request, signal)).resolves.toEqual({
			ok: true,
			action: "list",
			items: [],
		});
		expect(invokeArtifact).toHaveBeenCalledWith(request, signal);
	});

	it("offers plan review only while a review surface is attached", async () => {
		const source = createDesktopCodingAgentFunctionSource({ logger: TEST_LOGGER });
		expect(source.has(CODING_AGENT_PLAN_REVIEW_FUNCTION)).toBe(false);

		const broker = getDesktopPlanReviewBroker();
		disposals.push(
			broker.setPresenter({
				present: (request) => broker.respond(request.requestId, { decision: "revise", feedback: "Split step 2" }),
				resolved: () => {},
			}),
		);
		expect(source.has(CODING_AGENT_PLAN_REVIEW_FUNCTION)).toBe(true);
		await expect(
			source.invoke(
				CODING_AGENT_PLAN_REVIEW_FUNCTION,
				{ requestId: "review-1", sessionId: "session-1", plan: "1. Draft" },
				new AbortController().signal,
			),
		).resolves.toEqual({ decision: "revise", feedback: "Split step 2" });
	});

	it("exposes browser_tab on Desktop and delegates to the in-app WebView host", async () => {
		const invokeBrowserTab = vi.fn(async () => ({
			ok: false as const,
			code: "no_browser_session" as const,
			message: "no page",
			action: "snapshot" as const,
		}));
		const source = createDesktopCodingAgentFunctionSource({ logger: TEST_LOGGER, invokeBrowserTab });
		expect(source.has(CODING_AGENT_BROWSER_TAB_FUNCTION)).toBe(true);
		const signal = new AbortController().signal;
		const request = { sessionId: "session-1", turnId: "turn-1", input: { action: "snapshot" as const } };
		await expect(source.invoke(CODING_AGENT_BROWSER_TAB_FUNCTION, request, signal)).resolves.toEqual({
			ok: false,
			code: "no_browser_session",
			message: "no page",
			action: "snapshot",
		});
		expect(invokeBrowserTab).toHaveBeenCalledWith(request, signal);
	});
});
