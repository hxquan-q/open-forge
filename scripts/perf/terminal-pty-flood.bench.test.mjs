// Copyright The Open Forge contributors.
import { describe, expect, it } from "vitest";
import { parseArgs, probeNodePty, runBenchmark } from "./terminal-pty-flood.bench.mjs";

describe("terminal real PTY flood benchmark harness", () => {
	it("parses defaults, explicit sizes and holdout variations", () => {
		expect(parseArgs([])).toMatchObject({ chunks: 32_768, chunkLength: 64, repeats: 1 });
		expect(parseArgs(["--out=run=bench.json"]).out).toBe("run=bench.json");
		expect(parseArgs(["--chunks", "64", "--chunk-length", "16", "--holdout"])).toMatchObject({
			chunks: 195,
			chunkLength: 23,
			holdout: true,
		});
	});

	it("rejects malformed sizes before benchmarking", () => {
		expect(() => parseArgs(["--chunks", "31"])).toThrow("at least 32");
		expect(() => parseArgs(["--chunk-length", "7"])).toThrow("at least 8");
		expect(() => parseArgs(["--bogus"])).toThrow("unknown argument");
	});

	it.skipIf(!probeNodePty().available)("preserves a small deterministic flood through a real PTY", async () => {
		const result = await runBenchmark({ chunks: 8192, chunkLength: 64, repeats: 1, holdout: false });
		expect(result.correctness).toMatchObject({
			ok: true,
			exitZero: true,
			bytesExactlyOnce: true,
			orderedHashMatches: true,
		});
		expect(result.metrics.sessionDataEventCountMedian).toBeLessThanOrEqual(result.metrics.rawPtyDataEventCountMedian);
		expect(result.metrics.maxDataEventLength).toBeGreaterThan(0);
		expect(result.metrics.writeToSessionCompressionRatio).toBeGreaterThan(20);
		expect(result.machine.logicalCpuCount).toBeGreaterThan(0);
	});
});
