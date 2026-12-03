// Copyright The Open Forge contributors.
import { EventEmitter } from "node:events";
import { accessSync, constants, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
	createIsolatedEnv,
	findStartupBootSignal,
	findStartupContentSignal,
	measureScan,
	parseCliArgs,
	registerTerminationHandlers,
	resolveStartupObservation,
	startupReadinessDeadline,
	summarizeFirstRestSamples,
} from "./desktop-baseline.mjs";

function commandOnPath(command) {
	const extensions = process.platform === "win32" ? (process.env.PATHEXT ?? ".EXE;.CMD;.BAT;.COM").split(";") : [""];
	for (const pathEntry of (process.env.PATH ?? "").split(delimiter)) {
		if (!pathEntry && process.platform === "win32") continue;
		const directory = pathEntry || ".";
		for (const extension of extensions) {
			try {
				const candidate = join(directory, `${command}${extension}`);
				if (!statSync(candidate).isFile()) continue;
				accessSync(candidate, constants.X_OK);
				return true;
			} catch {
				// 继续检查 PATH 中的其他扩展或目录。
			}
		}
	}
	return false;
}

describe("startup paint log signals", () => {
	const stamp = (time, text) => `[2026-11-06T10:00:${time}.000+08:00] [info] [main] ${text}`;

	it("recognizes hidden-skipped content as a readiness signal without waiting for timeout", () => {
		const log = stamp(
			"02",
			"renderer content paint skipped while hidden { durationMs: 1800, result: 'skipped-hidden' }",
		);
		expect(findStartupContentSignal(log)).toMatchObject({
			result: "skipped-hidden",
			method: "log-marker:content-paint-skipped-hidden",
			marker: { internalDurationMs: 1800 },
		});
	});

	it("prefers the first content terminal signal and recognizes hidden-skipped boot fallback", () => {
		const content = [
			stamp("02", "renderer content frame visible { durationMs: 1500, result: 'painted' }"),
			stamp("03", "renderer content paint skipped while hidden { durationMs: 1600, result: 'skipped-hidden' }"),
		].join("\n");
		expect(findStartupContentSignal(content)?.method).toBe("log-marker:content-frame-visible");
		const boot = stamp(
			"01",
			"renderer boot paint skipped while hidden { durationMs: 250, result: 'skipped-hidden' }",
		);
		expect(findStartupBootSignal(boot)).toMatchObject({
			result: "skipped-hidden",
			method: "log-marker:boot-paint-skipped-hidden",
		});
	});
});

describe("startup observation resolution", () => {
	it("records hidden content signals as their own startup method", () => {
		const startup = resolveStartupObservation({
			contentSignal: {
				method: "log-marker:content-paint-skipped-hidden",
				marker: { externalMs: 1800, internalDurationMs: 1700 },
			},
			bootSignal: null,
			firstRendererObservedMs: 900,
			contentPaint: "skipped-hidden",
			startupTimeoutMs: 20_000,
		});
		expect(startup).toMatchObject({
			method: "log-marker:content-paint-skipped-hidden",
			externalMs: 1800,
			internalDurationMs: 1700,
			firstRendererObservedMs: 900,
		});
	});

	it("falls back from content timeout to boot or renderer observations", () => {
		const boot = resolveStartupObservation({
			contentSignal: { method: null, marker: { externalMs: 10_000, internalDurationMs: 10_000 } },
			bootSignal: {
				method: "log-marker:boot-paint-skipped-hidden",
				marker: { externalMs: 600, internalDurationMs: 500 },
			},
			firstRendererObservedMs: 500,
			contentPaint: "timeout",
			startupTimeoutMs: 20_000,
		});
		expect(boot).toMatchObject({ method: "log-marker:boot-paint-skipped-hidden", externalMs: 600 });
		const renderer = resolveStartupObservation({
			contentSignal: null,
			bootSignal: null,
			firstRendererObservedMs: 500,
			contentPaint: "not-observed",
			startupTimeoutMs: 20_000,
		});
		expect(renderer).toMatchObject({ method: "first-renderer-process", externalMs: 500 });
	});
});

