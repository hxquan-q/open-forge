// Copyright The Open Forge contributors.
import { describe, expect, it } from "vitest";
import { median, parseArgs, runBenchmark } from "./terminal-output.bench.mjs";

describe("terminal output benchmark harness", () => {
	it("parses defaults, explicit sizes and holdout variations", () => {
		expect(parseArgs([])).toMatchObject({ chunks: 12_288, chunkLength: 64, limit: 256 * 1024, repeats: 3 });
		expect(parseArgs(["--out=run=bench.json"]).out).toBe("run=bench.json");
		expect(
			parseArgs(["--chunks", "20", "--chunk-length", "16", "--limit", "64", "--repeats", "1", "--holdout"]),
		).toMatchObject({
			chunks: 117,
			chunkLength: 19,
			limit: 64,
			repeats: 1,
			holdout: true,
		});
	});

	it("rejects malformed sizes before benchmarking", () => {
		expect(() => parseArgs(["--chunks", "7"])).toThrow("at least 8");
		expect(() => parseArgs(["--chunk-length", "7"])).toThrow("at least 8");
		expect(() => parseArgs(["--chunk-length", "32", "--limit", "63"])).toThrow("at least two chunks");
		expect(() => parseArgs(["--bogus"])).toThrow("unknown argument");
		expect(() => parseArgs(["--chunk-length", "16", "--limit", "32", "--holdout"])).toThrow("at least two chunks");
	});

	it("runs the correctness oracle on a small deterministic flood", async () => {
		const result = await runBenchmark({ chunks: 24, chunkLength: 16, limit: 64, repeats: 1, holdout: false });
		expect(result.correctness).toMatchObject({ ok: true, tailMatchesOracle: true, truncationMarkerMatches: true });
		expect(result.fixture.retainedCount).toBe(4);
		expect(result.metrics.retainedLength).toBe(64);
		expect(result.metrics.floodPushMedianMs).toBeGreaterThanOrEqual(0);
		expect(result.fixture.repeats).toBe(1);
		expect(result.machine.logicalCpuCount).toBeGreaterThan(0);
		expect(result.tools.runtime).toMatch(/^node v/);
	});

	it("keeps median stable", () => {
		expect(median([9, 1, 5])).toBe(5);
	});
});
