// Copyright The Open Forge contributors.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compareSessionHistoryReports, parseArgs } from "./session-history-compare.mjs";

function report(metrics = {}) {
	return {
		correctness: { ok: true },
		fixture: { sessions: 24, initialTurns: 240, finalTurns: 247, fileSizeBytes: 123456, holdout: false },
		metrics: {
			listWarmMedianMs: 100,
			wholeReadMedianMs: 100,
			unchangedCacheMedianMs: 100,
			incrementalReadMedianMs: 100,
			finalWholeReadMedianMs: 100,
			incrementalSpeedup: 2,
			...metrics,
		},
	};
}

describe("session history benchmark comparison", () => {
	it("parses baseline/current, tolerance, report output and report-only mode", () => {
		expect(
			parseArgs([
				"--baseline",
				"base.json",
				"--current=current.json",
				"--tolerance",
				"0.2",
				"--out",
				"compare.json",
				"--report-only",
			]),
		).toMatchObject({
			baseline: "base.json",
			current: "current.json",
			toleranceRatio: 0.2,
			out: "compare.json",
			reportOnly: true,
		});
	});

	it("rejects missing inputs and malformed options before reading benchmark files", () => {
		expect(() => parseArgs([])).toThrow("baseline");
		expect(() => parseArgs(["--baseline", "base.json"])).toThrow("current");
		expect(() => parseArgs(["--baseline", "base.json", "--current", "cur.json", "--tolerance", "0"])).toThrow(
			"tolerance",
		);
		expect(() => parseArgs(["--baseline", "base.json", "--current", "cur.json", "--bogus"])).toThrow(
			"unknown argument",
		);
	});

	it("marks lower-is-better metrics worse beyond tolerance as regression", () => {
		const result = compareSessionHistoryReports(report(), report({ incrementalReadMedianMs: 116 }), {
			toleranceRatio: 0.1,
		});
		expect(result.metrics.incrementalReadMedianMs.status).toBe("regression");
		expect(result.metrics.incrementalReadMedianMs.ratio).toBeCloseTo(0.16);
		expect(result.verdict).toBe("regression");
	});

	it("marks speedup improvement beyond tolerance as improved when nothing regresses", () => {
		const result = compareSessionHistoryReports(report(), report({ incrementalSpeedup: 2.3 }), {
			toleranceRatio: 0.1,
		});
		expect(result.metrics.incrementalSpeedup.status).toBe("improved");
		expect(result.verdict).toBe("improved");
	});

	it("keeps movement inside tolerance stable", () => {
		const result = compareSessionHistoryReports(
			report(),
			report({ incrementalReadMedianMs: 105, incrementalSpeedup: 1.9 }),
			{ toleranceRatio: 0.1 },
		);
		expect(result.metrics.incrementalReadMedianMs.status).toBe("stable");
		expect(result.metrics.incrementalSpeedup.status).toBe("stable");
		expect(result.verdict).toBe("stable");
	});

	it("rejects fixture shape mismatch instead of comparing unlike workloads", () => {
		const mismatched = report();
		mismatched.fixture = { ...mismatched.fixture, fileSizeBytes: 123457 };
		expect(() => compareSessionHistoryReports(report(), mismatched)).toThrow("fileSizeBytes");
	});

	it("rejects malformed fixture values even when both reports omit the same key", () => {
		const left = report();
		const right = report();
		delete left.fixture.fileSizeBytes;
		delete right.fixture.fileSizeBytes;
		expect(() => compareSessionHistoryReports(left, right)).toThrow("fixture.fileSizeBytes");
	});

	it("rejects zero current session timings as invalid measurements", () => {
		expect(() => compareSessionHistoryReports(report(), report({ incrementalReadMedianMs: 0 }))).toThrow(
			"incrementalReadMedianMs current",
		);
	});

	it("rejects reports with missing required metrics", () => {
		const incomplete = report();
		delete incomplete.metrics.incrementalSpeedup;
		expect(() => compareSessionHistoryReports(report(), incomplete)).toThrow("incrementalSpeedup");
	});

	it("runs as a CLI from URL-significant paths and honors inline values plus report-only exits", () => {
		const root = mkdtempSync(join(tmpdir(), "session-history-compare-"));
		try {
			const checkout = join(root, "checkout #hash");
			mkdirSync(checkout, { recursive: true });
			const script = join(checkout, "session-history-compare.mjs");
			copyFileSync(fileURLToPath(new URL("./session-history-compare.mjs", import.meta.url)), script);
			copyFileSync(fileURLToPath(new URL("./direct-run.mjs", import.meta.url)), join(checkout, "direct-run.mjs"));
			copyFileSync(
				fileURLToPath(new URL("./benchmark-compare.mjs", import.meta.url)),
				join(checkout, "benchmark-compare.mjs"),
			);
			const baselinePath = join(root, "baseline.json");
			const currentPath = join(root, "current.json");
			writeFileSync(baselinePath, JSON.stringify(report()));
			writeFileSync(currentPath, JSON.stringify(report({ incrementalReadMedianMs: 200 })));
			const requestedOut = join(root, "run=compare.json");
			const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
			const cliArgs = [`--baseline=${baselinePath}`, `--current=${currentPath}`, `--out=${requestedOut}`];

			const regression = run(...cliArgs);
			expect(regression.status).toBe(1);
			expect(regression.stdout).toContain("METRIC session-history-compare");
			expect(JSON.parse(readFileSync(requestedOut, "utf8")).verdict).toBe("regression");
			expect(existsSync(join(root, "run"))).toBe(false);

			const reportOnly = run(...cliArgs, "--report-only");
			expect(reportOnly.status).toBe(0);
			expect(reportOnly.stdout).toContain('"verdict":"regression"');
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
