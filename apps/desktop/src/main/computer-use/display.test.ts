// Copyright The Open Forge contributors.
import { EventEmitter } from "node:events";
import type { ComputerUseRequest } from "@vetta/coding-agent/function-extensions";
import type { BrowserWindow } from "electron";
import { describe, expect, it } from "vitest";
import { ComputerWindowDisplay } from "./display.js";
import { ComputerUseExecution, computerUseFailure } from "./execution.js";

function windowFixture(minimizeWorks = true) {
	let visible = true;
	let minimized = false;
	let protection = false;
	const actions: string[] = [];
	const value = Object.assign(new EventEmitter(), {
		isDestroyed: () => false,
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
			actions.push(`setContentProtection(${next})`);
			protection = next;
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

function fixture() {
	const main = windowFixture();
	const other = windowFixture();
	const display = new ComputerWindowDisplay(() => main.window);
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
						if (command.input.action === "observe")
							return { ok: true, image: { data: "cG5n", mimeType: "image/png" } };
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
		await action({ action: "observe" });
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
	it("leaves the main window visible for read-only UIA queries and minimizes only when desktop control begins", async () => {
		const { display, main } = fixture();
		const prepared: string[] = [];
		const execution = new ComputerUseExecution(
			{
				async invoke(command) {
					if (command.op === "prepare_input") return { ok: true, needsYield: false };
					if (command.op === "execute" && command.input.action === "observe")
						return { ok: true, image: { data: "cG5n", mimeType: "image/png" } };
					return { ok: true };
				},
				async interrupt() {},
				async dispose() {},
			},
			display,
			undefined,
			async () => {
				prepared.push("prepare");
				return true;
			},
		);
		const turn = { sessionId: "one", turnId: "turn", scope: "scope" };
		const signal = new AbortController().signal;
		const action = (input: ComputerUseRequest["input"]) => execution.execute({ ...turn, input }, signal);
		try {
			await action({ action: "snapshot" });
			await action({ action: "list_windows" });
			expect(main.actions).toEqual([]);
			expect(prepared).toEqual([]);
			expect(main.visible()).toBe(true);
			await action({ action: "observe" });
			expect(prepared).toEqual(["prepare"]);
			expect(main.actions).toEqual(["minimize"]);
			expect(main.minimized()).toBe(true);
		} finally {
			await execution.endTurn(turn);
		}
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
		const display = new ComputerWindowDisplay(() => main.window);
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
	it("passes the visible desktop through repeat observations, click, and typing without changing window display state", async () => {
		const { display, main, other } = fixture();
		const steps: string[] = [];
		const image = { data: "dmlzaWJsZS13aW5kb3c=", mimeType: "image/png" } as const;
		const execution = new ComputerUseExecution(
			{
				async invoke(command) {
					if (command.op === "prepare_input") return { ok: true, needsYield: command.input.action === "type" };
					if (command.op !== "execute") throw new Error("Unexpected backend command");
					steps.push(command.input.action);
					if (command.input.action === "observe") {
						return { ok: true, ...(other.visible() && !other.protection() ? { image } : {}) };
					}
					return { ok: true };
				},
				async interrupt() {},
				async dispose() {},
			},
			display,
			undefined,
			async () => {
				expect(main.minimized()).toBe(false);
				steps.push("show status");
				return true;
			},
		);
		const turn = { sessionId: "one", turnId: "turn", scope: "scope" };
		const signal = new AbortController().signal;
		const action = (input: ComputerUseRequest["input"]) => execution.execute({ ...turn, input }, signal);
		try {
			expect((await action({ action: "observe" })).content).toContainEqual({ type: "image", ...image });
			expect((await action({ action: "click", revision: "r", x: 5, y: 10 })).details).toMatchObject({
				actionSent: "yes",
			});
			expect((await action({ action: "observe" })).content).toContainEqual({ type: "image", ...image });
			expect((await action({ action: "type", target: "focused", text: "example" })).details).toMatchObject({
				actionSent: "yes",
			});
			expect(steps).toEqual(["show status", "observe", "click", "observe", "type"]);
			expect(main.actions).toEqual(["minimize"]);
			expect(other.actions).toEqual([]);
		} finally {
			await execution.endTurn(turn);
		}
	});
});
