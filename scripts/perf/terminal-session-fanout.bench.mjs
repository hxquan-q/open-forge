// Copyright The Open Forge contributors.
/**
 * TerminalSession 输出 fanout 基准：量化高频小块输出经过主进程合批后
 * 发给订阅者的事件数、字节完整性与退出前 flush 顺序。正确性 oracle 不计入计时。
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { cpus, release, totalmem } from "node:os";
import { performance } from "node:perf_hooks";
import { tsImport } from "tsx/esm/api";
import { isDirectRun } from "./direct-run.mjs";
import { median } from "./terminal-output.bench.mjs";

export function parseArgs(argv) {
	const options = { chunks: 12_288, chunkLength: 64, repeats: 3, out: null, holdout: false, help: false };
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
		const numeric = { "--chunks": "chunks", "--chunk-length": "chunkLength", "--repeats": "repeats" }[flag];
		if (!numeric) throw new Error(`unknown argument: ${arg}`);
		const value = Number(readValue());
		if (!Number.isInteger(value) || value < 1) throw new Error(`${flag} must be a positive integer`);
		options[numeric] = value;
	}
	if (options.holdout) {
		options.chunks += 31;
		options.chunkLength += 5;
	}
	if (options.chunks < 32) throw new Error("--chunks must be at least 32");
	if (options.chunkLength < 8) throw new Error("--chunk-length must be at least 8");
	if (options.repeats < 1) throw new Error("--repeats must be a positive integer");
	return options;
}

function makeChunk(index, length) {
	const encoded = `${index.toString(36)}#`;
	if (encoded.length > length) throw new Error("chunk length cannot encode the fixture index");
	return (encoded + "0".repeat(length)).slice(0, length);
}

function makeFixture(options) {
	const chunks = Array.from({ length: options.chunks }, (_, index) => makeChunk(index, options.chunkLength));
	const hash = createHash("sha256");
	for (const chunk of chunks) hash.update(chunk);
	return {
		chunks,
		totalBytes: chunks.reduce((total, chunk) => total + chunk.length, 0),
		expectedHash: hash.digest("hex"),
	};
}

function createFakeBackend() {
	const dataListeners = new Set();
	const exitListeners = new Set();
	return {
		write() {},
		resize() {},
		foregroundProcess() {},
		kill() {},
		onData(listener) {
			dataListeners.add(listener);
			return () => dataListeners.delete(listener);
		},
		onExit(listener) {
			exitListeners.add(listener);
			return () => exitListeners.delete(listener);
		},
		emitData(chunk) {
			for (const listener of [...dataListeners]) listener(chunk);
		},
		emitExit(event) {
			for (const listener of [...exitListeners]) listener(event);
		},
	};
}

function delay(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(condition, label) {
	const startedAt = performance.now();
	while (!condition()) {
		if (performance.now() - startedAt > 1_000) throw new Error(`timed out waiting for ${label}`);
		await delay(1);
	}
}

async function measureFanout(TerminalSession, fixture) {
	const backend = createFakeBackend();
	const session = new TerminalSession({ id: "fanout-bench", backend, backendKind: "local" });
	const hash = createHash("sha256");
	let dataEvents = 0;
	let dataBytes = 0;
	let maxDataEventLength = 0;
	session.subscribe((event) => {
		if (event.kind !== "data") return;
		dataEvents += 1;
		dataBytes += event.data.length;
		maxDataEventLength = Math.max(maxDataEventLength, event.data.length);
		hash.update(event.data);
	});
	const startedAt = performance.now();
	for (const chunk of fixture.chunks) backend.emitData(chunk);
	const emitMs = performance.now() - startedAt;
	await waitFor(() => dataBytes === fixture.totalBytes, "terminal fanout drain");
	const drainMs = performance.now() - startedAt;
	const replay = session.replay();
	session.dispose();
	return {
		dataEvents,
		dataBytes,
		maxDataEventLength,
		eventHash: hash.digest("hex"),
		replayTail: replay.data,
		replayTruncated: replay.truncated,
		emitMs,
		drainMs,
	};
}

async function verifyExitFlush(TerminalSession) {
	const backend = createFakeBackend();
	const session = new TerminalSession({ id: "fanout-exit", backend, backendKind: "local" });
	const events = [];
	session.subscribe((event) => events.push(event));
	backend.emitData("first");
	backend.emitData("tail");
	backend.emitExit({ exitCode: 0 });
	session.dispose();
	const data = events.filter((event) => event.kind === "data").map((event) => event.data);
	assert.deepEqual(data, ["first", "tail"], "exit must flush pending output before the exit event");
	const kinds = events.map((event) => event.kind);
	assert.ok(kinds.indexOf("exit") > kinds.lastIndexOf("data"), "exit event must follow all output");
}

export async function runBenchmark(options) {
	const { TerminalSession } = await tsImport(
		"../../apps/desktop/src/main/terminal/terminal-session.ts",
		import.meta.url,
	);
	const fixture = makeFixture(options);
	const emitTimes = [];
	const drainTimes = [];
	const eventCounts = [];
	const expectedTail = fixture.chunks.slice(-Math.floor((256 * 1024) / options.chunkLength)).join("");
	const minimumCompression = 20;
	let sample;
	for (let index = 0; index < options.repeats; index += 1) {
		sample = await measureFanout(TerminalSession, fixture);
		assert.equal(sample.dataBytes, fixture.totalBytes, "all flooded bytes must reach subscribers exactly once");
		assert.equal(
			sample.eventHash,
			fixture.expectedHash,
			"subscriber byte order must match the deterministic flood oracle",
		);
		assert.ok(
			sample.dataEvents <= Math.max(2, Math.floor(options.chunks / minimumCompression)),
			`fanout compression must be at least ${minimumCompression}x`,
		);
		assert.equal(sample.replayTail, expectedTail, "replay tail must match the ring-buffer oracle");
		assert.equal(
			sample.replayTruncated,
			fixture.totalBytes > 256 * 1024,
			"truncation marker must match total flood size",
		);
		emitTimes.push(sample.emitMs);
		drainTimes.push(sample.drainMs);
		eventCounts.push(sample.dataEvents);
	}
	await verifyExitFlush(TerminalSession);
	const dataEventCountMedian = median(eventCounts);
	const cpuModel = cpus()[0]?.model || "unknown";
	return {
		correctness: { ok: true, bytesExactlyOnce: true, orderedHashMatches: true, exitFlushesTail: true },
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
			chunkLength: options.chunkLength,
			totalBytes: fixture.totalBytes,
			repeats: options.repeats,
			holdout: options.holdout,
		},
		metrics: {
			emitMedianMs: median(emitTimes),
			drainMedianMs: median(drainTimes),
			dataEventCountMedian,
			fanoutCompressionRatio: options.chunks / dataEventCountMedian,
			maxDataEventLength: sample.maxDataEventLength,
		},
		verdict: "ok",
	};
}

function usage() {
	return "node scripts/perf/terminal-session-fanout.bench.mjs [--chunks 12288] [--chunk-length 64] [--repeats 3] [--holdout] [--out file]";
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
		console.log(`METRIC terminal-session-fanout ${JSON.stringify(result)}`);
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}
