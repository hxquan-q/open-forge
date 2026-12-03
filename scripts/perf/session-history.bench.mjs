// Copyright The Open Forge contributors.
/**
 * pi-desktop bench-sessions 的 Open Forge 适配：量化 native conversation
 * 目录索引、整份解析、缓存命中和 append-only 增量读取。夹具生成与正确性
 * 校验不计入计时；held-out 参数只改变尺寸/载荷，不改变测量路径。
 */
import assert from "node:assert/strict";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { tsImport } from "tsx/esm/api";
import { isDirectRun } from "./direct-run.mjs";

export function parseArgs(argv) {
	const options = { sessions: 24, turns: 240, repeats: 7, payloadBytes: 1200, out: null, holdout: false, help: false };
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
			"--sessions": "sessions",
			"--turns": "turns",
			"--repeats": "repeats",
			"--payload-bytes": "payloadBytes",
		}[flag];
		if (!numeric) throw new Error(`unknown argument: ${arg}`);
		const value = Number(readValue());
		if (!Number.isInteger(value) || value < 1) throw new Error(`${flag} must be a positive integer`);
		options[numeric] = value;
	}
	if (options.sessions < 2) throw new Error("--sessions must be at least 2");
	if (options.repeats < 3) throw new Error("--repeats must be at least 3");
	if (options.holdout) {
		options.turns += 37;
		options.payloadBytes += 173;
	}
	return options;
}

export function median(values) {
	const sorted = [...values].sort((left, right) => left - right);
	return sorted[Math.floor(sorted.length / 2)];
}

export function incrementalVerdict(speedup) {
	if (speedup >= 2) return "ship";
	if (speedup >= 1.1) return "keep";
	return "investigate";
}

function started(sessionId, turnId, timestamp) {
	return { type: "turn.started", sessionId, turnId, snapshotId: "snapshot-1", timestamp };
}

function userMessage(sessionId, turnId, text, timestamp) {
	return {
		type: "message.appended",
		sessionId,
		turnId,
		message: { role: "user", content: text, timestamp },
		timestamp,
	};
}

function assistantMessage(sessionId, turnId, text, timestamp) {
	return {
		type: "message.appended",
		sessionId,
		turnId,
		message: {
			role: "assistant",
			content: [{ type: "text", text }],
			api: "openai-responses",
			provider: "openai",
			model: "bench-model",
			usage: {
				input: 1,
				output: 1,
				cacheRead: 0,
				cacheWrite: 0,
				totalTokens: 2,
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
			},
			stopReason: "stop",
			timestamp,
		},
		timestamp,
	};
}

function completed(sessionId, turnId, timestamp) {
	return { type: "turn.completed", sessionId, turnId, stopReason: "stop", timestamp };
}

function makeTurnEvents(sessionId, turnNumber, text) {
	const turnId = `turn-${turnNumber}`;
	const timestamp = turnNumber * 10;
	return [
		started(sessionId, turnId, timestamp),
		userMessage(sessionId, turnId, `question ${turnNumber} ${text}`, timestamp + 1),
		assistantMessage(sessionId, turnId, `answer ${turnNumber} ${text}`, timestamp + 2),
		completed(sessionId, turnId, timestamp + 3),
	];
}

async function appendTurn(repository, state, text) {
	state.turn += 1;
	const result = await repository.append(
		state.sessionId,
		state.version,
		makeTurnEvents(state.sessionId, state.turn, text),
	);
	state.version = result.version;
}

async function measureAsync(repeats, fn) {
	const times = [];
	let result;
	for (let index = 0; index < repeats; index += 1) {
		const startedAt = performance.now();
		result = await fn(index);
		times.push(performance.now() - startedAt);
	}
	return { times, result, medianMs: median(times) };
}

async function measureSync(repeats, fn) {
	return measureAsync(repeats, async (index) => fn(index));
}

export async function runBenchmark(options) {
	const root = await mkdtemp(join(tmpdir(), "openforge-session-history-bench-"));
	const runtimeNode = await tsImport("../../packages/runtime-node/src/conversation/index.ts", import.meta.url);
	const {
		FileConversationRepository,
		FileConversationRuntimeSessionCatalog,
		FileConversationRuntimeSessionFileHistoryReader,
	} = runtimeNode;
	const repository = new FileConversationRepository({ rootDir: root });
	const cwd = join(root, "workspace");
	const payload = "x".repeat(options.payloadBytes);
	const states = [];
	try {
		for (let index = 0; index < options.sessions; index += 1) {
			const sessionId = index === 0 ? "large-session" : `small-${index}`;
			await repository.create({ sessionId, createdAt: 10 + index, cwd });
			const state = { sessionId, version: 0, turn: 0 };
			states.push(state);
			const count = index === 0 ? options.turns : 2;
			for (let turn = 0; turn < count; turn += 1) await appendTurn(repository, state, payload);
		}
		const large = states[0];
		const largePath = repository.resolveConversationPath("large-session");
		const catalog = new FileConversationRuntimeSessionCatalog();
		const cacheless = () => new FileConversationRuntimeSessionFileHistoryReader({ cacheEntries: 0 });
		const cached = new FileConversationRuntimeSessionFileHistoryReader();

		const listColdStart = performance.now();
		const listedCold = await catalog.listSessions(cwd, root);
		const listColdMs = performance.now() - listColdStart;
		const listWarm = await measureAsync(options.repeats, () => catalog.listSessions(cwd, root));
		const initial = cached.read(largePath).history;
		const full = await measureSync(options.repeats, () => cacheless().read(largePath).history);
		const unchanged = await measureSync(options.repeats, () => cached.read(largePath).history);
		const incremental = await measureAsync(options.repeats, async () => {
			await appendTurn(repository, large, payload);
			return cached.read(largePath).history;
		});
		const finalFull = await measureSync(options.repeats, () => cacheless().read(largePath).history);
		await repository.close();

		assert.deepEqual(unchanged.result, initial);
		assert.equal(unchanged.result, initial, "unchanged cached read must preserve history identity");
		assert.deepEqual(incremental.result, finalFull.result, "incremental projection must match a fresh whole read");
		assert.equal(listedCold.length, options.sessions);
		assert.equal(listWarm.result.length, options.sessions);

		const speedup = finalFull.medianMs / Math.max(incremental.medianMs, 0.001);
		const fileSizeBytes = (await stat(largePath)).size;
		return {
			correctness: { ok: true, sessions: listedCold.length, unchangedIdentity: true, incrementalMatchesWhole: true },
			fixture: {
				sessions: options.sessions,
				initialTurns: options.turns,
				finalTurns: large.turn,
				fileSizeBytes,
				holdout: options.holdout,
			},
			metrics: {
				listColdMs,
				listWarmMedianMs: listWarm.medianMs,
				wholeReadMedianMs: full.medianMs,
				unchangedCacheMedianMs: unchanged.medianMs,
				incrementalReadMedianMs: incremental.medianMs,
				finalWholeReadMedianMs: finalFull.medianMs,
				incrementalSpeedup: speedup,
			},
			verdict: incrementalVerdict(speedup),
		};
	} finally {
		await repository.close().catch(() => {});
		await rm(root, { recursive: true, force: true });
	}
}

function usage() {
	return "node scripts/perf/session-history.bench.mjs [--sessions 24] [--turns 240] [--repeats 7] [--payload-bytes 1200] [--holdout] [--out file]";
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
		console.log(`METRIC session-history ${JSON.stringify(result)}`);
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}
