// Copyright The Open Forge contributors.
import type { BrowserWindow } from "electron";
import type { ComputerDisplay, ComputerDisplayYield } from "./contracts.js";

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
			canExclude: () => boolean;
		},
	) {}

	yield(onRecall: () => void): ComputerDisplayYield {
		const window = this.options.main();
		if (!window || window.isDestroyed()) return { release: () => undefined };
		let owned = window.isVisible() && !window.isMinimized();
		const detach = () => {
			window.removeListener("restore", recalled);
			window.removeListener("focus", recalled);
			window.removeListener("closed", recalled);
		};
		const recalled = () => {
			owned = false; // Never restore a window whose visibility the user has taken over.
			detach();
			onRecall();
		};
		const restore = () => {
			if (!window.isDestroyed() && window.isMinimized()) window.showInactive();
		};
		try {
			window.on("restore", recalled);
			window.on("focus", recalled);
			window.on("closed", recalled);
			if (owned) {
				window.minimize();
				if (owned && !window.isMinimized()) throw new Error("window_yield_failed");
			}
			return {
				release(mode) {
					detach();
					if (!owned || window.isDestroyed() || !window.isMinimized()) return undefined;
					owned = false;
					if (mode === "restore") restore();
					if (mode === "keep") {
						return () => {
							if (!window.isDestroyed()) window.show();
						};
					}
					return undefined;
				},
			};
		} catch (error) {
			detach();
			if (owned) restore();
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
