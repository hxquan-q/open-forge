// Copyright The Open Forge contributors.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compareMarkdownRenderReports, parseArgs } from "./markdown-render-compare.mjs";

function scenario(name, values = {}) {
	return {
		name,
		sourceCharacters: 12000,
		updates: 40,
		parseRuns: 41,
		parsedCharacters: 480000,
		commits: 41,
		reactRenderMs: 100,
		p95CommitMs: 10,
		correctness: { matchesPlainRender: true, textContentMatches: true },
		...values,
	};
}

function report(valuesByScenario = {}) {
	const results = ["prose", "table", "code"].map((name) => scenario(name, valuesByScenario[name]));
	return {
		browser: "147.0.0.0",
		browserChannel: "chrome",
		mode: "production-profiling",
		oracle: { scenarioCount: results.length, oracle: "pass" },
		results,
	};
}

describe("markdown render benchmark comparison", () => {
	it("parses comparison options", () => {
		expect(parseArgs(["--baseline", "base.json", "--current=current.json", "--out=run=compare.json"])).toMatchObject({
			baseline: "base.json",
			current: "current.json",
			out: "run=compare.json",
			toleranceRatio: 0.25,
		});
		expect(() => parseArgs(["--baseline", "base.json", "--current", "current.json", "--out="])).toThrow(
			"requires a value",
		);
	});

	it("keeps matching reports stable", () => {
		const result = compareMarkdownRenderReports(report(), report());
		expect(result.verdict).toBe("stable");
		expect(result.scenarios.prose.metrics.reactRenderMs.status).toBe("stable");
		expect(result.environment).toEqual({
			browser: "147.0.0.0",
			browserChannel: "chrome",
			mode: "production-profiling",
		});
	});

	it("marks any scenario lower-is-better regression as an overall regression", () => {
		const result = compareMarkdownRenderReports(report(), report({ table: { reactRenderMs: 116 } }), {
			toleranceRatio: 0.1,
		});
		expect(result.scenarios.table.metrics.reactRenderMs.status).toBe("regression");
		expect(result.scenarios.table.verdict).toBe("regression");
		expect(result.scenarios.prose.verdict).toBe("stable");
		expect(result.verdict).toBe("regression");
	});

	it("treats parse work as noisy batch-size evidence with the configured tolerance", () => {
		const result = compareMarkdownRenderReports(report(), report({ prose: { parseRuns: 42 } }), {
			toleranceRatio: 0.1,
		});
		expect(result.scenarios.prose.metrics.parseRuns.status).toBe("stable");
		expect(result.scenarios.prose.metrics.parseRuns.toleranceRatio).toBe(0.1);
		expect(result.verdict).toBe("stable");
	});

	it("allows zero current work as an improvement when the baseline is positive", () => {
		const result = compareMarkdownRenderReports(report(), report({ prose: { parseRuns: 0, parsedCharacters: 0 } }), {
			toleranceRatio: 0.1,
		});
		expect(result.scenarios.prose.metrics.parseRuns.status).toBe("improved");
		expect(result.verdict).toBe("improved");
	});

	it("keeps exact floating-point tolerance boundaries stable", () => {
		const baseline = report({ prose: { reactRenderMs: 1, p95CommitMs: 1 } });
		const current = report({ prose: { reactRenderMs: 1.1, p95CommitMs: 1.1 } });
		const result = compareMarkdownRenderReports(baseline, current, {
			toleranceRatio: 0.1,
		});
		expect(result.scenarios.prose.metrics.reactRenderMs.status).toBe("stable");
		expect(result.scenarios.prose.metrics.p95CommitMs.status).toBe("stable");
	});

	it("rejects changed workloads instead of comparing unlike scenarios", () => {
		const changed = report({ table: { sourceCharacters: 12001 } });
		expect(() => compareMarkdownRenderReports(report(), changed)).toThrow("sourceCharacters");
	});

	it("rejects changed browser or mode because rendering cost is environment-dependent", () => {
		const changed = report();
		changed.browser = "148.0.0.0";
		expect(() => compareMarkdownRenderReports(report(), changed)).toThrow("browser");
		changed.browser = "147.0.0.0";
		changed.mode = "development";
		expect(() => compareMarkdownRenderReports(report(), changed)).toThrow("mode");
	});

	it("rejects missing scenario oracle evidence before trusting timings", () => {
		const untrusted = report();
		delete untrusted.results[0].correctness;
		expect(() => compareMarkdownRenderReports(report(), untrusted)).toThrow("correctness");
	});

	it("rejects missing or extra scenarios", () => {
		const missing = report();
		missing.results = missing.results.filter((result) => result.name !== "code");
		missing.oracle.scenarioCount = missing.results.length;
		expect(() => compareMarkdownRenderReports(report(), missing)).toThrow("code");
		const extra = report();
		extra.results.push(scenario("extra"));
		extra.oracle.scenarioCount = extra.results.length;
		expect(() => compareMarkdownRenderReports(report(), extra)).toThrow("unexpected scenario extra");
	});

	it("runs as a CLI and switches regression exit with report-only", () => {
		const root = mkdtempSync(join(tmpdir(), "markdown-render-compare-"));
		try {
			const baselinePath = join(root, "baseline.json");
			const currentPath = join(root, "current.json");
			const outPath = join(root, "run=compare.json");
			writeFileSync(baselinePath, JSON.stringify(report()));
			writeFileSync(currentPath, JSON.stringify(report({ code: { p95CommitMs: 20 } })));
			const script = fileURLToPath(new URL("./markdown-render-compare.mjs", import.meta.url));
			const args = [`--baseline=${baselinePath}`, `--current=${currentPath}`, `--out=${outPath}`];
			const regression = spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
			expect(regression.status).toBe(1);
			expect(regression.stdout).toContain("METRIC markdown-render-compare");
			expect(JSON.parse(readFileSync(outPath, "utf8")).verdict).toBe("regression");
			const reportOnly = spawnSync(process.execPath, [script, ...args, "--report-only"], { encoding: "utf8" });
			expect(reportOnly.status).toBe(0);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
