// Copyright The Open Forge contributors.

import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { compareDesktopScanReports, parseArgs } from "./desktop-scan-compare.mjs";

const tempDirs = [];

afterEach(() => {
	while (tempDirs.length > 0) rmSync(tempDirs.pop(), { recursive: true, force: true });
});

function warmReport(overrides = {}) {
	const report = {
		schemaVersion: 1,
		tool: "scripts/perf/desktop-baseline.mjs",
		units: { time: "ms", memory: "bytes" },
		tools: { runtime: "node v-test" },
		machine: {
			platform: "darwin",
			osRelease: "25.0.0",
			arch: "arm64",
			cpuModel: "Apple M-test",
			logicalCpuCount: 10,
			totalMemoryBytes: 32 * 1024 ** 3,
		},
		parameters: { runs: 3, scanRoot: "~/repo", keyword: "TODO" },
		scan: {
			walk: {
				method: "node:fs readdirSync recursive walk",
				skippedDirectories: [".git", "node_modules"],
				files: 100,
				directories: 12,
				samplesMs: [120, 40, 42],
				firstRest: { firstMs: 120, restSamplesMs: [40, 42], restSummary: { n: 2, p50: 40, p95: 42 } },
			},
			search: {
				available: true,
				tool: "rg",
				version: "14.1.1",
				arguments: ["--no-config", "--files-with-matches", "--fixed-strings", "-e", "TODO"],
				matchedFiles: 8,
				samplesMs: [220, 100, 102],
				firstRest: { firstMs: 220, restSamplesMs: [100, 102], restSummary: { n: 2, p50: 100, p95: 102 } },
			},
		},
	};
	const result = structuredClone(report);
	for (const [key, value] of Object.entries(overrides)) result[key] = value;
	return result;
}

function withScan(report, walkP50 = undefined, searchP50 = undefined) {
	const result = structuredClone(report);
	for (const [scan, value] of [
		[result.scan.walk, walkP50],
		[result.scan.search, searchP50],
	]) {
		if (value === undefined) continue;
		scan.samplesMs = [scan.samplesMs[0], value, value];
		scan.firstRest.restSamplesMs = [value, value];
		scan.firstRest.restSummary.p50 = value;
		scan.firstRest.restSummary.p95 = value;
	}
	return result;
}

describe("desktop scan compare args", () => {
	it("rejects overwriting an input report with comparison output", () => {
		expect(() => parseArgs(["--baseline", "a.json", "--current", "b.json", "--out", "a.json"])).toThrow(
			"--out must not overwrite --baseline",
		);
		const dir = mkdtempSync(join(tmpdir(), "of-compare-out-link-"));
		tempDirs.push(dir);
		writeFileSync(join(dir, "base.json"), "{}");
		symlinkSync(join(dir, "base.json"), join(dir, "linked.json"));
		expect(() =>
			parseArgs(["--baseline", join(dir, "base.json"), "--current", "b.json", "--out", join(dir, "linked.json")]),
		).toThrow("--out must not overwrite --baseline");
	});

	it("uses a conservative scan-noise tolerance by default", () => {
		expect(parseArgs(["--baseline", "a.json", "--current", "b.json"])).toMatchObject({
			baseline: "a.json",
			current: "b.json",
			toleranceRatio: 0.2,
			reportOnly: false,
		});
	});
});

