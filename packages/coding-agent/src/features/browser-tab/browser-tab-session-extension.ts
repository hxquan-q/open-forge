// Copyright The Open Forge contributors.
import type {
	AgentFeatureDefinition,
	ModelCallContributionProvider,
	StoredSessionEvent,
} from "@vetta/runtime-core/kernel";
import {
	optionalSessionExtensionFunction,
	type SessionExtensionDefinition,
	type SessionExtensionFunctionSource,
} from "@vetta/runtime-core/session-extensions";
import { CODING_AGENT_MODEL_TOOL_ORDER } from "../../tool-policy/model-tool-order.js";
import { createBrowserTabTool } from "./browser-tab-tool.js";
import {
	CODING_AGENT_BROWSER_TAB_EXTENSION_ID,
	CODING_AGENT_BROWSER_TAB_FUNCTION,
	CODING_AGENT_BROWSER_TAB_SCOPE_FUNCTION,
} from "./browser-tab-tool-contract.js";

const LEASE_PROVIDER_ID = `${CODING_AGENT_BROWSER_TAB_EXTENSION_ID}.lease`;

type TurnIdentity = { readonly sessionId: string; readonly turnId: string };

async function releaseBrowserLease(functions: SessionExtensionFunctionSource, identity: TurnIdentity): Promise<void> {
	if (!functions.has(CODING_AGENT_BROWSER_TAB_SCOPE_FUNCTION)) return;
	await functions.invoke(CODING_AGENT_BROWSER_TAB_SCOPE_FUNCTION, { action: "release", ...identity });
}

/**
 * turn 级租约释放：browser_tab 的 TurnOwner 租约跨工具调用持有，正常完成、失败与取消
 * 分别由下列 observer / releaseTurnBinding 释放，避免异常路径把工作空间留在 busy。
 */
function createBrowserLeaseProvider(functions: SessionExtensionFunctionSource): ModelCallContributionProvider {
	return {
		id: LEASE_PROVIDER_ID,
		async contribute() {
			return {};
		},
		async bindForTurn(context): Promise<ModelCallContributionProvider> {
			if (context.reason !== "turn") return createBrowserLeaseProvider(functions);
			const identity: TurnIdentity = { sessionId: context.sessionId, turnId: context.operationId };
			return {
				id: LEASE_PROVIDER_ID,
				async contribute() {
					return {};
				},
				async releaseTurnBinding() {
					await releaseBrowserLease(functions, identity);
				},
			};
		},
	};
}

function createBrowserLeaseObserver(functions: SessionExtensionFunctionSource): {
	readonly id: string;
	observe(event: StoredSessionEvent): Promise<void>;
} {
	return {
		id: `${CODING_AGENT_BROWSER_TAB_EXTENSION_ID}.turn-lease`,
		async observe(event) {
			if (event.type !== "turn.completed" && event.type !== "turn.failed" && event.type !== "turn.cancelled") return;
			await releaseBrowserLease(functions, { sessionId: event.sessionId, turnId: event.turnId });
		},
	};
}

/** 能力驱动：仅当宿主注册 WebView 会话函数时贡献工具；CLI 场景自然不可用。 */
export function createCodingAgentBrowserTabSessionExtension(): SessionExtensionDefinition {
	return {
		id: CODING_AGENT_BROWSER_TAB_EXTENSION_ID,
		functionDependencies: [
			optionalSessionExtensionFunction(CODING_AGENT_BROWSER_TAB_FUNCTION),
			optionalSessionExtensionFunction(CODING_AGENT_BROWSER_TAB_SCOPE_FUNCTION),
		],
		create(context) {
			if (!context.functions.has(CODING_AGENT_BROWSER_TAB_FUNCTION)) {
				return { contributions: [], dispose() {} };
			}
			const feature: AgentFeatureDefinition = {
				id: CODING_AGENT_BROWSER_TAB_EXTENSION_ID,
				async prepare(prepareContext) {
					prepareContext.signal.throwIfAborted();
					return {
						async contribute(contributionContext) {
							contributionContext.signal.throwIfAborted();
							const leaseHooks = context.functions.has(CODING_AGENT_BROWSER_TAB_SCOPE_FUNCTION)
								? {
										modelCallProviders: [createBrowserLeaseProvider(context.functions)],
										observers: [createBrowserLeaseObserver(context.functions)],
									}
								: {};
							return {
								tools: [
									createBrowserTabTool({
										modelOrder: CODING_AGENT_MODEL_TOOL_ORDER.browserTab,
										invoke: async (request, signal) => {
											if (!context.functions.has(CODING_AGENT_BROWSER_TAB_FUNCTION)) return undefined;
											try {
												return await context.functions.invoke(
													CODING_AGENT_BROWSER_TAB_FUNCTION,
													request,
													signal,
												);
											} catch (error) {
												if (signal.aborted) {
													return {
														ok: false,
														code: "cancelled",
														message: "cancelled",
														action: request.input.action,
													};
												}
												throw error;
											}
										},
									}),
								],
								...leaseHooks,
							};
						},
						async dispose() {},
					};
				},
			};
			return { contributions: [{ kind: "agent-feature", feature }], dispose() {} };
		},
	};
}
