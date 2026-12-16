// Copyright The Open Forge contributors.
import { EventEmitter } from "node:events";
import type { ComputerUseRequest } from "@vetta/coding-agent/function-extensions";
import type { BrowserWindow } from "electron";
import { describe, expect, it } from "vitest";
import { ComputerWindowDisplay, captureExclusionSupported } from "./display.js";
import { ComputerUseExecution, computerUseFailure } from "./execution.js";

function windowFixture(minimizeWorks = true) {
	let visible = true;
	let minimized = false;
	let protection = false;
	let destroyed = false;
	const actions: string[] = [];
	const value = Object.assign(new EventEmitter(), {
		isDestroyed: () => destroyed,
		isVisible: () => visible,
		isMinimized: () => minimized,
		hide: () => {
			actions.push("hide");
			visible = false;
		},
		minimize: () => {
			actions.push("minimize");
			if (minimizeWorks) minimized = true;
		},
		showInactive: () => {
			actions.push("showInactive");
			visible = true;
			minimized = false;
		},
		show: () => {
			actions.push("show");
			visible = true;
			minimized = false;
		},
		setContentProtection: (next: boolean) => {
			protection = next;
		},
		destroy: () => {
			destroyed = true;
		},
	});
	return {
		window: value as unknown as BrowserWindow,
		visible: () => visible,
		minimized: () => minimized,
		protection: () => protection,
		actions,
		minimize: value.minimize,
		recall: () => {
			minimized = false;
			value.emit("restore");
			value.emit("focus");
		},
	};
}

function fixture(exclusion = true) {
	const main = windowFixture();
	const other = windowFixture();
	const display = new ComputerWindowDisplay({
		main: () => main.window,
		all: () => [main.window, other.window],
		canExclude: () => exclusion,
	});
	return { main, other, display };
}

describe("computer use display", () => {
	it("minimizes once for successive input, never hides to tray, and lets user recall and stop without misdirected input", async () => {
		const { display, main, other } = fixture();
		other.minimize(); // It was already minimized by the user.
		const sent: string[] = [];
		const turn = { sessionId: "one", turnId: "turn", scope: "scope" };
		const abort = new AbortController();
		const execution = new ComputerUseExecution(
			{
				async invoke(command) {
					if (command.op === "prepare_input") return { ok: true, needsYield: true };
					if (command.op === "execute") {
						if (command.input.action === "type") sent.push(command.input.text);
						if (command.input.action === "press") sent.push(command.input.keys);
					}
					return { ok: true };
				},
				async interrupt() {
					sent.push("stop confirmed");
				},
				async dispose() {},
			},
			display,
		);
		const action = (input: ComputerUseRequest["input"]) => execution.execute({ ...turn, input }, abort.signal);
		const target = "observed-window-and-control";
		await action({ action: "snapshot" });
		expect(main.actions).toEqual(["minimize"]);
		await action({ action: "type", target, text: "first" });
		await action({ action: "press", target, keys: "enter" });
		await action({ action: "type", target, text: "second" });
		expect(main.actions).toEqual(["minimize"]);
		expect(main.visible()).toBe(true);
		expect(main.minimized()).toBe(true);
		main.recall();
		await expect(action({ action: "type", target, text: "wrong window" })).resolves.toEqual(
			computerUseFailure("input_yield_recalled"),
		);
		abort.abort(); // Chat Stop once Vetta is recalled from the taskbar.
		await execution.endTurn(turn);
		expect(sent).toEqual(["first", "enter", "second", "stop confirmed"]);
		expect(main.actions).toEqual(["minimize"]);
		expect(other.actions).toEqual(["minimize"]);
	});
	it("only yields the main window and restores it without activating it", () => {
		const { main, other, display } = fixture();
		const lease = display.yield(() => {});
		expect(main.visible()).toBe(true);
		expect(other.visible()).toBe(true);
		expect(main.minimized()).toBe(true);
		expect(other.minimized()).toBe(false);
		lease.release("restore");
		expect(main.minimized()).toBe(false);
		expect(other.minimized()).toBe(false);
		expect(main.actions).toEqual(["minimize", "showInactive"]);
		expect(other.actions).toEqual([]);
	});
	it("does not start an observation if Windows cannot minimize the visible main window", async () => {
		const main = windowFixture(false);
		const display = new ComputerWindowDisplay({
			main: () => main.window,
			all: () => [main.window],
			canExclude: () => true,
		});
		const entered: string[] = [];
		const execution = new ComputerUseExecution(
			{
				async invoke(command) {
					entered.push(command.op);
					return { ok: true };
				},
				async interrupt() {},
				async dispose() {},
			},
			display,
		);
		const request = { sessionId: "one", turnId: "turn", scope: "scope", input: { action: "observe" } } as const;
		await expect(execution.execute(request, new AbortController().signal)).resolves.toEqual(
			computerUseFailure("window_yield_failed"),
		);
		expect(entered).toEqual([]);
		expect(main.minimized()).toBe(false);
		await execution.endTurn(request);
	});
	it("leaves successful targets in front until the user explicitly returns", () => {
		const { main, display } = fixture();
		const returnToChat = display.yield(() => {}).release("keep");
		expect(main.actions).toEqual(["minimize"]);
		returnToChat?.();
		expect(main.actions).toEqual(["minimize", "show"]);
	});
	it("does not own or restore an already minimized main window", () => {
		const { main, display } = fixture();
		main.minimize();
		expect(display.yield(() => {}).release("keep")).toBeUndefined();
		display.yield(() => {}).release("restore");
		expect(main.actions).toEqual(["minimize"]);
	});
	it("excludes every live Vetta surface without hiding it and returns protection to normal", () => {
		const { main, other, display } = fixture();
		const restore = display.exclude();
		if (!restore) throw new Error("Capture exclusion should be available");
		expect(main.visible()).toBe(true);
		expect(other.visible()).toBe(true);
		expect(main.protection()).toBe(true);
		expect(other.protection()).toBe(true);
		other.window.destroy();
		expect(() => restore()).not.toThrow();
		expect(main.protection()).toBe(false);
	});
	it("does not minimize anything when capture exclusion is unavailable", () => {
		const { main, other, display } = fixture(false);
		expect(display.exclude()).toBeUndefined();
		expect(main.actions).toEqual([]);
		expect(other.actions).toEqual([]);
	});
	it("treats the capture exclusion floor as Windows 10 build 19041", () => {
		expect(captureExclusionSupported("10.0.26200")).toBe(true);
		expect(captureExclusionSupported("10.0.19041")).toBe(true);
		expect(captureExclusionSupported("10.0.19040")).toBe(false);
		expect(captureExclusionSupported("6.1.7601")).toBe(false);
		expect(captureExclusionSupported("unexpected")).toBe(false);
	});
});
