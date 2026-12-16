// Copyright The Open Forge contributors.
import type { BrowserWindow } from "electron";
import type { ComputerDisplay, ComputerDisplayYield } from "./contracts.js";

export class ComputerWindowDisplay implements ComputerDisplay {
	constructor(private readonly main: () => BrowserWindow | null) {}

	yield(onRecall: () => void): ComputerDisplayYield {
		const window = this.main();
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
}
