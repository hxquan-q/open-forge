// Copyright The Open Forge contributors.
import { join } from "node:path";
import { getVettaHomePath } from "@vetta/action-rpc";
import { app, BrowserWindow, screen } from "electron";
import { type ComputerStatusView, computerStatusChannels } from "../../shared/computer-use-status.js";
import { mainT } from "../i18n/index.js";
import { getAppLogger } from "../logger.js";
import { computerStatusDocumentHtml } from "./computer-status-document.js";
import type { DesktopStatusEvent, TurnOwner } from "./execution.js";
import {
	DEFAULT_STATUS_WINDOW_ANCHOR,
	nextStatusWindowAnchor,
	STATUS_WINDOW_HEIGHT,
	STATUS_WINDOW_WIDTH,
	type StatusWindowAnchor,
	snapStatusWindowAnchor,
	statusWindowAnchorKey,
	statusWindowBoundsForAnchor,
} from "./status-window-anchor.js";
import { createStatusWindowPreferences, type StatusWindowPreferences } from "./status-window-preferences.js";

const documentUrl = `data:text/html;charset=utf-8,${encodeURIComponent(computerStatusDocumentHtml)}`;

function statusLabel(event: DesktopStatusEvent): string {
	if (event.status === "released" && event.returnToChat) return mainT("computerStatus.ended");
	if (event.status !== "interrupted") return mainT(`computerStatus.${event.status}`);
	return mainT("computerStatus.interrupted", { reason: mainT("computerStatus.recalled") });
}

/** Non-activating companion. Its two actions are scoped to the displayed owner and phase. */
export class ComputerStatusWindow {
	private window?: BrowserWindow;
	private ready = false;
	private loading?: Promise<boolean>;
	private current?: DesktopStatusEvent;
	private version = 0;
	private dismiss?: ReturnType<typeof setTimeout>;
	private anchor: StatusWindowAnchor = DEFAULT_STATUS_WINDOW_ANCHOR;
	private preferences?: StatusWindowPreferences;

	constructor(
		private readonly stop: (owner: TurnOwner) => void,
		preferences?: StatusWindowPreferences,
	) {
		this.preferences = preferences;
	}

	/** Prepare while Vetta is still visible; never start yielding into a missing stop surface. */
	async prepare(owner?: TurnOwner): Promise<boolean> {
		try {
			if (!this.ready) {
				if (!this.window) this.create();
				if (!(await this.loading)) return false;
			}
			if (!owner) return true;
			this.update({ owner, status: "operating" });
			return this.ready && this.window?.isVisible() === true;
		} catch (error) {
			this.dispose();
			getAppLogger("computer-use").warn("status window unavailable", error);
			return false;
		}
	}

	update(event: DesktopStatusEvent): void {
		if (this.current?.owner !== event.owner) this.version++;
		this.current = event;
		clearTimeout(this.dismiss);
		try {
			if (!this.window) this.create();
			this.render();
		} catch (error) {
			this.dispose();
			if (this.canStop(event)) this.stop(event.owner);
			getAppLogger("computer-use").warn("status window unavailable", error);
		}
	}

	dispose(): void {
		clearTimeout(this.dismiss);
		this.current = undefined;
		if (this.window && !this.window.isDestroyed()) this.window.destroy();
	}

	private getPreferences(): StatusWindowPreferences {
		this.preferences ??= createStatusWindowPreferences(
			join(getVettaHomePath(), "computer-use", "status-window-preferences.json"),
		);
		return this.preferences;
	}

