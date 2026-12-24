// Copyright The Open Forge contributors.
import { CODING_AGENT_BROWSER_TAB_FUNCTION } from "@vetta/coding-agent/function-extensions";
import type { SessionExtensionFunctionSource } from "@vetta/runtime-core/session-extensions";

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 团队协调（队长）会话的 browser_tab 必须指向团队会话在 UI 侧绑定的工作空间：
 * - 未选项目时工作空间 id 是 `agent-team:<teamId>:session:<sessionId>`，与会话 cwd 不同，
 *   不显式带 workspaceId 时宿主按 cwd 解析会落到不存在的 WebView（no_browser_session）；
 * - 选了项目时两者同值，显式传也不会改变已有行为。
 * 其余函数与已有非空 workspaceId 原样透传。
 */
export function createTeamCoordinationFunctionSource(
	base: SessionExtensionFunctionSource,
	resolveWorkspaceId: () => string | undefined,
): SessionExtensionFunctionSource {
	return {
		has: (token) => base.has(token),
		invoke: (token, input, signal) => {
			if (token.id !== CODING_AGENT_BROWSER_TAB_FUNCTION.id || !isRecord(input)) {
				return base.invoke(token, input, signal);
			}
			const requested = input.workspaceId;
			if (typeof requested === "string" && requested.trim()) return base.invoke(token, input, signal);
			const workspaceId = resolveWorkspaceId()?.trim();
			if (!workspaceId) return base.invoke(token, input, signal);
			return base.invoke(token, { ...input, workspaceId } as typeof input, signal);
		},
	};
}
