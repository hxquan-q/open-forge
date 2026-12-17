// Copyright The Open Forge contributors.
import { describe, expect, it } from "vitest";
import enMain from "../../shared/i18n/locales/en/main.json";
import zhMain from "../../shared/i18n/locales/zh/main.json";
import {
	DEFAULT_STATUS_WINDOW_ANCHOR,
	nextStatusWindowAnchor,
	type StatusWindowAnchor,
	snapStatusWindowAnchor,
	statusWindowAnchorKey,
	statusWindowBoundsForAnchor,
} from "./status-window-anchor.js";

describe("status window anchor geometry", () => {
	it("computes all four corners with the 12px inset and supports negative work-area origins", () => {
		const workArea = { x: 0, y: 0, width: 1920, height: 1040 };
		expect(statusWindowBoundsForAnchor(workArea, "top-left")).toEqual({ x: 12, y: 12 });
		expect(statusWindowBoundsForAnchor(workArea, "top-right")).toEqual({ x: 1428, y: 12 });
		expect(statusWindowBoundsForAnchor(workArea, "bottom-right")).toEqual({ x: 1428, y: 956 });
		expect(statusWindowBoundsForAnchor(workArea, "bottom-left")).toEqual({ x: 12, y: 956 });

		const leftDisplay = { x: -1920, y: 0, width: 1920, height: 1080 };
		expect(statusWindowBoundsForAnchor(leftDisplay, "top-right")).toEqual({ x: -492, y: 12 });
		expect(statusWindowBoundsForAnchor(leftDisplay, "bottom-left")).toEqual({ x: -1908, y: 996 });
	});

	it("cycles dock positions clockwise starting from the default top-right", () => {
		const order: StatusWindowAnchor[] = ["top-right", "bottom-right", "bottom-left", "top-left", "top-right"];
		let anchor: StatusWindowAnchor = DEFAULT_STATUS_WINDOW_ANCHOR;
		expect(anchor).toBe("top-right");
		for (let index = 1; index < order.length; index++) {
			anchor = nextStatusWindowAnchor(anchor);
			expect(anchor).toBe(order[index]);
		}
	});

	it("snaps a dropped window to the nearest corner of its work area", () => {
		const workArea = { x: 0, y: 0, width: 1920, height: 1040 };
		const windowSize = { width: 480, height: 72 };
		expect(snapStatusWindowAnchor({ x: 40, y: 60, ...windowSize }, workArea)).toBe("top-left");
		expect(snapStatusWindowAnchor({ x: 1300, y: 20, ...windowSize }, workArea)).toBe("top-right");
		expect(snapStatusWindowAnchor({ x: 1400, y: 900, ...windowSize }, workArea)).toBe("bottom-right");
		expect(snapStatusWindowAnchor({ x: 30, y: 950, ...windowSize }, workArea)).toBe("bottom-left");
		// Center-based comparison: a wide bar straddling the middle snaps by its center, not its left edge.
		expect(snapStatusWindowAnchor({ x: 1180, y: 5, ...windowSize }, workArea)).toBe("top-right");
	});

	it("snaps relative to a secondary display's own work area", () => {
		const workArea = { x: -1280, y: -200, width: 1280, height: 800 };
		expect(snapStatusWindowAnchor({ x: -1260, y: -180, width: 480, height: 72 }, workArea)).toBe("top-left");
		expect(snapStatusWindowAnchor({ x: -520, y: 500, width: 480, height: 72 }, workArea)).toBe("bottom-right");
	});
});

describe("status window i18n contract", () => {
	const requiredStatusKeys = [
		"operating",
		"waiting",
		"interrupted",
		"recalled",
		"stopping",
		"released",
		"ended",
		"unconfirmed",
		"stop",
		"returnToChat",
		"dock",
		"cycleAnchor",
		"drag",
		"topLeft",
		"topRight",
		"bottomRight",
		"bottomLeft",
	] as const;

	it("provides every status-window key in both zh and en main catalogs", () => {
		const zh: Record<string, string> = zhMain.computerStatus;
		const en: Record<string, string> = enMain.computerStatus;
		for (const status of [zh, en]) {
			for (const key of requiredStatusKeys) {
				expect(typeof status[key], key).toBe("string");
				expect((status[key] ?? "").trim().length, key).toBeGreaterThan(0);
			}
			expect(status.cycleAnchor).toContain("{{position}}");
		}
		expect(zh.cycleAnchor).not.toBe(en.cycleAnchor);
	});

	it("maps every anchor to an existing catalog leaf", () => {
		const zh: Record<string, string> = zhMain.computerStatus;
		for (const anchor of ["top-left", "top-right", "bottom-right", "bottom-left"] as const) {
			const leaf = statusWindowAnchorKey(anchor);
			expect(typeof zh[leaf], anchor).toBe("string");
		}
	});
});