	private create(): void {
		this.anchor = this.getPreferences().load();
		const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
		const position = statusWindowBoundsForAnchor(workArea, this.anchor);
		const win = new BrowserWindow({
			x: position.x,
			y: position.y,
			width: STATUS_WINDOW_WIDTH,
			height: STATUS_WINDOW_HEIGHT,
			show: false,
			frame: false,
			focusable: false,
			alwaysOnTop: true,
			skipTaskbar: true,
			resizable: false,
			minimizable: false,
			maximizable: false,
			webPreferences: {
				preload: join(
					app.isPackaged ? app.getAppPath() : join(process.cwd(), "dist"),
					"preload/computer-status.js",
				),
				contextIsolation: true,
				sandbox: true,
				nodeIntegration: false,
				devTools: false,
			},
		});
		this.window = win;
		win.on("closed", () => {
			if (this.window !== win) return;
			const owner = this.current && this.canStop(this.current) ? this.current.owner : undefined;
			this.window = undefined;
			this.ready = false;
			this.loading = undefined;
			if (owner) this.stop(owner);
		});
		win.on("moved", () => this.settleAfterDrag(win));
		win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
		win.webContents.on("will-navigate", (event) => event.preventDefault());
		win.webContents.ipc.on(computerStatusChannels.stop, (event, version: unknown) => {
			if (
				this.window !== win ||
				event.senderFrame !== win.webContents.mainFrame ||
				version !== this.version ||
				!this.current
			)
				return;
			if (this.canStop(this.current)) this.stop(this.current.owner);
		});
		win.webContents.ipc.on(computerStatusChannels.returnToChat, (event, version: unknown) => {
			if (this.window !== win || event.senderFrame !== win.webContents.mainFrame || version !== this.version) return;
			const returnToChat = this.current?.status === "released" ? this.current.returnToChat : undefined;
			if (!returnToChat) return;
			this.dispose();
			returnToChat();
		});
		win.webContents.ipc.on(computerStatusChannels.cycleAnchor, (event, version: unknown) => {
			if (this.window !== win || event.senderFrame !== win.webContents.mainFrame || version !== this.version) return;
			this.applyAnchor(win, nextStatusWindowAnchor(this.anchor));
		});
		win.webContents.on("render-process-gone", () => {
			if (this.window !== win) return;
			const owner = this.current && this.canStop(this.current) ? this.current.owner : undefined;
			this.dispose();
			if (owner) this.stop(owner);
		});
		let timeout: ReturnType<typeof setTimeout> | undefined;
		const failed = new Promise<never>((_resolve, reject) => {
			timeout = setTimeout(() => reject(new Error("status_load_timeout")), 3000);
			timeout.unref();
			win.webContents.once("preload-error", (_event, _path, error) => reject(error));
			win.once("closed", () => reject(new Error("status_window_closed")));
		});
		this.loading = Promise.race([win.loadURL(documentUrl), failed])
			.then(() => {
				if (this.window !== win || win.isDestroyed()) return false;
				this.ready = true;
				if (this.current) this.render();
				else this.dismissLater(win, undefined);
				return true;
			})
			.catch((error: unknown) => {
				if (!win.isDestroyed()) {
					win.destroy();
					getAppLogger("computer-use").warn("status window failed to load", error);
				}
				return false;
			})
			.finally(() => clearTimeout(timeout));
	}

	private settleAfterDrag(win: BrowserWindow): void {
		if (this.window !== win || win.isDestroyed() || !this.ready) return;
		const bounds = win.getBounds();
		const { workArea } = screen.getDisplayMatching(bounds);
		const anchor = snapStatusWindowAnchor(bounds, workArea);
		const target = statusWindowBoundsForAnchor(workArea, anchor);
		if (anchor === this.anchor && bounds.x === target.x && bounds.y === target.y) return;
		this.applyAnchor(win, anchor);
	}

	/** Dock to a corner of the display the bar currently occupies; absolute coordinates are never persisted. */
	private applyAnchor(win: BrowserWindow, anchor: StatusWindowAnchor): void {
		const { workArea } = screen.getDisplayMatching(win.getBounds());
		const position = statusWindowBoundsForAnchor(workArea, anchor);
		this.anchor = anchor;
		win.setBounds({ x: position.x, y: position.y, width: STATUS_WINDOW_WIDTH, height: STATUS_WINDOW_HEIGHT });
		this.pushState(win);
		void this.getPreferences()
			.setAnchor(anchor)
			.catch((error: unknown) => {
				getAppLogger("computer-use").warn("status window preferences unavailable", error);
			});
	}

	private canStop(event: DesktopStatusEvent): boolean {
		return event.status === "operating" || event.status === "waiting" || event.status === "interrupted";
	}

	private view(current: DesktopStatusEvent): ComputerStatusView {
		const anchorName = mainT(`computerStatus.${statusWindowAnchorKey(this.anchor)}`);
		return {
			version: this.version,
			label: statusLabel(current),
			stopLabel: mainT("computerStatus.stop"),
			canStop: this.canStop(current),
			...(current.status === "released" && current.returnToChat
				? { returnLabel: mainT("computerStatus.returnToChat") }
				: {}),
			anchor: this.anchor,
			dockLabel: mainT("computerStatus.dock"),
			cycleAnchorLabel: mainT("computerStatus.cycleAnchor", { position: anchorName }),
			dragLabel: mainT("computerStatus.drag"),
		};
	}

	private pushState(win: BrowserWindow): void {
		if (this.window !== win || !this.ready || !this.current) return;
		win.webContents.send(computerStatusChannels.state, this.view(this.current));
	}

	private render(): void {
		const { window: win, current } = this;
		if (!win || !this.ready || !current) return;
		win.webContents.send(computerStatusChannels.state, this.view(current));
		if (!win.isVisible()) win.showInactive();
		if (current.status === "released" && !current.returnToChat) this.dismissLater(win, current);
	}

	private dismissLater(win: BrowserWindow, current: DesktopStatusEvent | undefined): void {
		this.dismiss = setTimeout(() => {
			if (this.current === current && this.window === win) this.dispose();
		}, 4000);
		this.dismiss.unref();
	}
}
