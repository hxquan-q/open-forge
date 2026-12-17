// Copyright The Open Forge contributors.
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { type ComputerStatusView, computerStatusChannels } from "../../shared/computer-use-status.js";
import { deferred } from "../../test/deferred.js";
import type { ComputerBackendCommand } from "./contracts.js";
import { ComputerUseExecution, computerUseFailure, type TurnOwner } from "./execution.js";
import { ComputerStatusWindow } from "./status-window.js";
import { createStatusWindowPreferences } from "./status-window-preferences.js";

type Rect = { x: number; y: number; width: number; height: number };
type IpcHandler = (event: { senderFrame: object }, version: unknown) => void;

const windowBoundary = vi.hoisted(() => {
	const primaryWorkArea = { x: 0, y: 0, width: 1000, height: 700 };
	const secondaryWorkArea = { x: -1280, y: -200, width: 1280, height: 800 };
	class Window {
		static current: Window;
		visible = false;
		protected = false;
		destroyed = false;
		focusCalls = 0;
		view?: ComputerStatusView;
		channels = new Map<string, IpcHandler>();
		listeners = new Map<string, Array<() => void>>();
		options: {
			x: number;
			y: number;
			width: number;
			height: number;
			focusable: boolean;
			show: boolean;
			alwaysOnTop: boolean;
		};
		bounds: Rect;
		webContents = {
			mainFrame: {},
			send: (channel: string, view: ComputerStatusView) => {
				if (channel === computerStatusChannels.state) this.view = view;
			},
			ipc: {
				on: (channel: string, handler: IpcHandler) => {
					this.channels.set(channel, handler);
				},
			},
			setWindowOpenHandler: () => {},
			on: () => {},
			once: () => {},
		};
		constructor(options: Window["options"]) {
			this.options = options;
			this.bounds = { x: options.x, y: options.y, width: options.width, height: options.height };
			Window.current = this;
		}
		on(event: string, listener: () => void) {
			const list = this.listeners.get(event) ?? [];
			list.push(listener);
			this.listeners.set(event, list);
		}
		once() {}
		async loadURL() {}
		setContentProtection(value: boolean) {
			this.protected = value;
		}
		showInactive() {
			this.visible = true;
		}
		focus() {
			this.focusCalls++;
		}
		getBounds(): Rect {
			return { ...this.bounds };
		}
		setBounds(next: Partial<Rect>) {
			this.bounds = { ...this.bounds, ...next };
		}
		/** Simulates the user releasing a manual drag: Electron emits `moved` after the bounds change. */
		dragTo(x: number, y: number) {
			this.bounds = { ...this.bounds, x, y };
			for (const listener of this.listeners.get("moved") ?? []) listener();
		}
		dragBy(dx: number, dy: number) {
			this.dragTo(this.bounds.x + dx, this.bounds.y + dy);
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
	return Object.assign(Window, { primaryWorkArea, secondaryWorkArea });
});

vi.mock("electron", () => ({
	app: { isPackaged: false },
	BrowserWindow: windowBoundary,
	screen: {
		getCursorScreenPoint: () => ({ x: 0, y: 0 }),
		getDisplayNearestPoint: () => ({ workArea: windowBoundary.primaryWorkArea }),
		getDisplayMatching: (bounds: Rect) =>
			bounds.x + bounds.width / 2 < 0
				? { workArea: windowBoundary.secondaryWorkArea }
				: { workArea: windowBoundary.primaryWorkArea },
	},
}));
vi.mock("../i18n/index.js", () => ({
	mainT: (key: string, options?: Record<string, unknown>) =>
		options && "position" in options ? `${key}(${String(options.position)})` : key,
}));
vi.mock("../logger.js", () => ({ getAppLogger: () => ({ warn: () => {} }) }));

const cleanup: string[] = [];
afterEach(async () => {
	for (const dir of cleanup.splice(0)) await rm(dir, { recursive: true, force: true });
});

async function preferencePath(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "computer-status-window-"));
	cleanup.push(dir);
	return join(dir, "status-window-preferences.json");
}

function send(
	channel: string,
	win: InstanceType<typeof windowBoundary>,
	version: unknown,
	frame = win.webContents.mainFrame,
) {
	const handler = win.channels.get(channel);
	if (!handler) throw new Error(`Expected ${channel} handler`);
	handler({ senderFrame: frame }, version);
}

