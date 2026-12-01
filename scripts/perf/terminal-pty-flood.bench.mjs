// Copyright The Open Forge contributors.
/**
 * 真实 PTY 输出洪水基准：用 node-pty 直接 spawn 当前 Node 可执行文件，
 * 观察内核/PTY 分块经过 TerminalSession 合批后的事件数、字节完整性、
 * replay 尾部与事件循环心跳。正确性 oracle 不计入计时。
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { cpus, release, totalmem } from "node:os";
import { performance } from "node:perf_hooks";
import { tsImport } from "tsx/esm/api";
import { isDirectRun } from "./direct-run.mjs";
import { median } from "./terminal-output.bench.mjs";

const desktopRequire = createRequire(new URL("../../apps/desktop/package.json", import.meta.url));

export function parseArgs(argv) {
	const options = { chunks: 32_768, chunkLength: 64, repeats: 1, out: null, holdout: false, help: false };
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
		options.chunks += 131;
		options.chunkLength += 7;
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

function childSource(options) {
	return `const fs=require("fs");const chunks=${options.chunks};const length=${options.chunkLength};for(let index=0;index<chunks;index+=1){const encoded=index.toString(36)+"#";fs.writeSync(1,(encoded+"0".repeat(length)).slice(0,length));}`;
}

export function probeNodePty() {
	try {
		desktopRequire("@lydell/node-pty");
		return { available: true };
	} catch (error) {
		return { available: false, reason: error instanceof Error ? error.message : String(error) };
	}
}

function loadNodePty() {
	const probe = probeNodePty();
	if (!probe.available) throw new Error(`node-pty unavailable: ${probe.reason}`);
	return desktopRequire("@lydell/node-pty");
}

function childEnvironment() {
	const env = { PATH: process.env.PATH ?? "" };
	for (const key of ["SYSTEMROOT", "SystemRoot", "WINDIR", "TEMP", "TMP"]) {
		if (process.env[key]) env[key] = process.env[key];
	}
	return env;
}

function createPtyBackend(pty, raw) {
	return {
		write(data) {
			pty.write(data);
		},
		resize(cols, rows) {
			pty.resize(cols, rows);
		},
		foregroundProcess() {},
		kill() {
			try {
				pty.kill("SIGHUP");
			} catch {}
			try {
				pty.destroy?.();
			} catch {}
		},
		onData(listener) {
			const subscription = pty.onData((chunk) => {
				raw.dataEvents += 1;
				raw.dataBytes += chunk.length;
				listener(chunk);
			});
			return () => subscription.dispose();
		},
		onExit(listener) {
			const subscription = pty.onExit((event) => listener(event));
			return () => subscription.dispose();
		},
	};
}

function delay(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(condition, label, timeoutMs = 5_000) {
	const startedAt = performance.now();
	while (!condition()) {
		if (performance.now() - startedAt > timeoutMs) throw new Error(`timed out waiting for ${label}`);
		await delay(1);
	}
}

function startHeartbeat(intervalMs = 5) {
	const delays = [];
	let last = performance.now();
	const timer = setInterval(() => {
		const now = performance.now();
		delays.push(Math.max(0, now - last - intervalMs));
		last = now;
	}, intervalMs);
	return {
		delays,
		stop() {
			clearInterval(timer);
		},
	};
}

async function measurePtyFlood(TerminalSession, pty, fixture) {
	const raw = { dataEvents: 0, dataBytes: 0 };
	const heartbeat = startHeartbeat();
	const startedAt = performance.now();
	const child = pty.spawn(process.execPath, ["-e", childSource(fixture.options)], {
		cwd: process.cwd(),
		cols: 120,
		rows: 30,
		env: childEnvironment(),
		name: "xterm-256color",
	});
	let exit;
	try {
		const backend = createPtyBackend(child, raw);
		const session = new TerminalSession({ id: "pty-flood-bench", backend, backendKind: "local" });
		const hash = createHash("sha256");
		let dataEvents = 0;
		let dataBytes = 0;
		let maxDataEventLength = 0;
		session.subscribe((event) => {
			if (event.kind === "data") {
				dataEvents += 1;
				dataBytes += event.data.length;
				maxDataEventLength = Math.max(maxDataEventLength, event.data.length);
				hash.update(event.data);
			}
			if (event.kind === "exit") exit = event;
		});
		backend.onExit((event) => {
			exit = event;
		});
		await waitFor(() => exit !== undefined && dataBytes === fixture.totalBytes, "pty flood drain");
		const drainMs = performance.now() - startedAt;
		const replay = session.replay();
		session.dispose();
		return {
			raw,
			dataEvents,
			dataBytes,
			maxDataEventLength,
			eventHash: hash.digest("hex"),
			replayTail: replay.data,
			replayTruncated: replay.truncated,
			exit,
			drainMs,
			heartbeatDelays: heartbeat.delays,
		};
	} finally {
		heartbeat.stop();
		try {
			child.kill("SIGHUP");
		} catch {}
		try {
			child.destroy?.();
		} catch {}
	}
}

export async function runBenchmark(options) {
	const probe = probeNodePty();
	if (!probe.available) throw new Error(`node-pty unavailable: ${probe.reason}`);
	const pty = loadNodePty();
	const { TerminalSession } = await tsImport(
		"../../apps/desktop/src/main/terminal/terminal-session.ts",
		import.meta.url,
	);
	const fixture = { ...makeFixture(options), options };
	const drainTimes = [];
	const rawEventCounts = [];
	const sessionEventCounts = [];
	const heartbeatMaxes = [];
	let sample;
	const expectedFullOutput = fixture.chunks.join("");
	for (let index = 0; index < options.repeats; index += 1) {
		sample = await measurePtyFlood(TerminalSession, pty, fixture);
		assert.equal(sample.exit?.exitCode, 0, "fixture child must exit successfully");
		assert.equal(sample.raw.dataBytes, fixture.totalBytes, "raw PTY bytes must match the deterministic flood oracle");
		assert.equal(sample.dataBytes, fixture.totalBytes, "session bytes must reach subscribers exactly once");
		assert.equal(
			sample.eventHash,
			fixture.expectedHash,
			"session byte order must match the deterministic flood oracle",
		);
		assert.ok(sample.dataEvents <= sample.raw.dataEvents, "session batching must not increase raw PTY event count");
		assert.ok(sample.replayTail.length > 0, "replay tail must not be empty");
		assert.ok(sample.replayTail.length <= 256 * 1024, "replay tail must stay within the ring-buffer limit");
		assert.ok(
			expectedFullOutput.endsWith(sample.replayTail),
			"replay tail must be an exact suffix of the flood oracle",
		);
		assert.equal(
			sample.replayTruncated,
			fixture.totalBytes > 256 * 1024,
			"truncation marker must match total flood size",
		);
		drainTimes.push(sample.drainMs);
		rawEventCounts.push(sample.raw.dataEvents);
		sessionEventCounts.push(sample.dataEvents);
		heartbeatMaxes.push(sample.heartbeatDelays.length ? Math.max(...sample.heartbeatDelays) : 0);
	}
	const rawDataEventCountMedian = median(rawEventCounts);
	const sessionDataEventCountMedian = median(sessionEventCounts);
	const cpuModel = cpus()[0]?.model || "unknown";
	return {
		correctness: {
			ok: true,
			exitZero: true,
			bytesExactlyOnce: true,
			orderedHashMatches: true,
			replayTailMatches: true,
		},
		machine: {
			platform: process.platform,
			osRelease: release(),
			arch: process.arch,
			cpuModel,
			logicalCpuCount: cpus().length,
			totalMemoryBytes: totalmem(),
		},
		tools: { runtime: `node ${process.version}`, nodePty: "loaded" },
		fixture: {
			chunks: options.chunks,
			chunkLength: options.chunkLength,
			totalBytes: fixture.totalBytes,
			repeats: options.repeats,
			holdout: options.holdout,
		},
		metrics: {
			drainMedianMs: median(drainTimes),
			rawPtyDataEventCountMedian: rawDataEventCountMedian,
			sessionDataEventCountMedian,
			sessionVsRawEventRatio: sessionDataEventCountMedian / Math.max(1, rawDataEventCountMedian),
			writeToSessionCompressionRatio: options.chunks / Math.max(1, sessionDataEventCountMedian),
			maxDataEventLength: sample.maxDataEventLength,
			heartbeatDelayMedianMs: sample.heartbeatDelays.length ? median(sample.heartbeatDelays) : 0,
			heartbeatDelayMaxMs: Math.max(...heartbeatMaxes),
		},
		verdict: "ok",
	};
}

function usage() {
	return "node scripts/perf/terminal-pty-flood.bench.mjs [--chunks 32768] [--chunk-length 64] [--repeats 1] [--holdout] [--out file]";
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
		console.log(`METRIC terminal-pty-flood ${JSON.stringify(result)}`);
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}
