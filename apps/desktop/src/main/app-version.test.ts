// Modified by The Open Forge contributors.
import { describe, expect, it, vi } from "vitest";

const electronState = vi.hoisted(() => ({ isPackaged: true, version: "9.8.7" }));

vi.mock("electron", () => ({
	app: {
		get isPackaged() {
			return electronState.isPackaged;
		},
		getVersion: () => electronState.version,
	},
}));

import { getAppVersion } from "./app-version.js";

describe("getAppVersion", () => {
	it("打包环境使用 Electron app.getVersion", () => {
		electronState.isPackaged = true;
		electronState.version = "9.8.7";
		expect(getAppVersion()).toBe("9.8.7");
	});

	it("开发环境回退到 Desktop package.json 版本", () => {
		electronState.isPackaged = false;
		electronState.version = "0.0.0";
		const version = getAppVersion();
		expect(version).toMatch(/^\d+\.\d+\.\d+/);
		expect(version).not.toBe("0.0.0");
	});
});
