// Modified by The Open Forge contributors.
import type { AgentBlueprint } from "@vetta/agent-team";
import { describe, expect, it } from "vitest";
import { agentBlueprintDescription, agentBlueprintLabel, resourceProviderName } from "./blueprint-display";

const blueprint = {
	id: "plugin:preset-agent:researcher",
	nameKey: "",
	descriptionKey: "",
	name: "%agent.researcher.name%",
	description: "%agent.researcher.description%",
	systemPrompt: "",
	defaultAbilities: { selectionMode: "all", skills: [], mcpServers: [], plugins: [] },
	source: { kind: "plugin", pluginId: "preset-agent" },
} satisfies AgentBlueprint;

const plugins = [
	{
		id: "preset-agent",
		name: "%plugin.name%",
		defaultLocale: "zh",
		locales: {
			zh: {
				"agent.researcher.name": "检索员",
				"agent.researcher.description": "检索说明",
				"plugin.name": "预设智能体",
			},
			en: {
				"agent.researcher.name": "Researcher",
				"agent.researcher.description": "Research brief",
				"plugin.name": "Preset Agents",
			},
		},
	},
];

describe("blueprint display", () => {
	it("resolves plugin text in the language the caller passes in", () => {
		expect(agentBlueprintLabel(blueprint, (key) => key, plugins, "en")).toBe("Researcher");
		expect(agentBlueprintLabel(blueprint, (key) => key, plugins, "zh")).toBe("检索员");
		expect(resourceProviderName(blueprint.source, plugins, "en")).toBe("Preset Agents");
	});

	it("resolves blueprint descriptions with the same plugin text rules", () => {
		const builtin = {
			id: "builtin",
			nameKey: "",
			descriptionKey: "agentTeams.blueprint.builder.description",
			systemPrompt: "",
			defaultAbilities: { selectionMode: "all", skills: [], mcpServers: [], plugins: [] },
		} satisfies AgentBlueprint;

		expect(agentBlueprintDescription(builtin, (key) => `t:${key}`, undefined, "zh")).toBe(
			"t:agentTeams.blueprint.builder.description",
		);
		expect(agentBlueprintDescription(blueprint, (key) => key, plugins, "en")).toBe("Research brief");
		expect(agentBlueprintDescription(blueprint, (key) => key, plugins, "zh")).toBe("检索说明");
		expect(agentBlueprintDescription(blueprint, (key) => key, [], "en")).toBe("agent.researcher.description");
	});
});
