// Modified by The Open Forge contributors.
// @vitest-environment jsdom

import type { AgentBlueprint, AgentProfile } from "@vetta/agent-team";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { AgentCard } from "./AgentCard";

vi.mock("react-i18next", () => ({
	useTranslation: () => ({
		i18n: { language: "en" },
		t: (key: string) => key,
	}),
}));
vi.mock("@vetta-org/ui", () => ({
	Button: ({ children, ...props }: { children: ReactNode } & Record<string, unknown>) => (
		<button type="button" {...props}>
			{children}
		</button>
	),
}));
vi.mock("@vetta-org/theme-ui/chat", () => ({
	AgentAvatarView: ({ name }: { name: string }) => <span>{name}</span>,
}));
vi.mock("@shared/agent-teams/agent-avatar", () => ({
	agentAvatarUrl: () => undefined,
}));

function agent(description: string): AgentProfile {
	return {
		id: "agent-1",
		revision: 1,
		name: "Agent",
		description,
		mentionHandle: "agent-1",
		blueprintId: "builder",
		abilities: { selectionMode: "all", skills: [], mcpServers: [], plugins: [] },
		scope: { kind: "library" },
		createdAt: 1,
		updatedAt: 1,
	};
}

function blueprint(): AgentBlueprint {
	return {
		id: "builder",
		nameKey: "blueprint.name",
		descriptionKey: "blueprint.description",
		systemPrompt: "",
		defaultAbilities: { selectionMode: "all", skills: [], mcpServers: [], plugins: [] },
	};
}

describe("AgentCard", () => {
	it("shows the blueprint description instead of the missing-profile copy for an empty agent description", () => {
		render(<AgentCard agent={agent("")} blueprint={blueprint()} onActivate={vi.fn()} />);

		expect(screen.getByText("blueprint.description")).toBeDefined();
		expect(screen.queryByText("settings.profileMissing")).toBeNull();
	});

	it("falls back to the default agent description when neither agent nor blueprint has one", () => {
		render(<AgentCard agent={agent("")} onActivate={vi.fn()} />);

		expect(screen.getByText("library.defaultAgentDescription")).toBeDefined();
		expect(screen.queryByText("settings.profileMissing")).toBeNull();
	});

	it("uses the interface locale for plugin blueprint descriptions", () => {
		const pluginBlueprint: AgentBlueprint = {
			...blueprint(),
			id: "plugin:preset-agent:researcher",
			nameKey: "",
			descriptionKey: "",
			name: "%agent.researcher.name%",
			description: "%agent.researcher.description%",
			source: { kind: "plugin", pluginId: "preset-agent" },
		};

		render(
			<AgentCard
				agent={agent("")}
				blueprint={pluginBlueprint}
				plugins={[
					{
						id: "preset-agent",
						name: "Preset Agents",
						defaultLocale: "zh",
						locales: {
							zh: { "agent.researcher.description": "检索说明" },
							en: { "agent.researcher.description": "Research brief" },
						},
					},
				]}
				onActivate={vi.fn()}
			/>,
		);

		expect(screen.getByText("Research brief")).toBeDefined();
		expect(screen.queryByText("检索说明")).toBeNull();
		expect(screen.queryByText("settings.profileMissing")).toBeNull();
	});
});