it("shows without activation or capture exclusion and rejects a delayed Stop or dismissal from the preceding owner", async () => {
	vi.useFakeTimers();
	const cancelled: TurnOwner[] = [];
	const overlay = new ComputerStatusWindow((owner) => cancelled.push(owner));
	const first = { sessionId: "session", turnId: "first" };
	const second = { sessionId: "session", turnId: "second" };
	try {
		overlay.update({ owner: first, status: "operating" });
		expect(await overlay.prepare()).toBe(true);
		const win = windowBoundary.current;
		expect(win.options).toMatchObject({ focusable: false, show: false });
		expect(win.visible).toBe(true);
		expect(win.protected).toBe(false);
		expect(win.view).toMatchObject({ label: "computerStatus.operating", canStop: true });
		const old = win.view?.version;
		overlay.update({ owner: first, status: "released" });
		overlay.update({ owner: second, status: "waiting" });
		const latest = win.view?.version;
		send(computerStatusChannels.stop, win, old);
		send(computerStatusChannels.stop, win, latest, {});
		expect(cancelled).toEqual([]);
		send(computerStatusChannels.stop, win, latest);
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
	const overlay = new ComputerStatusWindow((owner) => stopped.push(owner));
	const old = { sessionId: "session", turnId: "old" };
	const owner = { sessionId: "session", turnId: "owner" };
	try {
		expect(await overlay.prepare(old)).toBe(true);
		const win = windowBoundary.current;
		const stale = win.view?.version;
		expect(await overlay.prepare(owner)).toBe(true);
		const latest = win.view?.version;
		send(computerStatusChannels.returnToChat, win, latest);
		expect(returned).toEqual([]);
		overlay.update({ owner, status: "released", returnToChat: () => returned.push(owner) });
		expect(win.view).toMatchObject({
			label: "computerStatus.ended",
			returnLabel: "computerStatus.returnToChat",
			canStop: false,
		});
		await vi.advanceTimersByTimeAsync(4_000);
		expect(win.visible).toBe(true);
		send(computerStatusChannels.returnToChat, win, stale);
		send(computerStatusChannels.returnToChat, win, latest, {});
		send(computerStatusChannels.stop, win, latest);
		expect(returned).toEqual([]);
		expect(stopped).toEqual([]);
		send(computerStatusChannels.returnToChat, win, latest);
		send(computerStatusChannels.returnToChat, win, latest);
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
	const surface = new ComputerStatusWindow((owner) => {
		execution.stop(owner, () => cancelled.push(owner));
	});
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
		send(computerStatusChannels.stop, win, win.view?.version);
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

it("opens at the saved corner without activation and restores that corner after the window is recreated", async () => {
	const path = await preferencePath();
	const cancelled: TurnOwner[] = [];
	const prefs = createStatusWindowPreferences(path);
	await prefs.setAnchor("bottom-left");
	const first = new ComputerStatusWindow((owner) => cancelled.push(owner), createStatusWindowPreferences(path));
	const owner = { sessionId: "session", turnId: "turn" };
	try {
		expect(await first.prepare(owner)).toBe(true);
		const win = windowBoundary.current;
		expect(win.options).toMatchObject({
			x: 12,
			y: 616,
			width: 480,
			height: 72,
			focusable: false,
			alwaysOnTop: true,
			show: false,
		});
		expect(win.view).toMatchObject({
			anchor: "bottom-left",
			dockLabel: "computerStatus.dock",
			cycleAnchorLabel: "computerStatus.cycleAnchor(computerStatus.bottomLeft)",
			dragLabel: "computerStatus.drag",
			canStop: true,
		});
		expect(win.visible).toBe(true);
		expect(win.focusCalls).toBe(0);
		first.dispose();

		const recreated = new ComputerStatusWindow((next) => cancelled.push(next), createStatusWindowPreferences(path));
		try {
			expect(await recreated.prepare(owner)).toBe(true);
			const nextWin = windowBoundary.current;
			expect({ x: nextWin.bounds.x, y: nextWin.bounds.y }).toEqual({ x: 12, y: 616 });
			expect(nextWin.options).toMatchObject({ focusable: false });
			expect(nextWin.focusCalls).toBe(0);
			expect(nextWin.view?.anchor).toBe("bottom-left");
		} finally {
			recreated.dispose();
		}
		expect(cancelled).toEqual([]);
	} finally {
		first.dispose();
	}
});

it("snaps a dragged bar to the nearest corner of the display it was dropped on and persists it", async () => {
	const path = await preferencePath();
	const overlay = new ComputerStatusWindow(() => {}, createStatusWindowPreferences(path));
	try {
		expect(await overlay.prepare({ sessionId: "session", turnId: "drag" })).toBe(true);
		const win = windowBoundary.current;
		expect({ x: win.bounds.x, y: win.bounds.y }).toEqual({ x: 508, y: 12 });
		expect(win.options.focusable).toBe(false);
		win.dragTo(30, 40);
		expect(win.bounds).toEqual({ x: 12, y: 12, width: 480, height: 72 });
		expect(win.view).toMatchObject({
			anchor: "top-left",
			cycleAnchorLabel: "computerStatus.cycleAnchor(computerStatus.topLeft)",
			canStop: true,
		});
		await vi.waitFor(async () => {
			expect(JSON.parse(await readFile(path, "utf8"))).toEqual({ schemaVersion: 1, anchor: "top-left" });
		});
		expect(win.options.focusable).toBe(false);
		expect(win.focusCalls).toBe(0);
		expect(win.visible).toBe(true);

		// Dropped on a secondary display: the snap uses that display's own work area (negative origin).
		win.dragTo(-1200, -100);
		expect(win.bounds).toEqual({ x: -1268, y: -188, width: 480, height: 72 });
		expect(win.view?.anchor).toBe("top-left");
		win.dragTo(-700, -110);
		expect(win.bounds).toEqual({ x: -492, y: -188, width: 480, height: 72 });
		expect(win.view?.anchor).toBe("top-right");
		win.dragTo(-700, 520);
		expect(win.bounds).toEqual({ x: -492, y: 516, width: 480, height: 72 });
		expect(win.view?.anchor).toBe("bottom-right");
		await vi.waitFor(() => {
			expect(createStatusWindowPreferences(path).load()).toBe("bottom-right");
		});

		// A drag that lands exactly on the current dock is not rewritten.
		const stored = await readFile(path, "utf8");
		win.dragTo(-492, 516);
		expect(win.bounds).toEqual({ x: -492, y: 516, width: 480, height: 72 });
		expect(await readFile(path, "utf8")).toBe(stored);
	} finally {
		overlay.dispose();
	}
});

it("cycles through all four corners on owner-bound dock clicks and ignores stale or foreign clicks", async () => {
	const path = await preferencePath();
	const stopped: TurnOwner[] = [];
	const overlay = new ComputerStatusWindow((owner) => stopped.push(owner), createStatusWindowPreferences(path));
	const owner = { sessionId: "session", turnId: "dock" };
	try {
		expect(await overlay.prepare(owner)).toBe(true);
		const win = windowBoundary.current;
		expect(win.view?.anchor).toBe("top-right");
		const version = win.view?.version;

		send(computerStatusChannels.cycleAnchor, win, 999, win.webContents.mainFrame);
		send(computerStatusChannels.cycleAnchor, win, version, {});
		expect(win.view?.anchor).toBe("top-right");
		expect({ x: win.bounds.x, y: win.bounds.y }).toEqual({ x: 508, y: 12 });

		overlay.update({ owner, status: "waiting" });
		send(computerStatusChannels.cycleAnchor, win, version, {});
		send(computerStatusChannels.cycleAnchor, win, "stale", win.webContents.mainFrame);
		expect(win.view?.anchor).toBe("top-right");

		const current = win.view?.version;
		send(computerStatusChannels.cycleAnchor, win, current);
		expect(win.view).toMatchObject({
			anchor: "bottom-right",
			cycleAnchorLabel: "computerStatus.cycleAnchor(computerStatus.bottomRight)",
			canStop: true,
			stopLabel: "computerStatus.stop",
		});
		expect(win.bounds).toEqual({ x: 508, y: 616, width: 480, height: 72 });
		await vi.waitFor(async () => {
			expect(JSON.parse(await readFile(path, "utf8"))).toEqual({ schemaVersion: 1, anchor: "bottom-right" });
		});

		send(computerStatusChannels.cycleAnchor, win, current);
		expect(win.bounds).toEqual({ x: 12, y: 616, width: 480, height: 72 });
		expect(win.view?.anchor).toBe("bottom-left");
		send(computerStatusChannels.cycleAnchor, win, current);
		expect(win.bounds).toEqual({ x: 12, y: 12, width: 480, height: 72 });
		expect(win.view?.anchor).toBe("top-left");
		send(computerStatusChannels.cycleAnchor, win, current);
		expect(win.bounds).toEqual({ x: 508, y: 12, width: 480, height: 72 });
		expect(win.view?.anchor).toBe("top-right");
		await vi.waitFor(() => {
			expect(createStatusWindowPreferences(path).load()).toBe("top-right");
		});
		expect(win.options.focusable).toBe(false);
		expect(win.focusCalls).toBe(0);
		expect(stopped).toEqual([]);

		// The stop button keeps working after the bar has been moved.
		send(computerStatusChannels.stop, win, current);
		expect(stopped).toEqual([owner]);
	} finally {
		overlay.dispose();
	}
});

it("falls back to the top-right corner when the stored preference file is corrupt", async () => {
	const path = await preferencePath();
	await writeFile(path, '{"schemaVersion":1,"anchor":"center","x":10}');
	const overlay = new ComputerStatusWindow(() => {}, createStatusWindowPreferences(path));
	try {
		expect(await overlay.prepare({ sessionId: "session", turnId: "fallback" })).toBe(true);
		const win = windowBoundary.current;
		expect({ x: win.bounds.x, y: win.bounds.y }).toEqual({ x: 508, y: 12 });
		expect(win.view?.anchor).toBe("top-right");
	} finally {
		overlay.dispose();
	}
});
