// Copyright The Open Forge contributors.
import { describe, expect, it } from "vitest";
import { incrementalVerdict, median, parseArgs } from "./session-history.bench.mjs";

describe("session history benchmark harness", () => {
	it("parses defaults, explicit sizes and holdout variations", () => {
		expect(parseArgs([])).toMatchObject({ sessions: 24, turns: 240, repeats: 7, payloadBytes: 1200 });
		expect(parseArgs(["--out=run=bench.json"]).out).toBe("run=bench.json");
		expect(
			parseArgs(["--sessions", "3", "--turns=12", "--repeats", "5", "--payload-bytes=10", "--holdout"]),
		).toMatchObject({
			sessions: 3,
			turns: 49,
			repeats: 5,
			payloadBytes: 183,
			holdout: true,
		});
	});

	it("rejects malformed sizes before doing expensive fixture work", () => {
		expect(() => parseArgs(["--sessions", "1"])).toThrow("at least 2");
		expect(() => parseArgs(["--repeats", "2"])).toThrow("at least 3");
		expect(() => parseArgs(["--turns", "0"])).toThrow("positive integer");
		expect(() => parseArgs(["--bogus"])).toThrow("unknown argument");
	});

	it("keeps median and verdict calculation stable", () => {
		expect(median([9, 1, 5])).toBe(5);
		expect(incrementalVerdict(2)).toBe("ship");
		expect(incrementalVerdict(1.2)).toBe("keep");
		expect(incrementalVerdict(0.9)).toBe("investigate");
	});
});
