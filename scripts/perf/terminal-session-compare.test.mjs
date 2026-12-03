// Copyright The Open Forge contributors.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compareTerminalSessionReports, parseArgs } from "./terminal-session-compare.mjs";

function report(metrics, { fixture = {}, machine = {}, runtime = "node v24.0.0", tools = {} } = {}) {
	return {
		correctness: { ok: true },
		verdict: "ok",
		machine: {
			platform: "darwin",
			osRelease: "25.0.0",
			arch: "arm64",
			cpuModel: "Apple M-test",
			logicalCpuCount: 8,
			totalMemoryBytes: 16 * 1024 ** 3,
			...machine,
		},
		tools: { runtime, ...tools },
		fixture: {
			chunks: 12288,
			chunkLength: 64,
			totalBytes: 786432,
			repeats: 3,
			holdout: false,
			...fixture,
		},
		metrics,
	};
}

function fanoutReport(metrics = {}, options = {}) {
	return report(
		{
			emitMedianMs: 100,
			drainMedianMs: 100,
			dataEventCountMedian: 10,
			fanoutCompressionRatio: 1228.8,
			maxDataEventLength: 65536,
			...metrics,
		},
		options,
	);
}

function ptyReport(metrics = {}, options = {}) {
	const { tools = {}, ...rest } = options;
	options = { ...rest, tools: { nodePty: "@lydell/node-pty 1.0.2", shellSha256: "a".repeat(64), ...tools } };
	return report(
		{
			drainMedianMs: 100,
			rawPtyDataEventCountMedian: 900,
			sessionDataEventCountMedian: 6,
			sessionVsRawEventRatio: 0.0067,
			writeToSessionCompressionRatio: 2048,
			maxDataEventLength: 65536,
			heartbeatDelayMedianMs: 1,
			heartbeatDelayMaxMs: 2,
			...metrics,
		},
		options,
	);
}

function interactiveReport(metrics = {}, options = {}) {
	const { fixture = {}, tools = {}, ...rest } = options;
	const result = report(
		{
			startupTokenMedianMs: 100,
			tailExitMedianMs: 100,
			postTailExitMedianMs: 1,
			dataEventCountMedian: 5,
			rawDataEventCountMedian: 40,
			heartbeatDelayMedianMs: 1,
			heartbeatDelayMaxMs: 2,
			...metrics,
		},
		{ ...rest, tools: { nodePty: "@lydell/node-pty 1.0.2", shellSha256: "a".repeat(64), ...tools } },
	);
	result.fixture = {
		shell: "/bin/zsh",
		shellFamily: "posix",
		home: "isolated",
		cols: 120,
		rows: 30,
		shellArgs: ["-l"],
		tokenLength: 30,
		tailTokenLength: 35,
		rounds: 3,
		holdout: false,
		...fixture,
	};
	return result;
}

