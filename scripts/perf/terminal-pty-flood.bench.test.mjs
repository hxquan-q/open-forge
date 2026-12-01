// Copyright The Open Forge contributors.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
	assertBenchmarkSample,
	createSentinelScanner,
	expectedReplayTail,
	hasDataAfterExit,
	normalizeTerminalPayload,
	parseArgs,
	probeNodePty,
	runBenchmark,
} from "./terminal-pty-flood.bench.mjs";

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
		expect(() => parseArgs(["--chunk-length", "120"])).toThrow("120-column PTY width");
		expect(() => parseArgs(["--bogus"])).toThrow("unknown argument");
	});

	it("detects split sentinels and preserves oracle semantics", () => {
		const scanner = createSentinelScanner("__DONE__");
		scanner.push("abc__DO");
		expect(scanner.done()).toBe(false);
		scanner.push("NE__\u001b[0m");
		expect(scanner.done()).toBe(true);

		expect(normalizeTerminalPayload("aa#000\u001b[0m\r\nbb#000")).toBe("aa#000bb#000");
		expect(hasDataAfterExit(["data", "exit", "data"])).toBe(true);
		expect(hasDataAfterExit(["data", "exit"])).toBe(false);
		expect(expectedReplayTail(["a", "bc", "d"], 3)).toBe("bcd");
		expect(expectedReplayTail(["abcdef"], 3)).toBe("abcdef");
	});

	it("rejects duplicated payloads and data delivered after exit through the benchmark oracle", () => {
		const fixture = {
			chunks: ["aa", "bb"],
			totalBytes: 4,
			expectedHash: createHash("sha256").update("aabb").digest("hex"),
			sentinel: "__DONE__",
		};
		const valid = {
			exit: { exitCode: 0 },
			dataAfterExit: false,
			output: "aa\u001b[31m\rbb__DONE__",
			dataEvents: 1,
			raw: { dataEvents: 1, dataBytes: "aabb__DONE__".length, chunks: ["aabb__DONE__"] },
			replayTail: "aabb__DONE__",
			replayTruncated: false,
		};
		expect(() => assertBenchmarkSample(valid, fixture, "aabb")).not.toThrow();
		expect(() => assertBenchmarkSample({ ...valid, output: "aaaabb__DONE__" }, fixture, "aabb")).toThrow(
			"normalized session payload",
		);
		expect(() => assertBenchmarkSample({ ...valid, output: "aabb__DONE__aabb__DONE__" }, fixture, "aabb")).toThrow(
			"after the completion sentinel",
		);
		expect(() => assertBenchmarkSample({ ...valid, dataAfterExit: true }, fixture, "aabb")).toThrow(
			"before the session exit event",
		);
	});

	it.skipIf(!probeNodePty().available)("preserves a small deterministic flood through a real PTY", async () => {
		const result = await runBenchmark({ chunks: 8192, chunkLength: 64, repeats: 1, holdout: false });
		expect(result.correctness).toMatchObject({
			ok: true,
			exitZero: true,
			payloadPreserved: true,
			outputBeforeExit: true,
		});
		expect(result.metrics.sessionDataEventCountMedian).toBeLessThanOrEqual(result.metrics.rawPtyDataEventCountMedian);
		expect(result.metrics.maxDataEventLength).toBeGreaterThan(0);
		expect(result.metrics.writeToSessionCompressionRatio).toBeGreaterThan(20);
		expect(result.machine.logicalCpuCount).toBeGreaterThan(0);
	});
});