describe("startup fallback deadline", () => {
	it("bounds log-marker waiting after the renderer process appears", () => {
		expect(startupReadinessDeadline(100_000, 2_000, 5_000)).toBe(7_000);
		expect(startupReadinessDeadline(5_000, 2_000, 12_000)).toBe(5_000);
		expect(startupReadinessDeadline(100_000, null, 12_000)).toBe(100_000);
		expect(startupReadinessDeadline(100_000, 2_000)).toBe(14_000);
	});
});

describe("scan first/rest summary", () => {
	it("keeps the first sample separate from subsequent steadier samples", () => {
		expect(summarizeFirstRestSamples([100, 40, 42, 44])).toMatchObject({
			firstMs: 100,
			restSamplesMs: [40, 42, 44],
			restSummary: { n: 3, min: 40, p50: 42, p95: 44, max: 44 },
		});
	});

	it("reports no rest summary for a single sample and rejects invalid input", () => {
		expect(summarizeFirstRestSamples([12])).toEqual({ firstMs: 12, restSamplesMs: [], restSummary: null });
		expect(() => summarizeFirstRestSamples([])).toThrow("non-empty");
		expect(() => summarizeFirstRestSamples([Number.NaN])).toThrow("finite");
	});
});

describe("scan report contract", () => {
	it("attaches first/rest summaries to the actual walk output", () => {
		const root = mkdtempSync(join(tmpdir(), "of-scan-contract-"));
		try {
			writeFileSync(join(root, "needle.txt"), "TODO\n");
			const scan = measureScan(root, 3, "TODO");
			expect(scan.walk.samplesMs).toHaveLength(3);
			expect(scan.walk.firstRest.firstMs).toBe(scan.walk.samplesMs[0]);
			expect(scan.walk.firstRest.restSamplesMs).toEqual(scan.walk.samplesMs.slice(1));
			expect(scan.walk.firstRest.restSummary.n).toBe(2);
			if (commandOnPath("rg")) {
				expect(scan.search.available).toBe(true);
				expect(scan.search.arguments).toContain("--no-config");
			} else {
				expect(scan.search.available).toBe(false);
				expect(scan.search.reason).toContain("rg was not found");
			}
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("ignores user ripgrep config while measuring search", () => {
		const root = mkdtempSync(join(tmpdir(), "of-scan-no-config-"));
		const previousConfig = process.env.RIPGREP_CONFIG_PATH;
		try {
			writeFileSync(join(root, "needle.txt"), "TODO\n");
			writeFileSync(join(root, "ripgrep.conf"), "--glob\n!needle.txt\n");
			process.env.RIPGREP_CONFIG_PATH = join(root, "ripgrep.conf");
			const scan = measureScan(root, 3, "TODO");
			if (!commandOnPath("rg")) {
				expect(scan.search.available).toBe(false);
				expect(scan.search.reason).toContain("rg was not found");
				return;
			}
			expect(scan.search.available).toBe(true);
			expect(scan.search.matchedFiles).toBe(1);
		} finally {
			if (previousConfig === undefined) delete process.env.RIPGREP_CONFIG_PATH;
			else process.env.RIPGREP_CONFIG_PATH = previousConfig;
			rmSync(root, { recursive: true, force: true });
		}
	});
});

describe("desktop baseline termination", () => {
	it.each([
		["SIGINT", 130],
		["SIGTERM", 143],
	])("waits for cleanup before exiting on %s", async (signal, exitCode) => {
		const target = Object.assign(new EventEmitter(), { exit: vi.fn() });
		const exited = new Promise((resolve) => target.exit.mockImplementation(resolve));
		let finishCleanup;
		const pending = new Promise((resolve) => {
			finishCleanup = resolve;
		});
		const cleanup = vi.fn(() => pending);
		const remove = registerTerminationHandlers(() => cleanup, target);
		try {
			target.emit(signal);
			await Promise.resolve();
			expect(cleanup).toHaveBeenCalledOnce();
			expect(target.exit).not.toHaveBeenCalled();
			finishCleanup();
			await exited;
			expect(target.exit).toHaveBeenCalledWith(exitCode);
		} finally {
			remove();
		}
	});

	it("shares pending cleanup across repeated termination signals", async () => {
		const target = Object.assign(new EventEmitter(), { exit: vi.fn() });
		const exited = new Promise((resolve) => target.exit.mockImplementation(resolve));
		let finishCleanup;
		const pending = new Promise((resolve) => {
			finishCleanup = resolve;
		});
		const cleanup = vi.fn(() => pending);
		const remove = registerTerminationHandlers(() => cleanup, target);
		try {
			target.emit("SIGTERM");
			target.emit("SIGINT");
			target.emit("SIGTERM");
			await Promise.resolve();
			expect(cleanup).toHaveBeenCalledOnce();
			expect(target.exit).not.toHaveBeenCalled();
			finishCleanup();
			await exited;
			expect(target.exit).toHaveBeenCalledExactlyOnceWith(143);
		} finally {
			remove();
		}
		expect(target.listenerCount("SIGINT")).toBe(0);
		expect(target.listenerCount("SIGTERM")).toBe(0);
	});
});

describe("desktop baseline cli args", () => {
	it("applies defaults", () => {
		const options = parseCliArgs(["--data-dir", "/tmp/perf"]);
		expect(options).toMatchObject({
			runs: 3,
			sessions: 0,
			dataDir: "/tmp/perf",
			app: null,
			out: null,
			scanRoot: null,
			keyword: "TODO",
			fallbackLogGraceMs: 12_000,
			help: false,
		});
	});

	it("accepts both --flag value and --flag=value forms", () => {
		const options = parseCliArgs([
			"--runs=5",
			"--sessions",
			"2",
			"--app=C:\\Apps\\OpenForge.exe",
			"--out",
			"/tmp/out.json",
			"--scan-root=/work/sample",
			"--keyword=needle",
			"--idle-ms=0",
			"--fallback-log-grace-ms=7000",
			"--max-relative-range",
			"0.15",
		]);
		expect(options).toMatchObject({
			runs: 5,
			sessions: 2,
			app: "C:\\Apps\\OpenForge.exe",
			out: "/tmp/out.json",
			scanRoot: "/work/sample",
			keyword: "needle",
			idleMs: 0,
			fallbackLogGraceMs: 7000,
			maxRelativeRange: 0.15,
		});
	});

	it("enforces the minimum run count and integer values", () => {
		expect(() => parseCliArgs(["--runs", "2"])).toThrow("at least 3");
		expect(() => parseCliArgs(["--runs", "3.5"])).toThrow("non-negative integer");
		expect(() => parseCliArgs(["--sessions", "-1"])).toThrow("non-negative integer");
		expect(() => parseCliArgs(["--sessions=-1"])).toThrow("non-negative integer");
		expect(() => parseCliArgs(["--startup-timeout-ms", "0"])).toThrow("positive");
		expect(() => parseCliArgs(["--max-relative-range", "abc"])).toThrow("non-negative number");
	});

	it("rejects timer values above the setTimeout limit", () => {
		expect(() => parseCliArgs(["--idle-ms", "2147483648"])).toThrow("--idle-ms must be <= 2147483647");
		expect(() => parseCliArgs(["--startup-timeout-ms=2147483648"])).toThrow(
			"--startup-timeout-ms must be <= 2147483647",
		);
		expect(parseCliArgs(["--idle-ms", "2147483647"]).idleMs).toBe(2147483647);
	});

	it("rejects unknown flags and missing values", () => {
		expect(() => parseCliArgs(["--bogus"])).toThrow("unknown argument");
		expect(() => parseCliArgs(["--data-dir"])).toThrow("requires a value");
		expect(() => parseCliArgs(["--data-dir", "--runs"])).toThrow("requires a value");
		expect(() => parseCliArgs(["--data-dir="])).toThrow("requires a value");
		expect(parseCliArgs(["-h"]).help).toBe(true);
	});
});

describe("isolated child env", () => {
	it("drops host VETTA_/ELECTRON_ keys and points state at the run directory", () => {
		const env = createIsolatedEnv(
			{
				PATH: "/usr/bin",
				HOME: "/home/dev",
				VETTA_HOME: "/home/dev/.openforge",
				VETTA_CONFIG_DIR: ".openforge-dev",
				VETTA_DESKTOP_DEV_URL: "http://127.0.0.1:3020",
				ELECTRON_RUN_AS_NODE: "1",
				UNDEFINED_KEY: undefined,
			},
			{ vettaHome: "/tmp/p/vh", userDataDir: "/tmp/p/ud", homeDir: "/tmp/p/home", platform: "linux" },
		);
		expect(env).toEqual({
			PATH: "/usr/bin",
			HOME: "/tmp/p/home",
			VETTA_HOME: "/tmp/p/vh",
			VETTA_DESKTOP_USER_DATA_DIR: "/tmp/p/ud",
			XDG_CONFIG_HOME: "/tmp/p/home/.config",
			XDG_DATA_HOME: "/tmp/p/home/.local/share",
			XDG_CACHE_HOME: "/tmp/p/home/.cache",
			XDG_STATE_HOME: "/tmp/p/home/.local/state",
		});
	});

	it("overrides USERPROFILE and app data roots on win32 regardless of key case", () => {
		const env = createIsolatedEnv(
			{
				Path: "C:\\Windows",
				UserProfile: "C:\\Users\\dev",
				vetta_home: "C:\\Users\\dev\\.openforge",
				AppData: "C:\\Users\\dev\\AppData\\Roaming",
				LOCALAPPDATA: "C:\\Users\\dev\\AppData\\Local",
				Node_Options: "--require C:\\hook.js",
			},
			{ vettaHome: "D:\\p\\vh", userDataDir: "D:\\p\\ud", homeDir: "D:\\p\\home", platform: "win32" },
		);
		expect(env).toEqual({
			Path: "C:\\Windows",
			HOME: "D:\\p\\home",
			USERPROFILE: "D:\\p\\home",
			VETTA_HOME: "D:\\p\\vh",
			VETTA_DESKTOP_USER_DATA_DIR: "D:\\p\\ud",
			APPDATA: "D:\\p\\home\\AppData\\Roaming",
			LOCALAPPDATA: "D:\\p\\home\\AppData\\Local",
		});
	});

	it("removes NODE_OPTIONS and host XDG_* roots on linux", () => {
		const env = createIsolatedEnv(
			{
				PATH: "/usr/bin",
				NODE_OPTIONS: "--require /tmp/hook.js",
				XDG_CONFIG_HOME: "/home/dev/.config",
				XDG_RUNTIME_DIR: "/run/user/1000",
			},
			{ vettaHome: "/tmp/p/vh", userDataDir: "/tmp/p/ud", homeDir: "/tmp/p/home", platform: "linux" },
		);
		expect(env).not.toHaveProperty("NODE_OPTIONS");
		expect(env.XDG_CONFIG_HOME).toBe("/tmp/p/home/.config");
		// 不在隔离清单内的 XDG 变量原样保留。
		expect(env.XDG_RUNTIME_DIR).toBe("/run/user/1000");
	});

	it("sets no APPDATA / XDG_* on darwin and still strips host values", () => {
		const env = createIsolatedEnv(
			{
				PATH: "/usr/bin",
				HOME: "/Users/dev",
				NODE_OPTIONS: "--inspect",
				APPDATA: "/should/not/leak",
				XDG_CONFIG_HOME: "/Users/dev/.config",
			},
			{ vettaHome: "/tmp/p/vh", userDataDir: "/tmp/p/ud", homeDir: "/tmp/p/home", platform: "darwin" },
		);
		expect(env).toEqual({
			PATH: "/usr/bin",
			HOME: "/tmp/p/home",
			VETTA_HOME: "/tmp/p/vh",
			VETTA_DESKTOP_USER_DATA_DIR: "/tmp/p/ud",
		});
	});
});
