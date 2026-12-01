// Modified by The Open Forge contributors.
// @vitest-environment jsdom

import type { AgentTeamDocument, TeamDefinition } from "@vetta/agent-team";
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useAgentCenterModel } from "./useAgentCenterModel";

const mocks = vi.hoisted(() => ({ load: vi.fn() }));

vi.mock("../services/load-agent-team-resources", () => ({
	loadAgentTeamConfigurationResources: mocks.load,
}));

const leader = {
	id: "designer",
	revision: 1,
	name: "设计师",
	description: "",
	mentionHandle: "designer",
	blueprintId: "plugin:vetta-ui-design:designer",
	abilities: { selectionMode: "all", skills: [], mcpServers: [], plugins: [] },
	scope: { kind: "library" },
	createdAt: 1,
	updatedAt: 1,
} as const;

function team(id: string, source?: TeamDefinition["source"]): TeamDefinition {
	return {
		id,
		revision: 1,
		name: id,
		description: "",
		leaderMemberId: `${id}:leader`,
		members: [{ id: `${id}:leader`, handle: "designer", binding: { kind: "reference", agentProfileId: leader.id } }],
		orchestrationPolicyId: "leader-delegates-v1",
		contextPolicyId: "public-results-v1",
		...(source ? { source } : {}),
		createdAt: 1,
		updatedAt: 1,
	};
}

describe("useAgentCenterModel", () => {
	it("selects a plugin team without entering member recruiting, and still recruits for a user team", async () => {
		const pluginTeam = team("design-team", { kind: "plugin", pluginId: "vetta-ui-design" });
		const userTeam = team("my-team");
		const document = { schemaVersion: 1, revision: 1, agents: [leader], teams: [pluginTeam, userTeam] };
		mocks.load.mockResolvedValue({
			document: document as unknown as AgentTeamDocument,
			blueprints: [],
			plugins: [],
			capabilities: [],
		});
		Object.defineProperty(window, "vetta", {
			configurable: true,
			value: { agentTeams: { list: vi.fn(), onChanged: () => () => {} } },
		});

		const { result } = renderHook(() => useAgentCenterModel({ defaultName: "", defaultDescription: "" }));
		await waitFor(() => expect(result.current.teams).toHaveLength(2));

		// 预设团队的阵容由插件清单说了算：点开它只是选中，不能进入拉拢/移出成员的草稿态。
		act(() => result.current.actions.startEditTeam(pluginTeam));
		expect(result.current.selectedTeam?.id).toBe("design-team");
		expect(result.current.assembly).toBeUndefined();

		act(() => result.current.actions.startEditTeam(userTeam));
		expect(result.current.selectedTeam?.id).toBe("my-team");
		expect(result.current.assembly?.memberIds).toEqual([leader.id]);
	});

	it("tracks draft dirtiness against the entry baseline for both create and edit", async () => {
		const userTeam = team("my-team");
		const document = { schemaVersion: 1, revision: 1, agents: [leader], teams: [userTeam] };
		mocks.load.mockResolvedValue({
			document: document as unknown as AgentTeamDocument,
			blueprints: [],
			plugins: [],
			capabilities: [],
		});
		Object.defineProperty(window, "vetta", {
			configurable: true,
			value: { agentTeams: { list: vi.fn(), onChanged: () => () => {} } },
		});

		const { result } = renderHook(() => useAgentCenterModel({ defaultName: "", defaultDescription: "" }));
		await waitFor(() => expect(result.current.teams).toHaveLength(1));

		// 新建：空草稿不算脏，拉拢成员后才算实质改动（BUG-0036 的分级依据）。
		act(() => result.current.actions.startCreateTeam());
		expect(result.current.assemblyDirty).toBe(false);
		act(() => result.current.actions.recruitAgent(leader));
		expect(result.current.assemblyDirty).toBe(true);
		act(() => result.current.actions.cancelAssembly());

		// 编辑：按团队重放的快照是干净的；移出既有成员即实质改动，拉回同一成员后回到种子态。
		act(() => result.current.actions.startEditTeam(userTeam));
		expect(result.current.assemblyDirty).toBe(false);
		act(() => result.current.actions.recruitAgent(leader));
		expect(result.current.assemblyDirty).toBe(true);
		act(() => result.current.actions.recruitAgent(leader));
		expect(result.current.assemblyDirty).toBe(false);
		act(() => result.current.actions.renameAssembly("renamed"));
		expect(result.current.assemblyDirty).toBe(true);
	});

	it("falls back to the created agent defaults when the create draft leaves name and description blank", async () => {
		const blueprint = {
			id: "builder",
			nameKey: "agentTeams.blueprint.builder.name",
			descriptionKey: "agentTeams.blueprint.builder.description",
			systemPrompt: "",
			defaultAbilities: { selectionMode: "all", skills: [], mcpServers: [], plugins: [] },
		} as const;
		mocks.load.mockResolvedValue({
			document: { schemaVersion: 1, revision: 1, agents: [], teams: [] } as unknown as AgentTeamDocument,
			blueprints: [blueprint],
			plugins: [],
			capabilities: [],
		});
		const createAgent = vi.fn(async (input: { name: string; description: string; mentionHandle: string; blueprintId: string }) => ({
			id: "agent-1",
			revision: 1,
			name: input.name,
			description: input.description,
			mentionHandle: input.mentionHandle,
			blueprintId: input.blueprintId,
			abilities: { selectionMode: "all", skills: [], mcpServers: [], plugins: [] },
			scope: { kind: "library" },
			createdAt: 1,
			updatedAt: 1,
		}));
		const updateAgent = vi.fn(
			async (
				_id: string,
				input: { expectedRevision: number; name: string; description: string; mentionHandle: string; abilities: unknown },
			) => ({
				id: "agent-1",
				revision: input.expectedRevision + 1,
				name: input.name,
				description: input.description,
				mentionHandle: input.mentionHandle,
				blueprintId: "builder",
				abilities: input.abilities,
				scope: { kind: "library" },
				createdAt: 1,
				updatedAt: 2,
			}),
		);
		Object.defineProperty(window, "vetta", {
			configurable: true,
			value: { agentTeams: { list: vi.fn(), onChanged: () => () => {}, createAgent, updateAgent } },
		});

		const { result } = renderHook(() => useAgentCenterModel({ defaultName: "New agent", defaultDescription: "Default description" }));
		await waitFor(() => expect(result.current.blueprints).toHaveLength(1));

		let createdAgent: { name: string; description: string } | undefined;
		await act(async () => {
			createdAgent = await result.current.actions.createAgentFromDraft({
				name: "   ",
				description: "  ",
				mentionHandle: "agent-1",
				systemPrompt: "prompt",
				abilities: { selectionMode: "all", skills: [], mcpServers: [], plugins: [] },
			});
		});

		expect(createdAgent?.name).toBe("New agent");
		expect(createdAgent?.description).toBe("Default description");
		expect(result.current.agents[0]?.name).toBe("New agent");
		expect(result.current.agents[0]?.description).toBe("Default description");
	});
});
