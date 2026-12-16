// Copyright The Open Forge contributors.
import { join } from "node:path";
import { app, BrowserWindow, screen } from "electron";
import { type ComputerStatusView, computerStatusChannels } from "../../shared/computer-use-status.js";
import { mainT } from "../i18n/index.js";
import { getAppLogger } from "../logger.js";
import type { DesktopStatusEvent, TurnOwner } from "./execution.js";

const width = 480;
const height = 72;
const documentUrl = `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>
:root { color-scheme: light dark; font: menu; }
body { background: Canvas; color: CanvasText; box-sizing: border-box; margin: 0; min-height: 100vh;
  border: 1px solid GrayText; padding: 10px 14px; display: flex; align-items: center; gap: 14px; }
p { margin: 0; flex: 1; }
button { font: inherit; padding: 6px 10px; white-space: nowrap; }
</style>
<p role="status"></p><button type="button" hidden></button>`)}`;

function statusLabel(event: DesktopStatusEvent): string {
	if (event.status === "released" && event.returnToChat) return mainT("computerStatus.ended");
	if (event.status !== "interrupted") return mainT(`computerStatus.${event.status}`);
	const reason =
		event.reason === "input_yield_target_changed"
			? "targetChanged"
			: event.reason === "input_yield_recalled"
				? "recalled"
				: event.reason === "input_yield_expired"
					? "expired"
					: "blocked";
	return mainT("computerStatus.interrupted", { reason: mainT(`computerStatus.${reason}`) });
}

/** Non-activating companion. Its two actions are scoped to the displayed owner and phase. */
export class ComputerStatusWindow {
	private window?: BrowserWindow;
	private ready = false;
	private loading?: Promise<boolean>;
	private current?: DesktopStatusEvent;
	private version = 0;
	private dismiss?: ReturnType<typeof setTimeout>;

	constructor(
		private readonly stop: (owner: TurnOwner) => void,
		private readonly canExclude: () => boolean,
	) {}

	get surface(): BrowserWindow | undefined {
		return this.window;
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

	private create(): void {
		const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
		const win = new BrowserWindow({
			x: workArea.x + workArea.width - width - 12,
			y: workArea.y + 12,
			width,
			height,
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
		if (this.canExclude()) win.setContentProtection(true);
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

	private canStop(event: DesktopStatusEvent): boolean {
		return event.status === "operating" || event.status === "waiting" || event.status === "interrupted";
	}

	private render(): void {
		const { window: win, current } = this;
		if (!win || !this.ready || !current) return;
		const view: ComputerStatusView = {
			version: this.version,
			label: statusLabel(current),
			stopLabel: mainT("computerStatus.stop"),
			canStop: this.canStop(current),
			...(current.status === "released" && current.returnToChat
				? { returnLabel: mainT("computerStatus.returnToChat") }
				: {}),
		};
		win.webContents.send(computerStatusChannels.state, view);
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
