// Copyright The Open Forge contributors.
import { expect, it, vi } from "vitest";
import { type ComputerStatusView, computerStatusChannels } from "../../shared/computer-use-status.js";
import { deferred } from "../../test/deferred.js";
import type { ComputerBackendCommand } from "./contracts.js";
import { ComputerUseExecution, computerUseFailure, type TurnOwner } from "./execution.js";
import { ComputerStatusWindow } from "./status-window.js";

const windowBoundary = vi.hoisted(() => {
	class Window {
		static current: Window;
		visible = false;
		protected = false;
		destroyed = false;
		view?: ComputerStatusView;
		stop?: (event: { senderFrame: object }, version: unknown) => void;
		returnToChat?: Window["stop"];
		webContents = {
			mainFrame: {},
			send: (channel: string, view: ComputerStatusView) => {
				if (channel === computerStatusChannels.state) this.view = view;
			},
			ipc: {
				on: (channel: string, handler: NonNullable<Window["stop"]>) => {
					if (channel === computerStatusChannels.stop) this.stop = handler;
					if (channel === computerStatusChannels.returnToChat) this.returnToChat = handler;
				},
			},
			setWindowOpenHandler: () => {},
			on: () => {},
			once: () => {},
		};
		constructor(readonly options: { focusable: boolean; show: boolean }) {
			Window.current = this;
		}
		on() {}
		once() {}
		async loadURL() {}
		setContentProtection(value: boolean) {
			this.protected = value;
		}
		showInactive() {
			this.visible = true;
		}
		isDestroyed() {
			return this.destroyed;
		}
		isVisible() {
			return this.visible;
		}
		destroy() {
			this.destroyed = true;
			this.visible = false;
		}
	}
	return Window;
});

vi.mock("electron", () => ({
	app: { isPackaged: false },
	BrowserWindow: windowBoundary,
	screen: {
		getCursorScreenPoint: () => ({ x: 0, y: 0 }),
		getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1000 } }),
	},
}));
vi.mock("../i18n/index.js", () => ({ mainT: (key: string) => key }));
vi.mock("../logger.js", () => ({ getAppLogger: () => ({ warn: () => {} }) }));

it("shows without activation and rejects a delayed Stop or dismissal from the preceding owner", async () => {
	vi.useFakeTimers();
	const cancelled: TurnOwner[] = [];
	const overlay = new ComputerStatusWindow(
		(owner) => cancelled.push(owner),
		() => true,
	);
	const first = { sessionId: "session", turnId: "first" };
	const second = { sessionId: "session", turnId: "second" };
	try {
		overlay.update({ owner: first, status: "operating" });
		expect(await overlay.prepare()).toBe(true);
		const win = windowBoundary.current;
		expect(win.options).toMatchObject({ focusable: false, show: false });
		expect(win.visible).toBe(true);
		expect(win.protected).toBe(true);
		expect(win.view).toMatchObject({ label: "computerStatus.operating", canStop: true });
		const old = win.view?.version;
		overlay.update({ owner: first, status: "released" });
		overlay.update({ owner: second, status: "waiting" });
		const latest = win.view?.version;
		win.stop?.({ senderFrame: win.webContents.mainFrame }, old);
		win.stop?.({ senderFrame: {} }, latest);
		expect(cancelled).toEqual([]);
		win.stop?.({ senderFrame: win.webContents.mainFrame }, latest);
		expect(cancelled).toEqual([second]);
		await vi.advanceTimersByTimeAsync(4_000);
		expect(win.visible).toBe(true);
	} finally {
		overlay.dispose();
		vi.useRealTimers();
	}
});

it("keeps the ended notice visible until the owner-bound Return to chat action", async () => {
	vi.useFakeTimers();
	const returned: TurnOwner[] = [];
	const stopped: TurnOwner[] = [];
	const overlay = new ComputerStatusWindow(
		(owner) => stopped.push(owner),
		() => true,
	);
	const old = { sessionId: "session", turnId: "old" };
	const owner = { sessionId: "session", turnId: "owner" };
	try {
		expect(await overlay.prepare(old)).toBe(true);
		const win = windowBoundary.current;
		const stale = win.view?.version;
		expect(await overlay.prepare(owner)).toBe(true);
		const latest = win.view?.version;
		const frame = { senderFrame: win.webContents.mainFrame };
		win.returnToChat?.(frame, latest);
		expect(returned).toEqual([]);
		overlay.update({ owner, status: "released", returnToChat: () => returned.push(owner) });
		expect(win.view).toMatchObject({
			label: "computerStatus.ended",
			returnLabel: "computerStatus.returnToChat",
			canStop: false,
		});
		await vi.advanceTimersByTimeAsync(4_000);
		expect(win.visible).toBe(true);
		win.returnToChat?.(frame, stale);
		win.returnToChat?.({ senderFrame: {} }, latest);
		win.stop?.(frame, latest);
		expect(returned).toEqual([]);
		expect(stopped).toEqual([]);
		win.returnToChat?.(frame, latest);
		win.returnToChat?.(frame, latest);
		expect(returned).toEqual([owner]);
		expect(win.visible).toBe(false);
	} finally {
		overlay.dispose();
		vi.useRealTimers();
	}
});

it("routes a floating-bar click through the executor and keeps input blocked until confirmed", async () => {
	const stopAcknowledged = deferred<void>();
	const inputEntered = deferred<void>();
	const dispatched: ComputerBackendCommand[] = [];
	const cancelled: TurnOwner[] = [];
	const surface = new ComputerStatusWindow(
		(owner) => {
			execution.stop(owner, () => cancelled.push(owner));
		},
		() => true,
	);
	const execution = new ComputerUseExecution(
		{
			async invoke(command, signal) {
				if (command.op === "prepare_input") return { ok: true, needsYield: true };
				dispatched.push(command);
				return new Promise<never>((_resolve, reject) => {
					signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
					inputEntered.resolve();
				});
			},
			interrupt: () => stopAcknowledged.promise,
			dispose: async () => {},
		},
		{
			exclude: () => undefined,
			yield: () => {
				expect(windowBoundary.current.visible).toBe(true);
				expect(windowBoundary.current.view?.canStop).toBe(true);
				return { release: () => undefined };
			},
		},
		(event) => surface.update(event),
		(owner) => surface.prepare(owner),
	);
	const request = {
		sessionId: "session",
		turnId: "typing",
		scope: "scope",
		input: { action: "press", keys: "tab", target: "observed" },
	} as const;
	const signal = new AbortController().signal;
	try {
		const pendingInput = execution.execute(request, signal);
		await inputEntered.promise;
		const win = windowBoundary.current;
		win.stop?.({ senderFrame: win.webContents.mainFrame }, win.view?.version);
		expect(cancelled).toEqual([{ sessionId: request.sessionId, turnId: request.turnId }]);
		expect(win.view).toMatchObject({ label: "computerStatus.stopping", canStop: false });
		await expect(execution.execute(request, signal)).resolves.toEqual(computerUseFailure("busy"));
		expect(dispatched).toEqual([{ op: "execute", input: request.input }]);
		const ended = execution.endTurn(request);
		stopAcknowledged.resolve();
		await pendingInput;
		await ended;
		expect(win.view).toMatchObject({ label: "computerStatus.released", canStop: false });
	} finally {
		surface.dispose();
	}
});