describe("terminal session benchmark comparison", () => {
	it("parses baseline/current, tolerance, output and report-only mode", () => {
		expect(
			parseArgs([
				"--baseline",
				"base.json",
				"--current=current.json",
				"--tolerance",
				"0.3",
				"--out",
				"compare.json",
				"--report-only",
			]),
		).toMatchObject({
			baseline: "base.json",
			current: "current.json",
			toleranceRatio: 0.3,
			out: "compare.json",
			reportOnly: true,
		});
	});

	it("marks fanout timing or event-count regression beyond tolerance", () => {
		const result = compareTerminalSessionReports(fanoutReport(), fanoutReport({ drainMedianMs: 131 }), {
			toleranceRatio: 0.25,
		});
		expect(result.kind).toBe("fanout");
		expect(result.metrics.drainMedianMs.status).toBe("regression");
		expect(result.verdict).toBe("regression");
	});

	it("marks real PTY improvement beyond tolerance when nothing regresses", () => {
		const result = compareTerminalSessionReports(ptyReport(), ptyReport({ drainMedianMs: 70 }), {
			toleranceRatio: 0.25,
		});
		expect(result.kind).toBe("pty-flood");
		expect(result.metrics.drainMedianMs.status).toBe("improved");
		expect(result.verdict).toBe("improved");
	});

	it("marks interactive startup, tail-exit or event-count regression beyond tolerance", () => {
		const result = compareTerminalSessionReports(interactiveReport(), interactiveReport({ tailExitMedianMs: 131 }), {
			toleranceRatio: 0.25,
		});
		expect(result.kind).toBe("pty-interactive");
		expect(result.metrics.tailExitMedianMs.status).toBe("regression");
		expect(result.verdict).toBe("regression");
		expect(result.metrics.postTailExitMedianMs).toBeUndefined();
		expect(result.metrics.rawDataEventCountMedian).toBeUndefined();
	});

	it("marks interactive startup improvement beyond tolerance when nothing regresses", () => {
		const result = compareTerminalSessionReports(
			interactiveReport(),
			interactiveReport({ startupTokenMedianMs: 70 }),
			{
				toleranceRatio: 0.25,
			},
		);
		expect(result.metrics.startupTokenMedianMs.status).toBe("improved");
		expect(result.verdict).toBe("improved");
	});

	it("ignores raw PTY chunk-shape noise when session batching is unchanged", () => {
		const result = compareTerminalSessionReports(
			ptyReport(),
			ptyReport({ rawPtyDataEventCountMedian: 450, sessionVsRawEventRatio: 0.0134 }),
			{ toleranceRatio: 0.25 },
		);
		expect(result.verdict).toBe("stable");
		expect(result.metrics.writeToSessionCompressionRatio).toBeUndefined();
	});

	it("marks higher PTY session event count as regression", () => {
		const result = compareTerminalSessionReports(ptyReport(), ptyReport({ sessionDataEventCountMedian: 8 }), {
			toleranceRatio: 0.25,
		});
		expect(result.metrics.sessionDataEventCountMedian.status).toBe("regression");
		expect(result.verdict).toBe("regression");
	});

	it("keeps movement inside tolerance stable", () => {
		const result = compareTerminalSessionReports(
			fanoutReport(),
			fanoutReport({ emitMedianMs: 120, drainMedianMs: 82, dataEventCountMedian: 11 }),
			{ toleranceRatio: 0.25 },
		);
		expect(result.verdict).toBe("stable");
	});

	it("rejects mixed benchmark kinds instead of comparing unlike reports", () => {
		expect(() => compareTerminalSessionReports(fanoutReport(), ptyReport())).toThrow("benchmark kind");
	});

	it("rejects machine, runtime and fixture mismatch instead of comparing unlike workloads", () => {
		expect(() =>
			compareTerminalSessionReports(fanoutReport(), fanoutReport({}, { machine: { cpuModel: "Other CPU" } })),
		).toThrow("machine.cpuModel");
		expect(() =>
			compareTerminalSessionReports(fanoutReport(), fanoutReport({}, { runtime: "node v25.0.0" })),
		).toThrow("tools.runtime");
		expect(() =>
			compareTerminalSessionReports(fanoutReport(), fanoutReport({}, { fixture: { repeats: 5 } })),
		).toThrow("fixture.repeats");
	});

	it("rejects native PTY dependency version mismatch", () => {
		expect(() =>
			compareTerminalSessionReports(ptyReport(), ptyReport({}, { tools: { nodePty: "@lydell/node-pty 1.0.3" } })),
		).toThrow("tools.nodePty");
	});

	it("rejects interactive shell and fixture mismatch instead of comparing unlike workloads", () => {
		expect(() =>
			compareTerminalSessionReports(interactiveReport(), interactiveReport({}, { fixture: { shell: "/bin/tcsh" } })),
		).toThrow("fixture.shell");
		expect(() =>
			compareTerminalSessionReports(interactiveReport(), interactiveReport({}, { fixture: { shellArgs: [] } })),
		).toThrow("fixture.shellArgs");
		expect(() =>
			compareTerminalSessionReports(interactiveReport(), interactiveReport({}, { fixture: { rounds: 1 } })),
		).toThrow("fixture.rounds");
	});

	it("rejects interactive reports without a shell binary digest", () => {
		const malformed = interactiveReport({}, { tools: { shellSha256: "not-a-digest" } });
		expect(() => compareTerminalSessionReports(interactiveReport(), malformed)).toThrow("tools.shellSha256");
	});

	it("rejects malformed interactive fixtures and missing interactive metrics", () => {
		const malformed = interactiveReport();
		malformed.fixture.shellArgs = "-l";
		expect(() => compareTerminalSessionReports(interactiveReport(), malformed)).toThrow("fixture.shellArgs");
		const missing = interactiveReport();
		delete missing.metrics.startupTokenMedianMs;
		expect(() => compareTerminalSessionReports(interactiveReport(), missing)).toThrow("startupTokenMedianMs");
	});

	it("rejects malformed reports and missing required metrics", () => {
		const incorrect = fanoutReport();
		incorrect.correctness.ok = false;
		expect(() => compareTerminalSessionReports(fanoutReport(), incorrect)).toThrow("correctness.ok");
		const missing = fanoutReport();
		delete missing.metrics.dataEventCountMedian;
		expect(() => compareTerminalSessionReports(fanoutReport(), missing)).toThrow("dataEventCountMedian");
		expect(() => compareTerminalSessionReports(fanoutReport(), fanoutReport({ drainMedianMs: 0 }))).toThrow(
			"drainMedianMs current",
		);
	});

	it("runs as a CLI from URL-significant paths and honors report-only exits", () => {
		const root = mkdtempSync(join(tmpdir(), "terminal-session-compare-"));
		try {
			const checkout = join(root, "checkout #hash");
			mkdirSync(checkout, { recursive: true });
			const script = join(checkout, "terminal-session-compare.mjs");
			copyFileSync(fileURLToPath(new URL("./terminal-session-compare.mjs", import.meta.url)), script);
			copyFileSync(fileURLToPath(new URL("./direct-run.mjs", import.meta.url)), join(checkout, "direct-run.mjs"));
			copyFileSync(
				fileURLToPath(new URL("./benchmark-compare.mjs", import.meta.url)),
				join(checkout, "benchmark-compare.mjs"),
			);
			const baselinePath = join(root, "baseline.json");
			const currentPath = join(root, "current.json");
			const out = join(root, "run=compare.json");
			writeFileSync(baselinePath, JSON.stringify(fanoutReport()));
			writeFileSync(currentPath, JSON.stringify(fanoutReport({ dataEventCountMedian: 20 })));
			const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
			const args = [`--baseline=${baselinePath}`, `--current=${currentPath}`, `--out=${out}`];

			const regression = run(...args);
			expect(regression.status).toBe(1);
			expect(regression.stdout).toContain("METRIC terminal-session-compare");
			expect(JSON.parse(readFileSync(out, "utf8")).verdict).toBe("regression");
			expect(existsSync(join(root, "run"))).toBe(false);
			expect(run(...args, "--report-only").status).toBe(0);

			const interactiveBaselinePath = join(root, "interactive-baseline.json");
			const interactiveCurrentPath = join(root, "interactive-current.json");
			writeFileSync(interactiveBaselinePath, JSON.stringify(interactiveReport()));
			writeFileSync(interactiveCurrentPath, JSON.stringify(interactiveReport({ tailExitMedianMs: 200 })));
			const interactiveArgs = [`--baseline=${interactiveBaselinePath}`, `--current=${interactiveCurrentPath}`];
			const interactiveRegression = run(...interactiveArgs);
			expect(interactiveRegression.status).toBe(1);
			expect(interactiveRegression.stdout).toContain('"kind":"pty-interactive"');
			expect(run(...interactiveArgs, "--report-only").status).toBe(0);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
