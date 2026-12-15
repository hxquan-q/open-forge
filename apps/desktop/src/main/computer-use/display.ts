// Copyright The Open Forge contributors.
import type { BrowserWindow } from "electron";
import type { ComputerDisplay } from "./contracts.js";

/** WDA_EXCLUDEFROMCAPTURE hides a window from capture while leaving it visible and interactive on screen. */
const captureExclusionBuild = 19041;

export function captureExclusionSupported(release: string): boolean {
	const build = Number.parseInt(release.split(".")[2] ?? "", 10);
	return Number.isInteger(build) && build >= captureExclusionBuild;
}

export class ComputerWindowDisplay implements ComputerDisplay {
	constructor(
		private readonly options: {
			main: () => BrowserWindow | null;
			all: () => BrowserWindow[];
			canRecallHiddenMain: () => boolean;
			canExclude: () => boolean;
		},
	) {}

	yield(): () => void {
		const main = this.options.main();
		const visible = this.options
			.all()
			.filter((window) => !window.isDestroyed() && window.isVisible() && !window.isMinimized());
		const minimizeMain = main && !this.options.canRecallHiddenMain() && visible.includes(main) ? main : undefined;
		for (const window of visible) {
			// Keep the normal taskbar entry available when there is no tray entry to recall a hidden main window.
			if (window === minimizeMain) window.minimize();
			else window.hide();
		}
		return () => {
			for (const window of visible) {
				if (window.isDestroyed()) continue;
				if (window === minimizeMain) {
					if (!window.isMinimized()) continue;
				} else if (window.isVisible()) continue;
				window.showInactive();
			}
		};
	}
	exclude(): () => void {
		// Older Windows cannot exclude a window from capture without blacking it out,
		// so fall back to the input-surface yield: the screenshot and the input must match either way.
		if (!this.options.canExclude()) return this.yield();
		const windows = this.options.all().filter((window) => !window.isDestroyed());
		for (const window of windows) window.setContentProtection(true);
		return () => {
			for (const window of windows) {
				if (!window.isDestroyed()) window.setContentProtection(false);
			}
		};
	}
}
