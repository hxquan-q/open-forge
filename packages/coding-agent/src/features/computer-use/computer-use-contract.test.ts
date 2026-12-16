// Copyright The Open Forge contributors.
import { describe, expect, it } from "vitest";
import { ComputerUseInputError, readComputerUseInput } from "./computer-use-contract.js";

describe("computer use structured boundary", () => {
	it("accepts complete element and point inputs without arbitrary code", () => {
		expect(readComputerUseInput({ action: "observe" })).toEqual({ action: "observe" });
		expect(readComputerUseInput({ action: "click", revision: "screen-1", x: 10, y: 20 }).action).toBe("click");
		expect(
			readComputerUseInput({
				action: "click",
				revision: "screen-1",
				x: 10,
				y: 20,
				button: "right",
				modifiers: ["shift"],
			}),
		).toMatchObject({
			action: "click",
			button: "right",
			modifiers: ["shift"],
		});
		expect(readComputerUseInput({ action: "type", text: "hello", target: "observed-focus" })).toEqual({
			action: "type",
			text: "hello",
			target: "observed-focus",
		});
		expect(
			readComputerUseInput({ action: "drag", revision: "screen-1", fromX: 1, fromY: 2, toX: 3, toY: 4 }),
		).toMatchObject({
			action: "drag",
		});
	});
	it.each([
		{ action: "run", code: "print(1)" },
		{ action: "observe", code: "print(1)" },
		{ action: "click", x: 1, y: 2 },
		{ action: "click", snapshotId: "tree", element: 1, revision: "screen", x: 1, y: 2 },
		{ action: "type", text: "x", window: 123 },
		{ action: "type", text: "x" },
		{ action: "press", keys: "enter" },
		{ action: "scroll", x: 1, y: 2, amount: "down" },
		{ action: "scroll", snapshotId: "tree", element: 1, amount: 0 },
		{ action: "drag", revision: "screen", x: 1, y: 2 },
	])("rejects malformed or unbounded operations %j", (input) => {
		expect(() => readComputerUseInput(input)).toThrow("Invalid computer_use input");
	});
	it("reports distinguishable validation categories", () => {
		const codeOf = (input: unknown) => {
			try {
				readComputerUseInput(input);
				return undefined;
			} catch (error) {
				return error instanceof ComputerUseInputError ? error.code : "other";
			}
		};
		expect(codeOf({ action: "click", snapshotId: "tree" })).toBe("incomplete_locator");
		expect(codeOf({ action: "click", snapshotId: "tree", element: 1, revision: "r", x: 1, y: 2 })).toBe(
			"conflicting_locators",
		);
		expect(codeOf({ action: "click", snapshotId: "tree", element: 1, unknown: true })).toBe("unexpected_field");
		expect(codeOf({ action: "press", keys: "enter" })).toBe("missing_field");
		expect(codeOf({ action: "scroll", snapshotId: "tree", element: 1, amount: 0 })).toBe("invalid_scroll_amount");
		expect(codeOf({ action: "click", snapshotId: "tree", element: 0 })).toBe("invalid_field_value");
	});
});
