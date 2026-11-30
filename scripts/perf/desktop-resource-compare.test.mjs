// Copyright The Open Forge contributors.

import { spawnSync } from "node:child_process";
import { copyFileSync, linkSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { summarize } from "./baseline-stats.mjs";
import { compareDesktopResourceReports, parseArgs } from "./desktop-resource-compare.mjs";

const STARTUP_METHOD = "log-marker:content-frame-visible";
const tempDirs = [];

afterEach(() => {
	while (tempDirs.length > 0) rmSync(tempDirs.pop(), { recursive: true, force: true });
});

function summary(n, p50, overrides = {}) {
	return {
		n,
		min: overrides.min ?? p50,
		p50,
		p95: overrides.p95 ?? p50,
		max: overrides.max ?? p50,
		mean: overrides.mean ?? p50,
	};
}

function metricSet({
	startup = 1000,
	internal = 820,
	firstRenderer = 700,
	idleTotal = 500_000_000,
	sessionsTotal = null,
} = {}) {
	const metrics = {
		[`startup.${STARTUP_METHOD}.externalMs`]: startup,
		[`startup.${STARTUP_METHOD}.internalDurationMs`]: internal,
		"startup.firstRendererObservedMs": firstRenderer,
	};
	for (const prefix of ["idle", ...(sessionsTotal === null ? [] : ["sessions"])]) {
		const totalMemory = prefix === "idle" ? idleTotal : sessionsTotal;
		for (const [type, count, memoryRatio] of [
			["main", 1, 0.2],
			["renderer", 2, 0.5],
			["gpu", 1, 0.2],
			["utility", 1, 0.1],
			["other", 0, 0],
			["total", 5, 1],
		]) {
			metrics[`${prefix}.${type}.count`] = count;
			metrics[`${prefix}.${type}.workingSetBytes`] = Math.round(totalMemory * memoryRatio);
			metrics[`${prefix}.${type}.privateBytes`] = Math.round(totalMemory * memoryRatio * 0.8);
		}
	}
	return metrics;
}

function resourceReport(overrides = {}) {
	const metrics = metricSet();
	const run = {
		startup: { method: STARTUP_METHOD },
		metrics,
	};
	const report = {
		schemaVersion: 1,
		tool: "scripts/perf/desktop-baseline.mjs",
		units: { time: "ms", memory: "bytes" },
		machine: {
			platform: "darwin",
			osRelease: "25.0.0",
			arch: "arm64",
			cpuModel: "Apple M-test",
			logicalCpuCount: 10,
			totalMemoryBytes: 32 * 1024 ** 3,
		},
		commit: { sha: "base", trackedChanges: 0 },
		app: { form: "dev-dist", path: "~/repo/apps/desktop", electronVersion: "39.0.0" },
		tools: {
			runtime: "node v-test",
			processSampler: "ps -A -o pid,ppid,rss,args",
			rg: "14.1.1",
		},
		parameters: {
			runs: 3,
			sessions: 0,
			idleMs: 1000,
			startupTimeoutMs: 15000,
			fallbackLogGraceMs: 12000,
			pollIntervalMs: 250,
			cooldownMs: 1000,
			maxRelativeRange: 0.4,
		},
		isolation: {
			childEnvOverrides: ["HOME", "VETTA_HOME"],
			childEnvRemovedPrefixes: ["VETTA_", "ELECTRON_"],
			electronSwitches: ["--user-data-dir=<run>/electron-user-data"],
		},
		runs: [structuredClone(run), structuredClone(run), structuredClone(run)],
		summary: {
			runCount: 3,
			startupMethods: { [STARTUP_METHOD]: 3 },
			summary: Object.fromEntries(Object.entries(metrics).map(([key, value]) => [key, summary(3, value)])),
			variation: {},
			maxRelativeRange: 0.4,
		},
	};
	const result = structuredClone(report);
	for (const [key, value] of Object.entries(overrides)) result[key] = value;
	return result;
}

function replaceMetric(report, key, value) {
	const result = structuredClone(report);
	for (const run of result.runs) run.metrics[key] = value;
	result.summary.summary[key] = summary(3, value);
	return result;
}

function scaleMemoryMetrics(report, prefix, ratio) {
	const result = structuredClone(report);
	for (const key of Object.keys(result.summary.summary)) {
		if (!key.startsWith(`${prefix}.`) || (!key.endsWith("workingSetBytes") && !key.endsWith("privateBytes")))
			continue;
		for (const run of result.runs) run.metrics[key] = Math.round(run.metrics[key] * ratio);
		result.summary.summary[key] = summary(3, Math.round(result.summary.summary[key].p50 * ratio));
	}
	return result;
}

function refreshSummary(report) {
	report.summary.summary = summarize(report.runs.map((run) => run.metrics));
	return report;
}

function withStartupMethod(report, method) {
	const result = structuredClone(report);
	for (const run of result.runs) {
		delete run.metrics[`startup.${STARTUP_METHOD}.externalMs`];
		delete run.metrics[`startup.${STARTUP_METHOD}.internalDurationMs`];
		run.startup.method = method;
		run.metrics[`startup.${method}.externalMs`] = 1000;
		run.metrics[`startup.${method}.internalDurationMs`] = 820;
	}
	result.summary.startupMethods = { [method]: result.parameters.runs };
	return refreshSummary(result);
}

function withoutMetric(report, key) {
	const result = structuredClone(report);
	for (const run of result.runs) delete run.metrics[key];
	delete result.summary.summary[key];
	return result;
}

describe("desktop resource compare args", () => {
	it("rejects overwriting an input report with comparison output", () => {
		expect(() => parseArgs(["--baseline", "a.json", "--current", "b.json", "--out", "a.json"])).toThrow(
			"--out must not overwrite --baseline",
		);
		const dir = mkdtempSync(join(tmpdir(), "of-resource-out-link-"));
		tempDirs.push(dir);
		writeFileSync(join(dir, "base.json"), "{}");
		symlinkSync(join(dir, "base.json"), join(dir, "linked.json"));
		expect(() =>
			parseArgs(["--baseline", join(dir, "base.json"), "--current", "b.json", "--out", join(dir, "linked.json")]),
		).toThrow("--out must not overwrite --baseline");
		linkSync(join(dir, "base.json"), join(dir, "hardlinked.json"));
		expect(() =>
			parseArgs([
				"--baseline",
				join(dir, "base.json"),
				"--current",
				"b.json",
				"--out",
				join(dir, "hardlinked.json"),
			]),
		).toThrow("--out must not overwrite --baseline");
	});

	it("uses conservative timing and memory noise tolerances by default", () => {
		expect(parseArgs(["--baseline", "a.json", "--current", "b.json"])).toMatchObject({
			baseline: "a.json",
			current: "b.json",
			toleranceRatio: 0.2,
			memoryToleranceRatio: 0.5,
			reportOnly: false,
		});
		expect(parseArgs(["--baseline", "a.json", "--current", "b.json", "--memory-tolerance", "0.6"])).toMatchObject({
			memoryToleranceRatio: 0.6,
		});
		expect(() => parseArgs(["--baseline", "a.json", "--current", "b.json", "--memory-tolerance"])).toThrow(
			"--memory-tolerance requires a value",
		);
	});
});

describe("compareDesktopResourceReports", () => {
	it("keeps same-workload startup and memory medians within tolerance stable", () => {
		const current = replaceMetric(resourceReport(), `startup.${STARTUP_METHOD}.externalMs`, 1100);
		const result = compareDesktopResourceReports(resourceReport(), current);
		expect(result.verdict).toBe("stable");
		expect(result.metrics.startupExternalP50Ms.status).toBe("stable");
		expect(result.metrics.idleTotalWorkingSetP50Bytes.status).toBe("stable");
	});

	it("keeps moderate working-set noise stable while startup timing remains strict", () => {
		const memoryNoisy = scaleMemoryMetrics(resourceReport(), "idle", 1.28);
		expect(compareDesktopResourceReports(resourceReport(), memoryNoisy).verdict).toBe("stable");

		const startup = replaceMetric(resourceReport(), `startup.${STARTUP_METHOD}.externalMs`, 1250);
		expect(compareDesktopResourceReports(resourceReport(), startup).metrics.startupExternalP50Ms.status).toBe(
			"regression",
		);
	});

	it("reports regression when startup or memory worsens beyond tolerance", () => {
		const startup = replaceMetric(resourceReport(), `startup.${STARTUP_METHOD}.externalMs`, 1250);
		expect(compareDesktopResourceReports(resourceReport(), startup).verdict).toBe("regression");

		const memory = scaleMemoryMetrics(resourceReport(), "idle", 1.6);
		const result = compareDesktopResourceReports(resourceReport(), memory);
		expect(result.metrics.idleTotalWorkingSetP50Bytes.status).toBe("regression");
		expect(result.verdict).toBe("regression");
	});

	it("reports improvement when a compared median improves beyond tolerance", () => {
		const current = scaleMemoryMetrics(resourceReport(), "idle", 0.4);
		const result = compareDesktopResourceReports(resourceReport(), current);
		expect(result.metrics.idleTotalWorkingSetP50Bytes.status).toBe("improved");
		expect(result.verdict).toBe("improved");
	});

	it("compares session memory only when both reports measured sessions", () => {
		const withSessions = (sessionsTotal) => {
			const report = resourceReport();
			report.parameters.sessions = 2;
			const metrics = metricSet({ sessionsTotal });
			report.runs = report.runs.map((run) => ({ ...run, metrics: structuredClone(metrics) }));
			report.summary.summary = Object.fromEntries(
				Object.entries(metrics).map(([key, value]) => [key, summary(3, value)]),
			);
			return report;
		};
		const result = compareDesktopResourceReports(withSessions(600_000_000), withSessions(700_000_000));
		expect(result.metrics.sessionsTotalWorkingSetP50Bytes.status).toBe("stable");

		const missing = withoutMetric(withSessions(600_000_000), "sessions.total.workingSetBytes");
		expect(() => compareDesktopResourceReports(withSessions(600_000_000), missing)).toThrow(
			"sessions.total.workingSetBytes",
		);
	});

	it("rejects machine, application, runtime, parameter, and startup-method mismatches", () => {
		const machine = resourceReport();
		machine.machine = { ...machine.machine, logicalCpuCount: 12 };
		expect(() => compareDesktopResourceReports(resourceReport(), machine)).toThrow("machine.logicalCpuCount");

		const app = resourceReport();
		app.app = { ...app.app, electronVersion: "40.0.0" };
		expect(() => compareDesktopResourceReports(resourceReport(), app)).toThrow("app.electronVersion");

		const runtime = resourceReport();
		runtime.tools.runtime = "node v-other";
		expect(() => compareDesktopResourceReports(resourceReport(), runtime)).toThrow("tools.runtime");

		const idle = resourceReport();
		idle.parameters.idleMs = 2000;
		expect(() => compareDesktopResourceReports(resourceReport(), idle)).toThrow("parameters.idleMs");

		const narrowerGrace = resourceReport();
		narrowerGrace.parameters.fallbackLogGraceMs = 11_000;
		expect(() => compareDesktopResourceReports(resourceReport(), narrowerGrace)).toThrow(
			"parameters.fallbackLogGraceMs",
		);

		const method = resourceReport();
		method.summary.startupMethods = { "log-marker:boot-frame-visible": 3 };
		expect(() => compareDesktopResourceReports(resourceReport(), method)).toThrow("startupMethods");
	});

	it("treats missing legacy grace as equivalent only when the explicit grace reaches the startup timeout", () => {
		const legacy = resourceReport();
		delete legacy.parameters.fallbackLogGraceMs;
		const capped = resourceReport();
		capped.parameters.fallbackLogGraceMs = 15_000;
		expect(compareDesktopResourceReports(legacy, capped).verdict).toBe("stable");

		const widerThanTimeout = resourceReport();
		widerThanTimeout.parameters.fallbackLogGraceMs = 20_000;
		expect(compareDesktopResourceReports(legacy, widerThanTimeout).verdict).toBe("stable");

		const narrower = resourceReport();
		expect(() => compareDesktopResourceReports(legacy, narrower)).toThrow("parameters.fallbackLogGraceMs");
	});

	it("accepts reports that differ only in the variation annotation threshold", () => {
		const current = resourceReport();
		current.parameters.maxRelativeRange = 0.8;
		current.summary.maxRelativeRange = 0.8;
		expect(compareDesktopResourceReports(resourceReport(), current).verdict).toBe("stable");
	});

	it("omits optional metrics that are unavailable in both reports", () => {
		const baseline = withoutMetric(
			withoutMetric(resourceReport(), `startup.${STARTUP_METHOD}.internalDurationMs`),
			"idle.total.privateBytes",
		);
		const current = withoutMetric(
			withoutMetric(resourceReport(), `startup.${STARTUP_METHOD}.internalDurationMs`),
			"idle.total.privateBytes",
		);
		const result = compareDesktopResourceReports(baseline, current);
		expect(result.verdict).toBe("stable");
		expect(result.metrics.startupInternalP50Ms).toBeUndefined();
		expect(result.metrics.idleTotalPrivateP50Bytes).toBeUndefined();
	});

	it("omits the auxiliary first-renderer metric when any run lacks that observation", () => {
		const current = resourceReport();
		delete current.runs[0].metrics["startup.firstRendererObservedMs"];
		refreshSummary(current);
		const result = compareDesktopResourceReports(resourceReport(), current);
		expect(result.verdict).toBe("stable");
		expect(result.metrics.firstRendererObservedP50Ms).toBeUndefined();
	});

	it("rejects individually valid reports that use different startup methods", () => {
		const boot = withStartupMethod(resourceReport(), "log-marker:boot-frame-visible");
		expect(() => compareDesktopResourceReports(resourceReport(), boot)).toThrow("startupMethods");
	});

	it("rejects process-count drift instead of interpreting it as a performance trend", () => {
		const drift = replaceMetric(resourceReport(), "idle.renderer.count", 3);
		expect(() => compareDesktopResourceReports(resourceReport(), drift)).toThrow("idle.renderer.count");
	});

	it("rejects malformed reports and summaries inconsistent with run metrics", () => {
		const badMemoryUnit = resourceReport();
		badMemoryUnit.units.memory = "kilobytes";
		expect(() => compareDesktopResourceReports(resourceReport(), badMemoryUnit)).toThrow("units.memory");

		const inconsistent = resourceReport();
		inconsistent.summary.summary["idle.total.workingSetBytes"].p50 = 1;
		expect(() => compareDesktopResourceReports(resourceReport(), inconsistent)).toThrow("must summarize run metrics");

		const multipleMethods = resourceReport();
		multipleMethods.runs[0].startup.method = "first-renderer-process";
		multipleMethods.summary.startupMethods = { [STARTUP_METHOD]: 2, "first-renderer-process": 1 };
		expect(() => compareDesktopResourceReports(resourceReport(), multipleMethods)).toThrow(
			"exactly one startup method",
		);
	});

	it("rejects session metrics whose presence contradicts the requested session count", () => {
		const unexpected = resourceReport();
		unexpected.runs = unexpected.runs.map((run) => ({
			...run,
			metrics: { ...run.metrics, "sessions.total.count": 5 },
		}));
		unexpected.summary.summary["sessions.total.count"] = summary(3, 5);
		expect(() => compareDesktopResourceReports(resourceReport(), unexpected)).toThrow(
			"must not contain sessions metrics",
		);

		const missing = resourceReport();
		missing.parameters.sessions = 2;
		expect(() => compareDesktopResourceReports(resourceReport(), missing)).toThrow("must contain sessions metrics");
	});
});

describe("desktop resource compare cli", () => {
	function writeReports(dir, baseline, current) {
		const baselinePath = join(dir, "baseline.json");
		const currentPath = join(dir, "current.json");
		writeFileSync(baselinePath, JSON.stringify(baseline));
		writeFileSync(currentPath, JSON.stringify(current));
		return [baselinePath, currentPath];
	}

	function copyCli(dir) {
		for (const name of [
			"desktop-resource-compare.mjs",
			"benchmark-compare.mjs",
			"baseline-stats.mjs",
			"direct-run.mjs",
		]) {
			copyFileSync(join("scripts/perf", name), join(dir, name));
		}
		return join(dir, "desktop-resource-compare.mjs");
	}

	it("writes machine-readable output and returns zero for stable comparisons", () => {
		const dir = mkdtempSync(join(tmpdir(), "of-resource-compare-"));
		tempDirs.push(dir);
		const cli = copyCli(dir);
		const [baselinePath, currentPath] = writeReports(dir, resourceReport(), resourceReport());
		const outPath = join(dir, "run=compare.json");
		const result = spawnSync(
			process.execPath,
			[cli, "--baseline", baselinePath, "--current", currentPath, "--out", outPath],
			{
				encoding: "utf8",
			},
		);
		expect(result.status).toBe(0);
		expect(result.stdout).toContain("METRIC desktop-resource-compare");
		expect(JSON.parse(readFileSync(outPath, "utf8")).verdict).toBe("stable");
	});

	it("exits one on regression unless report-only is requested", () => {
		const dir = mkdtempSync(join(tmpdir(), "of-resource-regression-"));
		tempDirs.push(dir);
		const cli = copyCli(dir);
		const regressionReport = scaleMemoryMetrics(resourceReport(), "idle", 1.8);
		const [baselinePath, currentPath] = writeReports(dir, resourceReport(), regressionReport);
		const regression = spawnSync(process.execPath, [cli, "--baseline", baselinePath, "--current", currentPath], {
			encoding: "utf8",
		});
		expect(regression.status).toBe(1);
		expect(regression.stdout).toContain('"verdict":"regression"');
		const reportOnly = spawnSync(
			process.execPath,
			[cli, "--baseline", baselinePath, "--current", currentPath, "--report-only"],
			{
				encoding: "utf8",
			},
		);
		expect(reportOnly.status).toBe(0);
	});
});