describe("compareDesktopScanReports", () => {
	it("keeps same-workload warm timings within tolerance stable", () => {
		const result = compareDesktopScanReports(warmReport(), withScan(warmReport(), 44, 108));
		expect(result.verdict).toBe("stable");
		expect(result.metrics.walkWarmP50Ms.status).toBe("stable");
		expect(result.metrics.searchWarmP50Ms.status).toBe("stable");
	});

	it("treats a zero warm current measurement as improvement when baseline is positive", () => {
		const result = compareDesktopScanReports(warmReport(), withScan(warmReport(), 0, 0));
		expect(result.metrics.walkWarmP50Ms.status).toBe("improved");
		expect(result.metrics.searchWarmP50Ms.status).toBe("improved");
		expect(result.verdict).toBe("improved");
	});

	it("reports regression when either warm scan median worsens beyond tolerance", () => {
		const result = compareDesktopScanReports(warmReport(), withScan(warmReport(), 49, 100));
		expect(result.metrics.walkWarmP50Ms.status).toBe("regression");
		expect(result.metrics.searchWarmP50Ms.status).toBe("stable");
		expect(result.verdict).toBe("regression");
	});

	it("reports improvement when a warm scan median improves beyond tolerance", () => {
		const result = compareDesktopScanReports(warmReport(), withScan(warmReport(), 40, 75));
		expect(result.metrics.searchWarmP50Ms.status).toBe("improved");
		expect(result.verdict).toBe("improved");
	});

	it("rejects machine, scan root, keyword, and workload mismatches", () => {
		const machine = warmReport();
		machine.machine = { ...machine.machine, logicalCpuCount: 12 };
		expect(() => compareDesktopScanReports(warmReport(), machine)).toThrow("machine.logicalCpuCount");

		const runtime = warmReport();
		runtime.tools.runtime = "node v-other";
		expect(() => compareDesktopScanReports(warmReport(), runtime)).toThrow("tools.runtime");

		const files = warmReport();
		files.scan.walk.files = 101;
		expect(() => compareDesktopScanReports(warmReport(), files)).toThrow("scan.walk.files");

		const keyword = warmReport();
		keyword.parameters.keyword = "FIXME";
		expect(() => compareDesktopScanReports(warmReport(), keyword)).toThrow("parameters.keyword");
	});

	it("rejects malformed machine fields and negative timing samples", () => {
		const badMachine = warmReport();
		badMachine.machine.logicalCpuCount = "12";
		expect(() => compareDesktopScanReports(warmReport(), badMachine)).toThrow("machine.logicalCpuCount");

		const negativeSample = warmReport();
		negativeSample.scan.walk.samplesMs[1] = -1;
		expect(() => compareDesktopScanReports(warmReport(), negativeSample)).toThrow("samplesMs");
	});

	it("rejects warm summaries inconsistent with their raw rest samples", () => {
		const inconsistent = warmReport();
		inconsistent.scan.walk.firstRest.restSummary.p50 = 999;
		expect(() => compareDesktopScanReports(warmReport(), inconsistent)).toThrow("must summarize restSamplesMs");

		const detached = warmReport();
		detached.scan.walk.firstRest.restSamplesMs = [40, 43];
		detached.scan.walk.firstRest.restSummary.p95 = 43;
		expect(() => compareDesktopScanReports(warmReport(), detached)).toThrow("must equal the trailing samples");
	});

	it("rejects reports without comparable warm samples or search availability", () => {
		const missingRest = warmReport();
		missingRest.scan.walk.firstRest.restSummary = null;
		expect(() => compareDesktopScanReports(warmReport(), missingRest)).toThrow("restSummary");

		const noSearch = warmReport();
		noSearch.scan.search.available = false;
		expect(() => compareDesktopScanReports(warmReport(), noSearch)).toThrow("search.available");
	});
});

describe("desktop scan compare cli", () => {
	function writeReports(dir, baseline, current) {
		const baselinePath = join(dir, "baseline.json");
		const currentPath = join(dir, "current.json");
		writeFileSync(baselinePath, JSON.stringify(baseline));
		writeFileSync(currentPath, JSON.stringify(current));
		return [baselinePath, currentPath];
	}

	function copyCli(dir) {
		for (const name of [
			"desktop-scan-compare.mjs",
			"benchmark-compare.mjs",
			"baseline-stats.mjs",
			"direct-run.mjs",
		]) {
			copyFileSync(join("scripts/perf", name), join(dir, name));
		}
		return join(dir, "desktop-scan-compare.mjs");
	}

	it("writes machine-readable output and returns zero for stable comparisons", () => {
		const dir = mkdtempSync(join(tmpdir(), "of-scan-compare-"));
		tempDirs.push(dir);
		const cli = copyCli(dir);
		const [baselinePath, currentPath] = writeReports(dir, warmReport(), warmReport());
		const outPath = join(dir, "run=compare.json");
		const result = spawnSync(
			process.execPath,
			[cli, "--baseline", baselinePath, "--current", currentPath, "--out", outPath],
			{
				encoding: "utf8",
			},
		);
		expect(result.status).toBe(0);
		expect(result.stdout).toContain("METRIC desktop-scan-compare");
		expect(JSON.parse(readFileSync(outPath, "utf8")).verdict).toBe("stable");
	});

	it("exits one on regression unless report-only is requested", () => {
		const dir = mkdtempSync(join(tmpdir(), "of-scan-regression-"));
		tempDirs.push(dir);
		const cli = copyCli(dir);
		const [baselinePath, currentPath] = writeReports(dir, warmReport(), withScan(warmReport(), 60, 140));
		const regression = spawnSync(process.execPath, [cli, "--baseline", baselinePath, "--current", currentPath], {
			encoding: "utf8",
		});
		expect(regression.status).toBe(1);
		expect(regression.stdout).toContain('"verdict":"regression"');
		const reportOnly = spawnSync(
			process.execPath,
			[cli, "--baseline", baselinePath, "--current", currentPath, "--report-only"],
			{ encoding: "utf8" },
		);
		expect(reportOnly.status).toBe(0);
	});
});
