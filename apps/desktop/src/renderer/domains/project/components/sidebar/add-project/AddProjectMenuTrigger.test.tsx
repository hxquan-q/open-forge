// Copyright The Open Forge contributors.
// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
	useTranslation: () => ({ t: (key: string) => key }),
}));

const { AddProjectMenuTrigger } = await import("./AddProjectMenuTrigger.js");

describe("AddProjectMenuTrigger", () => {
	it("uses the broader add-project label instead of the new-project menu item label", () => {
		render(<AddProjectMenuTrigger open={false} onClick={() => undefined} variant="navItem" />);
		expect(screen.getByRole("button", { name: "actions.addProject" })).toBeTruthy();
	});
});
