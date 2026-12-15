// Copyright The Open Forge contributors.
import type { BrowserWindow } from "electron";
import { describe, expect, it } from "vitest";
import { ComputerWindowDisplay, captureExclusionSupported } from "./display.js";

function windowFixture() {
	let visible = true;
	let minimized = false;
	let protection = false;
	let destroyed = false;
	const value = {
		isDestroyed: () => destroyed,
		isVisible: () => visible,
		isMinimized: () => minimized,
		hide: () => {
			visible = false;
		},
		minimize: () => {
			minimized = true;
		},
		showInactive: () => {
			visible = true;
			minimized = false;
		},
		setContentProtection: (next: boolean) => {
			protection = next;
		},
		destroy: () => {
			destroyed = true;
		},
	};
	return {
		window: value as unknown as BrowserWindow,
		visible: () => visible,
		minimized: () => minimized,
		protection: () => protection,
	};
}

function fixture(recall = true, exclusion = true) {
	const main = windowFixture();
	const other = windowFixture();
	const display = new ComputerWindowDisplay({
		main: () => main.window,
		all: () => [main.window, other.window],
		canRecallHiddenMain: () => recall,
		canExclude: () => exclusion,
	});
	return { main, other, display };
}

describe("computer use display", () => {
	it("yields visible surfaces and restores them without activating them", () => {
		const { main, other, display } = fixture();
		const restore = display.yield();
		expect(main.visible()).toBe(false);
		expect(other.visible()).toBe(false);
		restore();
		expect(main.visible()).toBe(true);
		expect(other.visible()).toBe(true);
	});
	it("keeps the main window accessible from the taskbar when a tray is unavailable", () => {
		const { main, other, display } = fixture(false);
		const restore = display.yield();
		expect(main.visible()).toBe(true);
		expect(main.minimized()).toBe(true);
		expect(other.visible()).toBe(false);
		restore();
		expect(main.minimized()).toBe(false);
		expect(other.visible()).toBe(true);
	});
	it("excludes every live Vetta surface without hiding it and returns protection to normal", () => {
		const { main, other, display } = fixture();
		const restore = display.exclude();
		expect(main.visible()).toBe(true);
		expect(other.visible()).toBe(true);
		expect(main.protection()).toBe(true);
		expect(other.protection()).toBe(true);
		other.window.destroy();
		expect(() => restore()).not.toThrow();
		expect(main.protection()).toBe(false);
	});
	it("falls back to window yield when capture exclusion is unavailable", () => {
		const { main, other, display } = fixture(true, false);
		const restore = display.exclude();
		expect(main.visible()).toBe(false);
		expect(other.visible()).toBe(false);
		restore();
		expect(main.visible()).toBe(true);
		expect(other.visible()).toBe(true);
	});
	it("treats the capture exclusion floor as Windows 10 build 19041", () => {
		expect(captureExclusionSupported("10.0.26200")).toBe(true);
		expect(captureExclusionSupported("10.0.19041")).toBe(true);
		expect(captureExclusionSupported("10.0.19040")).toBe(false);
		expect(captureExclusionSupported("6.1.7601")).toBe(false);
		expect(captureExclusionSupported("unexpected")).toBe(false);
	});
});
