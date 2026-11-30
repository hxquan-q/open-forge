// Copyright The Open Forge contributors.
// @vitest-environment jsdom
import { i18n, initI18n } from "@shared/i18n";
import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import { AddProjectMenuTrigger } from "./AddProjectMenuTrigger";

beforeAll(() => {
	initI18n();
});

describe("AddProjectMenuTrigger", () => {
	it("shows the real Chinese add-project label on the default icon trigger", async () => {
		await i18n.changeLanguage("zh");
		render(<AddProjectMenuTrigger open={false} onClick={() => undefined} variant="icon" />);
		expect(screen.getByTitle("添加项目")).toBeTruthy();
	});

	it("shows the real English add-project label on the default icon trigger", async () => {
		await i18n.changeLanguage("en");
		render(<AddProjectMenuTrigger open={false} onClick={() => undefined} variant="icon" />);
		expect(screen.getByTitle("Add Project")).toBeTruthy();
	});
});
