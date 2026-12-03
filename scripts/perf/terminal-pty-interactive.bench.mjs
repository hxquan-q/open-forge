// Copyright The Open Forge contributors.
/**
 * 真实交互 shell PTY 基准：使用生产 shell 解析/终端环境与 TerminalSession，
 * 验证命令写入、变量拼接 token 输出、退出顺序和事件循环余量。
 * 正确性 oracle 不计入计时。
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { cpus, release, tmpdir, totalmem } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { tsImport } from "tsx/esm/api";
import { isDirectRun } from "./direct-run.mjs";
import { median } from "./terminal-output.bench.mjs";
import {
	createPtyBackend,
	loadNodePty,
	nodePtyVersion,
	normalizeTerminalPayload,
	probeNodePty,
} from "./terminal-pty-flood.bench.mjs";

const DEFAULT_TOKEN = "OPENFORGE_INTERACTIVE_SENTINEL";
const HOLDOUT_TOKEN = "OPENFORGE_INTERACTIVE_HOLDOUT_SENTINEL";
const TOKEN_SUFFIX = "_SENTINEL";
const PTY_COLS = 120;
const PTY_ROWS = 30;

export function shellFileSha256(file) {
	return createHash("sha256").update(readFileSync(file)).digest("hex");
}

export function parseArgs(argv) {
	const options = { rounds: 3, out: null, holdout: false, help: false };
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
		if (flag !== "--rounds") throw new Error(`unknown argument: ${arg}`);
		const value = Number(readValue());
		if (!Number.isInteger(value) || value < 1) throw new Error("--rounds must be a positive integer");
		options.rounds = value;
	}
	return options;
}

function shellFileName(file) {
	const separator = Math.max(file.lastIndexOf("/"), file.lastIndexOf("\\"));
	return (separator === -1 ? file : file.slice(separator + 1)).toLowerCase();
}

export function shellFamily(file) {
	const name = shellFileName(file);
	if (["pwsh", "pwsh.exe", "powershell", "powershell.exe"].includes(name)) return "powershell";
	if (name === "cmd.exe" || name === "cmd") return "cmd";
	if (name === "fish") return "fish";
	if (name === "csh" || name === "tcsh") return "csh";
	return "posix";
}

function splitToken(token) {
	if (!/^[A-Z0-9_]+$/.test(token) || !token.endsWith(TOKEN_SUFFIX) || token.length <= TOKEN_SUFFIX.length) {
		throw new Error("interactive token must be an uppercase shell-safe token ending in _SENTINEL");
	}
	return [token.slice(0, -TOKEN_SUFFIX.length), TOKEN_SUFFIX];
}

function tailTokenFor(token) {
	splitToken(token);
	return token.replace(new RegExp(`${TOKEN_SUFFIX}$`), `_TAIL${TOKEN_SUFFIX}`);
}

/**
 * 生成不会在输入 echo 中出现完整 token 的命令：shell 变量片段在源码里分开，
 * 只有执行后的 stdout 拼成完整 token。cmd 必须逐行写入，避免同一行提前展开百分号变量。
 */
export function interactiveInputPlan(family, token, tailToken = tailTokenFor(token)) {
	const [left, right] = splitToken(token);
	const [tailLeft, tailRight] = splitToken(tailToken);
	if (tailRight !== right) throw new Error("interactive tail token must share the token suffix");
	if (family === "powershell") {
		return {
			commandInput: `$of_a='${left}';$of_b='${right}';$of_c='${tailLeft}';Write-Output ($of_a+$of_b)\r`,
			tailInput: "Write-Output ($of_c+$of_b)\r",
			exitInput: "exit\r",
		};
	}
	if (family === "cmd") {
		return {
			commandInput: `set of_a=${left}\rset of_b=${right}\rset of_c=${tailLeft}\recho %of_a%%of_b%\r`,
			tailInput: "echo %of_c%%of_b%\r",
			exitInput: "exit\r",
		};
	}
	if (family === "fish") {
		return {
			commandInput: `set of_a '${left}'; set of_b '${right}'; set of_c '${tailLeft}'; printf '%s%s\\n' $of_a $of_b\r`,
			tailInput: "printf '%s%s\\n' $of_c $of_b\r",
			exitInput: "exit\r",
		};
	}
	if (family === "csh") {
		return {
			commandInput: `set of_a = '${left}'; set of_b = '${right}'; set of_c = '${tailLeft}'; printf '%s%s\\n' "$of_a" "$of_b"\r`,
			tailInput: `printf '%s%s\\n' "$of_c" "$of_b"\r`,
			exitInput: "exit\r",
		};
	}
	return {
		commandInput: `of_a='${left}'; of_b='${right}'; of_c='${tailLeft}'; printf '%s%s\\n' "$of_a" "$of_b"\r`,
		tailInput: `printf '%s%s\\n' "$of_c" "$of_b"\r`,
		exitInput: "exit\r",
	};
}

