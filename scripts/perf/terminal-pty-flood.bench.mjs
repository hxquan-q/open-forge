// Copyright The Open Forge contributors.
/**
 * 真实 PTY 输出洪水基准：用 node-pty 直接 spawn 当前 Node 可执行文件，
 * 观察内核/PTY 分块经过 TerminalSession 合批后的事件数、字节完整性、
 * replay 尾部与事件循环心跳。正确性 oracle 不计入计时。
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { cpus, release, tmpdir, totalmem } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import stripAnsi from "strip-ansi";
import { tsImport } from "tsx/esm/api";
import { isDirectRun } from "./direct-run.mjs";
import { median } from "./terminal-output.bench.mjs";

const desktopRequire = createRequire(new URL("../../apps/desktop/package.json", import.meta.url));
const SENTINEL_SCAN_TAIL_LENGTH = 128 * 1024;
const PTY_COLS = 120;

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
	if (options.chunkLength >= PTY_COLS) throw new Error("--chunk-length must be less than the 120-column PTY width");
	if (options.repeats < 1) throw new Error("--repeats must be a positive integer");
	return options;
}

const FILLER_ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";

function makeChunk(index, length) {
	const encoded = `${index.toString(36)}#`;
	if (encoded.length > length) throw new Error("chunk length cannot encode the fixture index");
	let filler = "";
	for (let position = 0; position < length - encoded.length; position += 1) {
		filler += FILLER_ALPHABET[(index + position) % FILLER_ALPHABET.length];
	}
	return encoded + filler;
}

function makeFixture(options) {
	const chunks = Array.from({ length: options.chunks }, (_, index) => makeChunk(index, options.chunkLength));
	const hash = createHash("sha256");
	for (const chunk of chunks) hash.update(chunk);
	const totalBytes = chunks.reduce((total, chunk) => total + chunk.length, 0);
	return {
		chunks,
		totalBytes,
		expectedHash: hash.digest("hex"),
		sentinel: `__OPEN_FORGE_PTY_FLOOD_DONE_${options.chunks}_${options.chunkLength}__`,
	};
}

function childSource(options, sentinel) {
	return `const fs=require("fs");const chunks=${options.chunks};const length=${options.chunkLength};const alphabet=${JSON.stringify(FILLER_ALPHABET)};for(let index=0;index<chunks;index+=1){const encoded=index.toString(36)+"#";let filler="";for(let position=0;position<length-encoded.length;position+=1){filler+=alphabet[(index+position)%alphabet.length];}fs.writeSync(1,encoded+filler+"\\n");}fs.writeSync(1,${JSON.stringify(sentinel)});`;
}

export function probeNodePty() {
	try {
		desktopRequire("@lydell/node-pty");
		return { available: true };
	} catch (error) {
		return { available: false, reason: error instanceof Error ? error.message : String(error) };
	}
}

export function loadNodePty() {
	const probe = probeNodePty();
	if (!probe.available) throw new Error(`node-pty unavailable: ${probe.reason}`);
	return desktopRequire("@lydell/node-pty");
}

export function nodePtyVersion() {
	const packageJson = desktopRequire("@lydell/node-pty/package.json");
	if (typeof packageJson.version !== "string" || packageJson.version.length === 0) {
		throw new Error("@lydell/node-pty package version is unavailable");
	}
	return packageJson.version;
}

function childEnvironment() {
	const env = { PATH: process.env.PATH ?? "" };
	for (const key of ["SYSTEMROOT", "SystemRoot", "WINDIR", "TEMP", "TMP"]) {
		if (process.env[key]) env[key] = process.env[key];
	}
	return env;
}

export function createPtyBackend(pty, raw) {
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
				raw.chunks.push(chunk);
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

export function createSentinelScanner(sentinel) {
	let tail = "";
	let done = false;
	return {
		push(text) {
			if (done) return;
			const combined = tail + text;
			if (combined.includes(sentinel)) done = true;
			tail = combined.slice(-sentinel.length);
		},
		done() {
			return done;
		},
	};
}

export function expectedReplayTail(rawChunks, limit) {
	const retained = [];
	let retainedLength = 0;
	for (const chunk of rawChunks) {
		retained.push(chunk);
		retainedLength += chunk.length;
		while (retainedLength > limit && retained.length > 1) {
			retainedLength -= retained[0].length;
			retained.shift();
		}
	}
	return retained.join("");
}

export function normalizeTerminalPayload(output) {
	let normalized = "";
	for (const char of stripAnsi(output)) {
		const code = char.charCodeAt(0);
		if (code >= 32 && code !== 127) normalized += char;
	}
	return normalized;
}

export function hasDataAfterExit(eventKinds) {
	const exitIndex = eventKinds.indexOf("exit");
	return exitIndex !== -1 && eventKinds.indexOf("data", exitIndex + 1) !== -1;
}

async function measurePtyFlood(TerminalSession, pty, fixture, childScriptPath) {
	const raw = { dataEvents: 0, dataBytes: 0, chunks: [] };
	const heartbeat = startHeartbeat();
	const startedAt = performance.now();
	let child;
	try {
		child = pty.spawn(process.execPath, [childScriptPath], {
			cwd: process.cwd(),
			cols: PTY_COLS,
			rows: 30,
			env: childEnvironment(),
			name: "xterm-256color",
		});
	} catch (error) {
		heartbeat.stop();
		throw error;
	}
	let exit;
	try {
		const backend = createPtyBackend(child, raw);
		const session = new TerminalSession({ id: "pty-flood-bench", backend, backendKind: "local" });
		const scanner = createSentinelScanner(fixture.sentinel);
		const outputParts = [];
		let outputTail = "";
		let dataEvents = 0;
		let dataBytes = 0;
		let maxDataEventLength = 0;
		const eventKinds = [];
		session.subscribe((event) => {
			eventKinds.push(event.kind);
			if (event.kind === "data") {
				dataEvents += 1;
				dataBytes += event.data.length;
				maxDataEventLength = Math.max(maxDataEventLength, event.data.length);
				outputParts.push(event.data);
				outputTail = (outputTail + event.data).slice(-SENTINEL_SCAN_TAIL_LENGTH);
				scanner.push(event.data);
			}
			if (event.kind === "exit") exit = event;
		});
		let normalizedSentinelFound = false;
		let lastNormalizedScanAt = 0;
		const outputIncludesSentinel = () => {
			if (scanner.done()) return true;
			if (!exit || normalizedSentinelFound) return normalizedSentinelFound;
			const now = performance.now();
			if (now - lastNormalizedScanAt < 5) return false;
			lastNormalizedScanAt = now;
			normalizedSentinelFound = normalizeTerminalPayload(outputTail).includes(fixture.sentinel);
			return normalizedSentinelFound;
		};
		await waitFor(() => exit !== undefined && outputIncludesSentinel(), "pty flood drain");
		const drainMs = performance.now() - startedAt;
		const replay = session.replay();
		session.dispose();
		return {
			raw,
			dataEvents,
			dataBytes,
			maxDataEventLength,
			output: outputParts.join(""),
			dataAfterExit: hasDataAfterExit(eventKinds),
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

export function assertBenchmarkSample(sample, fixture, expectedFullOutput) {
	assert.equal(sample.exit?.exitCode, 0, "fixture child must exit successfully");
	assert.ok(!sample.dataAfterExit, "all output must be delivered before the session exit event");
	const normalizedOutput = normalizeTerminalPayload(sample.output);
	const sentinelIndex = normalizedOutput.indexOf(fixture.sentinel);
	assert.ok(
		sentinelIndex >= 0,
		"flood completion sentinel must reach subscribers after terminal control sequences are normalized",
	);
	const payload = normalizedOutput.slice(0, sentinelIndex);
	assert.equal(
		payload,
		expectedFullOutput,
		"normalized session payload must exactly match the deterministic flood oracle",
	);
	assert.equal(
		normalizedOutput.slice(sentinelIndex + fixture.sentinel.length),
		"",
		"no extra printable output may be delivered after the completion sentinel",
	);
	assert.equal(
		createHash("sha256").update(payload).digest("hex"),
		fixture.expectedHash,
		"session byte order must match the deterministic flood oracle",
	);
	assert.ok(sample.dataEvents <= sample.raw.dataEvents, "session batching must not increase raw PTY event count");
	const expectedTail = expectedReplayTail(sample.raw.chunks, 256 * 1024);
	assert.equal(sample.replayTail, expectedTail, "replay tail must match the exact raw-chunk ring-buffer oracle");
	assert.equal(
		sample.replayTruncated,
		expectedTail.length < sample.raw.dataBytes,
		"truncation marker must match whether the raw stream exceeded the retained replay tail",
	);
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
	const childDirectory = await mkdtemp(join(tmpdir(), "open-forge-pty-flood-"));
	const childScriptPath = join(childDirectory, "flood.cjs");
	const drainTimes = [];
	const rawEventCounts = [];
	const sessionEventCounts = [];
	const heartbeatDelays = [];
	let maxDataEventLength = 0;
	let sample;
	const expectedFullOutput = fixture.chunks.join("");
	try {
		await writeFile(childScriptPath, childSource(fixture.options, fixture.sentinel), "utf8");
		for (let index = 0; index < options.repeats; index += 1) {
			sample = await measurePtyFlood(TerminalSession, pty, fixture, childScriptPath);
			assertBenchmarkSample(sample, fixture, expectedFullOutput);
			drainTimes.push(sample.drainMs);
			rawEventCounts.push(sample.raw.dataEvents);
			sessionEventCounts.push(sample.dataEvents);
			heartbeatDelays.push(...sample.heartbeatDelays);
			maxDataEventLength = Math.max(maxDataEventLength, sample.maxDataEventLength);
		}
	} finally {
		await rm(childDirectory, { force: true, recursive: true });
	}
	const rawDataEventCountMedian = median(rawEventCounts);
	const sessionDataEventCountMedian = median(sessionEventCounts);
	const cpuModel = cpus()[0]?.model || "unknown";
	return {
		correctness: {
			ok: true,
			exitZero: true,
			payloadPreserved: true,
			payloadValidation: "normalized-exact",
			outputBeforeExit: true,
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
		tools: { runtime: `node ${process.version}`, nodePty: `@lydell/node-pty ${nodePtyVersion()}` },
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
			maxDataEventLength,
			heartbeatDelayMedianMs: heartbeatDelays.length ? median(heartbeatDelays) : 0,
			heartbeatDelayMaxMs: heartbeatDelays.length ? Math.max(...heartbeatDelays) : 0,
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
