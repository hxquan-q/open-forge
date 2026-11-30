// Copyright The Open Forge contributors.
import { describe, expect, it } from "vitest";
import { validateMarkdownBenchmarkResults } from "./markdown-bench-report.mjs";

describe("markdown benchmark report validation", () => {
	it("accepts results whose streamed final render matches the plain render oracle", () => {
		expect(validateMarkdownBenchmarkResults([
			{ name: "prose", correctness: { matchesPlainRender: true, textContentMatches: true } },
			{ name: "table", correctness: { matchesPlainRender: true, textContentMatches: true } },
		])).toEqual({ scenarioCount: 2, oracle: "pass" });
	});

	it("rejects missing visible text even when element HTML matches after whitespace canonicalization", () => {
		expect(() => validateMarkdownBenchmarkResults([
			{ name: "prose", correctness: { matchesPlainRender: true, textContentMatches: false } },
		])).toThrow("visible text mismatch");
	});

	it("rejects an oracle mismatch with the scenario and first difference", () => {
		expect(() => validateMarkdownBenchmarkResults([
			{ name: "table", correctness: { matchesPlainRender: false, firstDifferenceIndex: 9182 } },
		])).toThrow("markdown benchmark oracle failed for table; first difference index: 9182");
	});

	it("rejects missing oracle evidence instead of treating performance output as sufficient", () => {
		expect(() => validateMarkdownBenchmarkResults([{ name: "code" }])).toThrow("oracle failed for code");
	});
});
