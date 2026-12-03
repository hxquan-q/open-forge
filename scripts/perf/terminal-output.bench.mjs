// Copyright The Open Forge contributors.
/**
 * pi-desktop managed-process flood 的 Open Forge 适配：量化终端小块输出洪水下
 * 尾部 ring buffer 的 push/replay 成本。夹具确定性生成；正确性 oracle 不计入计时。
 */
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { cpus, release, totalmem } from "node:os";
import { performance } from "node:perf_hooks";
import { tsImport } from "tsx/esm/api";
import { isDirectRun } from "./direct-run.mjs";

export function parseArgs(argv) {
	const options = {
		chunks: 12_288,
		chunkLength: 64,
		limit: 256 * 1024,
		repeats: 3,
		out: null,
		holdout: false,
		help: false,
	};
	for (let index = 0; index < argv.length; index += 1) {
		const arg = argv[index];
		if (arg === "--help") {
			options.help = true;
			continue;
		}
		const equalsIndex = arg.indexOf("=");
		const [flag, inline] =
			equalsIndex === -1 ? [arg, undefined] : [arg.slice(0, equalsIndex), arg.slice(equalsIndex + 1)];
		const readValue = () => {
			if (inline !== undefined) return inline;
			index += 1;
			if (index >= argv.length || argv[index].startsWith("--")) throw new Error(`${flag} requires a value`);
			return argv[index];
		};
		if (flag === "--out") {
			options.out = readValue();
			continue;
		}
		if (flag === "--holdout") {
			options.holdout = true;
			continue;
		}
		const numeric = {
			"--chunks": "chunks",
			"--chunk-length": "chunkLength",
			"--limit": "limit",
			"--repeats": "repeats",
		}[flag];
		if (!numeric) throw new Error(`unknown argument: ${arg}`);
		const value = Number(readValue());
		if (!Number.isInteger(value) || value < 1) throw new Error(`${flag} must be a positive integer`);
		options[numeric] = value;
	}
	if (options.holdout) {
		options.chunks += 97;
		options.chunkLength += 3;
	}
	if (options.chunks < 8) throw new Error("--chunks must be at least 8");
	if (options.chunkLength < 8) throw new Error("--chunk-length must be at least 8");
	if (options.limit < options.chunkLength * 2) throw new Error("--limit must hold at least two chunks");
	if (options.repeats < 1) throw new Error("--repeats must be a positive integer");
	return options;
}

export function median(values) {
	const sorted = [...values].sort((left, right) => left - right);
	return sorted[Math.floor(sorted.length / 2)];
}

function makeChunk(index, length) {
	const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";
	let encoded = "";
	for (let value = index; ; value = Math.floor(value / alphabet.length)) {
		encoded = alphabet[value % alphabet.length] + encoded;
		if (value < alphabet.length) break;
	}
	if (encoded.length > length) throw new Error("chunk length cannot encode the fixture index");
	return encoded.padStart(length, alphabet[0]);
}

function makeFixture(options) {
	const chunks = Array.from({ length: options.chunks }, (_, index) => makeChunk(index, options.chunkLength));
	const retainedChunks = [];
	let retainedLength = 0;
	for (const chunk of chunks) {
		retainedChunks.push(chunk);
		retainedLength += chunk.length;
		while (retainedLength > options.limit && retainedChunks.length > 1) {
			retainedLength -= retainedChunks.shift().length;
		}
	}
	const expectedTail = retainedChunks.join("");
	return { chunks, expectedTail, retainedCount: retainedChunks.length, retainedLength };
}

async function measure(repeats, fn) {
	const times = [];
	let result;
	for (let index = 0; index < repeats; index += 1) {
		const startedAt = performance.now();
		result = await fn(index);
		times.push(performance.now() - startedAt);
	}
	return { times, result, medianMs: median(times) };
}

export async function runBenchmark(options) {
	const { OutputRingBuffer } = await tsImport(
		"../../apps/desktop/src/main/terminal/output-ring-buffer.ts",
		import.meta.url,
	);
	const fixture = makeFixture(options);
	const flood = await measure(options.repeats, () => {
		const buffer = new OutputRingBuffer(options.limit);
		for (const chunk of fixture.chunks) buffer.push(chunk);
		return buffer;
	});
	const replay = await measure(options.repeats * 4, () => flood.result.read());
	const output = flood.result.read();
	const expectedTruncated = fixture.chunks.length > fixture.retainedCount;
	assert.equal(output, fixture.expectedTail, "ring buffer tail must match the deterministic flood oracle");
	assert.equal(
		flood.result.isTruncated(),
		expectedTruncated,
		"truncation marker must match the deterministic flood oracle",
	);
	assert.equal(flood.result.length, fixture.retainedLength, "length must match the retained tail");
	flood.result.clear();
	assert.equal(flood.result.read(), "");
	assert.equal(flood.result.isTruncated(), false);
	const cpuModel = cpus()[0]?.model || "unknown";
	return {
		correctness: { ok: true, tailMatchesOracle: true, truncationMarkerMatches: true, clearResets: true },
		machine: {
			platform: process.platform,
			osRelease: release(),
			arch: process.arch,
			cpuModel,
			logicalCpuCount: cpus().length,
			totalMemoryBytes: totalmem(),
		},
		tools: { runtime: `node ${process.version}` },
		fixture: {
			chunks: options.chunks,
			repeats: options.repeats,
			chunkLength: options.chunkLength,
			limit: options.limit,
			retainedCount: fixture.retainedCount,
			retainedLength: fixture.retainedLength,
			holdout: options.holdout,
		},
		metrics: {
			floodPushMedianMs: flood.medianMs,
			floodPushPerChunkMedianMs: flood.medianMs / options.chunks,
			replayMedianMs: replay.medianMs,
			retainedLength: fixture.expectedTail.length,
		},
		verdict: "ok",
	};
}

function usage() {
	return "node scripts/perf/terminal-output.bench.mjs [--chunks 12288] [--chunk-length 64] [--limit 262144] [--repeats 3] [--holdout] [--out file]";
}

if (isDirectRun(import.meta.url)) {
	try {
		const options = parseArgs(process.argv.slice(2));
		if (options.help) {
			console.log(usage());
			process.exit(0);
		}
		const result = await runBenchmark(options);
		if (options.out) await writeFile(options.out, `${JSON.stringify(result, null, 2)}\n`, "utf8");
		console.log(`METRIC terminal-output ${JSON.stringify(result)}`);
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}
