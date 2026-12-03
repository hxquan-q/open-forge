// Copyright The Open Forge contributors.
// @vitest-environment jsdom
import { i18n, initI18n } from "@shared/i18n";
import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { AddProjectMenuPopover } from "./AddProjectMenuPopover";

beforeAll(() => {
	initI18n();
});

function items() {
	return [
		{
			action: "newProject",
			icon: "icon-[solar--add-folder-linear]",
			labelKey: "actions.newProject",
			onSelect: vi.fn(),
		},
	] as const;
}

describe("AddProjectMenuPopover", () => {
	it("keeps the new-project item inside the opened Chinese menu", async () => {
		await i18n.changeLanguage("zh");
		render(<AddProjectMenuPopover items={[...items()]} open={true} variant="icon" />);
		expect(screen.getByText("新建项目")).toBeTruthy();
	});

	it("keeps the new-project item inside the opened English menu", async () => {
		await i18n.changeLanguage("en");
		render(<AddProjectMenuPopover items={[...items()]} open={true} variant="icon" />);
		expect(screen.getByText("New Project")).toBeTruthy();
	});
});
