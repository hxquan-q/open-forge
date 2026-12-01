// Copyright The Open Forge contributors.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
	benchmarkTerminalEnvironment,
	countOccurrences,
	interactiveInputPlan,
	isolateInteractiveEnvironment,
	normalizedTokenCount,
	parseArgs,
	shellFamily,
	shellFileSha256,
	summarizeInteractiveMetrics,
} from "./terminal-pty-interactive.bench.mjs";

const TOKEN = "OPENFORGE_INTERACTIVE_SENTINEL";

describe("terminal-pty-interactive benchmark", () => {
	it("parses defaults, values and inline arguments", () => {
		expect(parseArgs([])).toEqual({ rounds: 3, out: null, holdout: false, help: false });
		expect(parseArgs(["--rounds", "2", "--out=/tmp/with space/report.json", "--holdout"])).toEqual({
			rounds: 2,
			out: "/tmp/with space/report.json",
			holdout: true,
			help: false,
		});
		expect(parseArgs(["--help"]).help).toBe(true);
	});

	it("rejects invalid arguments", () => {
		expect(() => parseArgs(["--rounds"])).toThrow("requires a value");
		expect(() => parseArgs(["--rounds", "0"])).toThrow("positive integer");
		expect(() => parseArgs(["--unknown"])).toThrow("unknown argument");
	});

	it("detects shell families across path separators", () => {
		expect(shellFamily("/bin/zsh")).toBe("posix");
		expect(shellFamily("C:\\Windows\\System32\\cmd.exe")).toBe("cmd");
		expect(shellFamily("C:\\Program Files\\PowerShell\\7\\pwsh.exe")).toBe("powershell");
		expect(shellFamily("powershell")).toBe("powershell");
		expect(shellFamily("/opt/homebrew/bin/fish")).toBe("fish");
		expect(shellFamily("/bin/tcsh")).toBe("csh");
	});

	it("builds shell input whose echo cannot contain the complete token", () => {
		for (const family of ["posix", "powershell", "cmd", "fish", "csh"]) {
			const plan = interactiveInputPlan(family, TOKEN);
			expect(plan.commandInput).not.toContain(TOKEN);
			expect(plan.tailInput).not.toContain("OPENFORGE_INTERACTIVE_TAIL_SENTINEL");
			expect(plan.commandInput).not.toContain("\n");
			expect(plan.tailInput).not.toContain("\n");
			expect(plan.exitInput).toBe("exit\r");
		}
		expect(interactiveInputPlan("cmd", TOKEN).commandInput.split("\r").slice(0, 4)).toEqual([
			"set of_a=OPENFORGE_INTERACTIVE",
			"set of_b=_SENTINEL",
			"set of_c=OPENFORGE_INTERACTIVE_TAIL",
			"echo %of_a%%of_b%",
		]);
	});

	it("rejects unsafe token shapes", () => {
		expect(() => interactiveInputPlan("posix", "bad token")).toThrow("uppercase shell-safe");
		expect(() => interactiveInputPlan("posix", "NO_SUFFIX")).toThrow("ending");
	});

	it("counts normalized output exactly without treating split input echo as output", () => {
		const inputEcho = "of_a='OPENFORGE_INTERACTIVE'; of_b='_SENTINEL'; printf";
		expect(normalizedTokenCount(inputEcho, TOKEN)).toBe(0);
		expect(normalizedTokenCount(`\u001b[31m${TOKEN}\u001b[0m\r\n`, TOKEN)).toBe(1);
		expect(countOccurrences(`${TOKEN}${TOKEN}`, TOKEN)).toBe(2);
	});

	it("removes obvious credential variables from the benchmark shell environment", () => {
		const environment = benchmarkTerminalEnvironment(() => ({
			PATH: "/bin",
			HOME: "/tmp/home",
			OPENAI_API_KEY: "redacted",
			GITHUB_TOKEN: "redacted",
			SSH_AUTH_SOCK: "/tmp/agent.sock",
		}));
		expect(environment).toEqual({ PATH: "/bin", HOME: "/tmp/home" });
	});

	it("hashes the selected shell binary for comparable workload identity", () => {
		expect(shellFileSha256(fileURLToPath(import.meta.url))).toMatch(/^[a-f0-9]{64}$/);
	});

	it("keeps startup, tail and post-tail exit metrics distinct", () => {
		const metrics = summarizeInteractiveMetrics([
			{
				tokenAtMs: 30,
				tailExitMs: 50,
				postTailExitMs: 7,
				dataEvents: 9,
				rawDataEvents: 40,
				heartbeatDelayMedianMs: 0.8,
				heartbeatDelayMaxMs: 3,
			},
			{
				tokenAtMs: 10,
				tailExitMs: 30,
				postTailExitMs: 3,
				dataEvents: 5,
				rawDataEvents: 20,
				heartbeatDelayMedianMs: 0.4,
				heartbeatDelayMaxMs: 1,
			},
			{
				tokenAtMs: 20,
				tailExitMs: 40,
				postTailExitMs: 5,
				dataEvents: 7,
				rawDataEvents: 30,
				heartbeatDelayMedianMs: 0.6,
				heartbeatDelayMaxMs: 2,
			},
		]);
		expect(metrics).toEqual({
			startupTokenMedianMs: 20,
			tailExitMedianMs: 40,
			postTailExitMedianMs: 5,
			dataEventCountMedian: 7,
			rawDataEventCountMedian: 30,
			heartbeatDelayMedianMs: 0.6,
			heartbeatDelayMaxMs: 3,
		});
		expect(metrics.postTailExitMedianMs).toBeLessThan(metrics.tailExitMedianMs);
	});

	it("isolates shell history inside a disposable HOME", () => {
		const environment = isolateInteractiveEnvironment(
			{ PATH: "/bin", HOME: "/Users/real", HISTFILE: "/Users/real/.bash_history", SAVEHIST: "1000" },
			"/tmp/disposable-home",
		);
		expect(environment).toEqual({ PATH: "/bin", HOME: "/tmp/disposable-home" });
	});
});
