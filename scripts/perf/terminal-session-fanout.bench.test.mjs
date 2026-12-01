// Copyright The Open Forge contributors.
import { describe, expect, it } from "vitest";
import { parseArgs, runBenchmark } from "./terminal-session-fanout.bench.mjs";

describe("terminal session fanout benchmark harness", () => {
	it("parses defaults, explicit sizes and holdout variations", () => {
		expect(parseArgs([])).toMatchObject({ chunks: 12_288, chunkLength: 64, repeats: 3 });
		expect(parseArgs(["--out=run=bench.json"]).out).toBe("run=bench.json");
		expect(parseArgs(["--chunks", "64", "--chunk-length", "16", "--repeats", "1", "--holdout"])).toMatchObject({
			chunks: 95,
			chunkLength: 21,
			repeats: 1,
			holdout: true,
		});
	});

	it("rejects malformed sizes before benchmarking", () => {
		expect(() => parseArgs(["--chunks", "31"])).toThrow("at least 32");
		expect(() => parseArgs(["--chunk-length", "7"])).toThrow("at least 8");
		expect(() => parseArgs(["--bogus"])).toThrow("unknown argument");
	});

	it("compresses a deterministic flood while preserving bytes and exit flush", async () => {
		const result = await runBenchmark({ chunks: 2048, chunkLength: 16, repeats: 1, holdout: false });
		expect(result.correctness).toMatchObject({
			ok: true,
			bytesExactlyOnce: true,
			orderedHashMatches: true,
			exitFlushesTail: true,
		});
		expect(result.metrics.dataEventCountMedian).toBeLessThan(2048 / 20);
		expect(result.metrics.fanoutCompressionRatio).toBeGreaterThan(20);
		expect(result.metrics.maxDataEventLength).toBeGreaterThan(0);
		expect(result.fixture.repeats).toBe(1);
		expect(result.machine.logicalCpuCount).toBeGreaterThan(0);
		expect(result.tools.runtime).toMatch(/^node v/);
	});
});
