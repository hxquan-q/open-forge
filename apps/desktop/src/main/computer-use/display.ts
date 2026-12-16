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
			all: () => BrowserWindow[];
			canExclude: () => boolean;
		},
	) {}

	yield(onRecall: () => void, onMinimized?: () => void): () => void {
		const windows = this.options.all().filter((window) => !window.isDestroyed());
		const owned = new Set<BrowserWindow>();
		const recalled = (window: BrowserWindow) => {
			owned.delete(window); // The user now owns this window's display state, even if minimized again later.
			onRecall();
		};
		const listeners = windows.map((window) => ({ window, notify: () => recalled(window) }));
		const restore = () => {
			for (const { window, notify } of listeners) {
				window.removeListener("restore", notify);
				window.removeListener("focus", notify);
			}
			for (const window of owned) if (!window.isDestroyed() && window.isMinimized()) window.showInactive();
			owned.clear();
		};
		try {
			for (const { window, notify } of listeners) {
				window.on("restore", notify);
				window.on("focus", notify);
				if (window.isVisible() && !window.isMinimized()) {
					owned.add(window);
					window.minimize();
				}
			}
			if (owned.size > 0) onMinimized?.();
			return restore;
		} catch (error) {
			restore();
			throw error;
		}
	}
	exclude(): (() => void) | undefined {
		// Older Windows cannot exclude a window from capture without blacking it out,
		// and a read-only screenshot must never minimize Vetta to work around this.
		if (!this.options.canExclude()) return undefined;
		const windows = this.options.all().filter((window) => !window.isDestroyed());
		for (const window of windows) window.setContentProtection(true);
		return () => {
			for (const window of windows) {
				if (!window.isDestroyed()) window.setContentProtection(false);
			}
		};
	}
}
