// Copyright The Open Forge contributors.
import {
	CODING_AGENT_BROWSER_TAB_FUNCTION,
	type CodingAgentBrowserTabFunctionRequest,
} from "@vetta/coding-agent/function-extensions";
import type {
	SessionExtensionFunctionSource,
	SessionExtensionFunctionToken,
} from "@vetta/runtime-core/session-extensions";
import { describe, expect, it } from "vitest";
import { createTeamCoordinationFunctionSource } from "./team-coordination-function-source.js";

function baseSource(): { source: SessionExtensionFunctionSource; calls: Array<{ token: unknown; input: unknown }> } {
	const calls: Array<{ token: unknown; input: unknown }> = [];
	return {
		calls,
		source: {
			has: () => true,
			async invoke<Input, Output>(
				token: SessionExtensionFunctionToken<Input, Output>,
				input: Input,
			): Promise<Output> {
				calls.push({ token, input });
				return input as unknown as Output;
			},
		},
	};
}

describe("createTeamCoordinationFunctionSource", () => {
	it("给协调会话的 browser_tab 请求补上团队会话 workspaceId，其余函数原样透传", async () => {
		const { source, calls } = baseSource();
		const wrapped = createTeamCoordinationFunctionSource(source, () => "agent-team:t1:session:s1");
		const request: CodingAgentBrowserTabFunctionRequest = {
			sessionId: "coord-1",
			turnId: "turn-1",
			input: { action: "snapshot" },
		};

		await wrapped.invoke(CODING_AGENT_BROWSER_TAB_FUNCTION, request);

		expect(calls[0]?.token).toBe(CODING_AGENT_BROWSER_TAB_FUNCTION);
		expect(calls[0]?.input).toEqual({ ...request, workspaceId: "agent-team:t1:session:s1" });

		calls.length = 0;
		const otherToken = { id: "coding-agent.artifact", endpoint: "invoke" } as unknown as Parameters<
			typeof wrapped.invoke
		>[0];
		await wrapped.invoke(otherToken, request);
		expect(calls[0]).toEqual({ token: otherToken, input: request });
	});

	it("已有非空 workspaceId 或解析不到工作空间时不改写请求", async () => {
		const { source, calls } = baseSource();
		const withWorkspace = createTeamCoordinationFunctionSource(source, () => "agent-team:t1:session:s1");
		const explicit: CodingAgentBrowserTabFunctionRequest = {
			sessionId: "c",
			turnId: "t",
			workspaceId: "D:/project",
			input: { action: "snapshot" },
		};
		await withWorkspace.invoke(CODING_AGENT_BROWSER_TAB_FUNCTION, explicit);
		expect(calls[0]?.input).toEqual(explicit);

		calls.length = 0;
		const withoutWorkspace = createTeamCoordinationFunctionSource(source, () => undefined);
		const bare: CodingAgentBrowserTabFunctionRequest = {
			sessionId: "c",
			turnId: "t",
			input: { action: "snapshot" },
		};
		await withoutWorkspace.invoke(CODING_AGENT_BROWSER_TAB_FUNCTION, bare);
		expect(calls[0]?.input).toEqual(bare);
	});
});