export function countOccurrences(value, needle) {
	if (!needle) return 0;
	let count = 0;
	let offset = 0;
	while (true) {
		const index = value.indexOf(needle, offset);
		if (index === -1) return count;
		count += 1;
		offset = index + needle.length;
	}
}

export function normalizedTokenCount(output, token) {
	return countOccurrences(normalizeTerminalPayload(output), token);
}

function delay(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(condition, label, timeoutMs = 8_000) {
	const startedAt = performance.now();
	while (!condition()) {
		if (performance.now() - startedAt > timeoutMs) throw new Error(`timed out waiting for ${label}`);
		await delay(1);
	}
}

function startHeartbeat(intervalMs = 5) {
	let running = true;
	let maxDelayMs = 0;
	const delays = [];
	let expected = performance.now() + intervalMs;
	const timer = setInterval(() => {
		const now = performance.now();
		const delayMs = Math.max(0, now - expected);
		delays.push(delayMs);
		maxDelayMs = Math.max(maxDelayMs, delayMs);
		expected = now + intervalMs;
	}, intervalMs);
	return {
		stop() {
			if (!running) return { heartbeatDelayMedianMs: 0, heartbeatDelayMaxMs: 0 };
			running = false;
			clearInterval(timer);
			return { heartbeatDelayMedianMs: median(delays), heartbeatDelayMaxMs: maxDelayMs };
		},
	};
}

const BENCHMARK_SECRET_KEY_PATTERN = /(?:TOKEN|SECRET|PASSWORD|CREDENTIAL|API_KEY|AUTH)/;

/** shell 初始化需要接近生产环境，但 benchmark 命令不需要读取凭据；明显敏感的变量不进被测进程。 */
export function benchmarkTerminalEnvironment(createTerminalEnvironment) {
	const environment = createTerminalEnvironment();
	for (const key of Object.keys(environment)) {
		if (BENCHMARK_SECRET_KEY_PATTERN.test(key)) delete environment[key];
	}
	return environment;
}

/** 交互 shell 会按 HOME/HISTFILE 写历史；benchmark 使用一次性 HOME，并显式摘掉历史文件配置。 */
export function isolateInteractiveEnvironment(environment, home) {
	const isolated = { ...environment, HOME: home };
	for (const key of ["HISTFILE", "HISTFILESIZE", "SAVEHIST"]) delete isolated[key];
	return isolated;
}

async function measureInteractiveRound(TerminalSession, ptyModule, shell, terminalEnvironment, token, tailToken) {
	const isolatedHome = await mkdtemp(join(tmpdir(), "openforge-pty-interactive-"));
	let session;
	let heartbeat;
	try {
		const spawned = ptyModule.spawn(shell.file, [...shell.args], {
			cwd: process.cwd(),
			cols: PTY_COLS,
			rows: PTY_ROWS,
			env: isolateInteractiveEnvironment(terminalEnvironment, isolatedHome),
			name: "xterm-256color",
		});
		const raw = { dataEvents: 0, dataBytes: 0, chunks: [] };
		const backend = createPtyBackend(spawned, raw);
		session = new TerminalSession({ id: "pty-interactive-bench", backend, backendKind: "local" });
		const events = [];
		let output = "";
		let tokenEventIndex = -1;
		let tokenAtMs = 0;
		let tailEventIndex = -1;
		let tailAtMs = 0;
		let exitEventIndex = -1;
		let exitAtMs = 0;
		let exitCode = null;
		let dataEvents = 0;
		let commandStartedAtMs = 0;
		let tailExitStartedAtMs = 0;
		session.subscribe((event) => {
			events.push(event.kind);
			if (event.kind === "data") {
				dataEvents += 1;
				output += event.data;
				if (tokenEventIndex === -1 && normalizedTokenCount(output, token) > 0) {
					tokenEventIndex = events.length - 1;
					tokenAtMs = performance.now() - commandStartedAtMs;
				}
				if (tailEventIndex === -1 && normalizedTokenCount(output, tailToken) > 0) {
					tailEventIndex = events.length - 1;
					tailAtMs = performance.now() - tailExitStartedAtMs;
				}
				return;
			}
			if (event.kind === "exit") {
				exitEventIndex = events.length - 1;
				exitAtMs = performance.now() - tailExitStartedAtMs;
				exitCode = event.exitCode;
			}
		});
		heartbeat = startHeartbeat();
		const plan = interactiveInputPlan(shellFamily(shell.file), token, tailToken);
		assert.ok(!plan.commandInput.includes(token), "input echo must not contain the complete token");
		assert.ok(
			!plan.commandInput.includes(tailToken) && !plan.tailInput.includes(tailToken),
			"input echo must not contain the complete tail token",
		);
		commandStartedAtMs = performance.now();
		session.write(plan.commandInput);
		await waitFor(() => tokenEventIndex !== -1, "interactive shell token");
		tailExitStartedAtMs = performance.now();
		session.write(plan.tailInput);
		session.write(plan.exitInput);
		await waitFor(() => exitEventIndex !== -1, "interactive shell exit");
		const tailExitMs = exitAtMs;
		const postTailExitMs = exitAtMs - tailAtMs;
		const heartbeatMetrics = heartbeat.stop();
		return {
			output,
			tokenAtMs,
			tailExitMs,
			postTailExitMs,
			dataEvents,
			rawDataEvents: raw.dataEvents,
			tokenEventIndex,
			tailEventIndex,
			exitEventIndex,
			exitCode,
			events,
			...heartbeatMetrics,
		};
	} finally {
		heartbeat?.stop();
		session?.dispose();
		await rm(isolatedHome, { recursive: true, force: true });
	}
}

export function summarizeInteractiveMetrics(samples) {
	return {
		startupTokenMedianMs: median(samples.map((sample) => sample.tokenAtMs)),
		tailExitMedianMs: median(samples.map((sample) => sample.tailExitMs)),
		postTailExitMedianMs: median(samples.map((sample) => sample.postTailExitMs)),
		dataEventCountMedian: median(samples.map((sample) => sample.dataEvents)),
		rawDataEventCountMedian: median(samples.map((sample) => sample.rawDataEvents)),
		heartbeatDelayMedianMs: median(samples.map((sample) => sample.heartbeatDelayMedianMs)),
		heartbeatDelayMaxMs: Math.max(...samples.map((sample) => sample.heartbeatDelayMaxMs)),
	};
}

export async function runBenchmark(options) {
	const probe = probeNodePty();
	if (!probe.available) throw new Error(`node-pty unavailable: ${probe.reason}`);
	const [{ TerminalSession }, { createTerminalEnvironment, resolveTerminalShell }] = await Promise.all([
		tsImport("../../apps/desktop/src/main/terminal/terminal-session.ts", import.meta.url),
		tsImport("../../apps/desktop/src/main/terminal/resolve-terminal-shell.ts", import.meta.url),
	]);
	const shell = resolveTerminalShell();
	const family = shellFamily(shell.file);
	const token = options.holdout ? HOLDOUT_TOKEN : DEFAULT_TOKEN;
	const tailToken = tailTokenFor(token);
	const ptyModule = loadNodePty();
	const terminalEnvironment = benchmarkTerminalEnvironment(createTerminalEnvironment);
	const samples = [];
	let sample;
	for (let index = 0; index < options.rounds; index += 1) {
		sample = await measureInteractiveRound(TerminalSession, ptyModule, shell, terminalEnvironment, token, tailToken);
		assert.equal(normalizedTokenCount(sample.output, token), 1, "interactive token must appear exactly once");
		assert.equal(
			normalizedTokenCount(sample.output, tailToken),
			1,
			"interactive tail token must appear exactly once",
		);
		assert.ok(
			sample.tokenEventIndex !== -1 && sample.exitEventIndex > sample.tokenEventIndex,
			"token output must arrive before the exit event",
		);
		assert.ok(
			sample.tailEventIndex !== -1 && sample.exitEventIndex > sample.tailEventIndex,
			"tail output must arrive before the exit event",
		);
		assert.equal(sample.exitCode, 0, "interactive shell must exit successfully");
		samples.push(sample);
	}
	return {
		correctness: {
			ok: true,
			tokenExactlyOnce: true,
			tailExactlyOnce: true,
			outputBeforeExit: true,
			tailBeforeExit: true,
			exitCodeZero: true,
		},
		machine: {
			platform: process.platform,
			osRelease: release(),
			arch: process.arch,
			cpuModel: cpus()[0]?.model || "unknown",
			logicalCpuCount: cpus().length,
			totalMemoryBytes: totalmem(),
		},
		tools: {
			runtime: `node ${process.version}`,
			nodePty: `@lydell/node-pty ${nodePtyVersion()}`,
			shellSha256: shellFileSha256(shell.file),
		},
		fixture: {
			shell: shell.file,
			shellFamily: family,
			home: "isolated",
			cols: PTY_COLS,
			rows: PTY_ROWS,
			shellArgs: [...shell.args],
			tokenLength: token.length,
			tailTokenLength: tailToken.length,
			rounds: options.rounds,
			holdout: options.holdout,
		},
		metrics: summarizeInteractiveMetrics(samples),
		verdict: "ok",
	};
}

function usage() {
	return "node scripts/perf/terminal-pty-interactive.bench.mjs [--rounds 3] [--holdout] [--out file]";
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
		console.log(`METRIC terminal-pty-interactive ${JSON.stringify(result)}`);
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}
