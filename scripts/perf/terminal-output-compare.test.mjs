// Copyright The Open Forge contributors.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compareTerminalOutputReports, parseArgs } from "./terminal-output-compare.mjs";

function report(metrics = {}) {
	return {
		correctness: { ok: true },
		machine: {
			platform: "darwin",
			osRelease: "25.0.0",
			arch: "arm64",
			cpuModel: "Apple M-test",
			logicalCpuCount: 8,
			totalMemoryBytes: 16 * 1024 ** 3,
		},
		tools: { runtime: "node v24.0.0" },
		fixture: {
			chunks: 12288,
			chunkLength: 64,
			limit: 262144,
			repeats: 3,
			retainedCount: 4096,
			retainedLength: 262144,
			holdout: false,
		},
		metrics: {
			floodPushMedianMs: 100,
			floodPushPerChunkMedianMs: 0.01,
			replayMedianMs: 100,
			retainedLength: 262144,
			...metrics,
		},
	};
}

describe("terminal output benchmark comparison", () => {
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

	it("marks lower-is-better metrics beyond tolerance as regression", () => {
		const result = compareTerminalOutputReports(report(), report({ floodPushMedianMs: 130 }), {
			toleranceRatio: 0.25,
		});
		expect(result.metrics.floodPushMedianMs.status).toBe("regression");
		expect(result.metrics.floodPushMedianMs.ratio).toBeCloseTo(0.3);
		expect(result.verdict).toBe("regression");
	});

	it("marks improvement beyond tolerance only when no metric regresses", () => {
		const result = compareTerminalOutputReports(report(), report({ replayMedianMs: 70 }), { toleranceRatio: 0.25 });
		expect(result.metrics.replayMedianMs.status).toBe("improved");
		expect(result.verdict).toBe("improved");
	});

	it("keeps movement inside tolerance stable", () => {
		const result = compareTerminalOutputReports(report(), report({ floodPushMedianMs: 120, replayMedianMs: 82 }), {
			toleranceRatio: 0.25,
		});
		expect(result.verdict).toBe("stable");
	});

	it("rejects machine, runtime and fixture mismatch instead of comparing unlike workloads", () => {
		const machine = report();
		machine.machine = { ...machine.machine, cpuModel: "Other CPU" };
		expect(() => compareTerminalOutputReports(report(), machine)).toThrow("machine.cpuModel");
		const runtime = report();
		runtime.tools = { runtime: "node v25.0.0" };
		expect(() => compareTerminalOutputReports(report(), runtime)).toThrow("tools.runtime");
		const fixture = report();
		fixture.fixture = { ...fixture.fixture, chunks: 12289 };
		expect(() => compareTerminalOutputReports(report(), fixture)).toThrow("fixture.chunks");
	});

	it("rejects different sampling counts", () => {
		const sampled = report();
		sampled.fixture = { ...sampled.fixture, repeats: 5 };
		expect(() => compareTerminalOutputReports(report(), sampled)).toThrow("fixture.repeats");
	});

	it("rejects reports missing environment metadata", () => {
		const incomplete = report();
		delete incomplete.machine;
		expect(() => compareTerminalOutputReports(report(), incomplete)).toThrow("missing machine");
	});

	it("runs as a CLI and honors report-only exits", () => {
		const root = mkdtempSync(join(tmpdir(), "terminal-output-compare-"));
		try {
			const checkout = join(root, "checkout #hash");
			mkdirSync(checkout, { recursive: true });
			const script = join(checkout, "terminal-output-compare.mjs");
			copyFileSync(fileURLToPath(new URL("./terminal-output-compare.mjs", import.meta.url)), script);
			copyFileSync(fileURLToPath(new URL("./direct-run.mjs", import.meta.url)), join(checkout, "direct-run.mjs"));
			copyFileSync(
				fileURLToPath(new URL("./benchmark-compare.mjs", import.meta.url)),
				join(checkout, "benchmark-compare.mjs"),
			);
			const baselinePath = join(root, "baseline.json");
			const currentPath = join(root, "current.json");
			const out = join(root, "run=compare.json");
			writeFileSync(baselinePath, JSON.stringify(report()));
			writeFileSync(currentPath, JSON.stringify(report({ floodPushMedianMs: 200 })));
			const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
			const args = [`--baseline=${baselinePath}`, `--current=${currentPath}`, `--out=${out}`];

			const regression = run(...args);
			expect(regression.status).toBe(1);
			expect(regression.stdout).toContain("METRIC terminal-output-compare");
			expect(JSON.parse(readFileSync(out, "utf8")).verdict).toBe("regression");
			expect(existsSync(join(root, "run"))).toBe(false);
			expect(run(...args, "--report-only").status).toBe(0);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
