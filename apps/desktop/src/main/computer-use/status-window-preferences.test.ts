// Copyright The Open Forge contributors.
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { StatusWindowAnchor } from "./status-window-anchor.js";
import { createStatusWindowPreferences } from "./status-window-preferences.js";

const cleanup: string[] = [];
afterEach(async () => {
	for (const dir of cleanup.splice(0)) await rm(dir, { recursive: true, force: true });
});

async function preferencePath(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "computer-status-window-"));
	cleanup.push(dir);
	return join(dir, "status-window-preferences.json");
}

describe("status window preferences", () => {
	it("defaults to top-right and preserves the saved anchor across reopen", async () => {
		const path = await preferencePath();
		const first = createStatusWindowPreferences(path);
		expect(first.load()).toBe("top-right");
		await first.setAnchor("bottom-left");
		expect(first.load()).toBe("bottom-left");

		const reopened = createStatusWindowPreferences(path);
		expect(reopened.load()).toBe("bottom-left");
		expect(JSON.parse(await readFile(path, "utf8"))).toEqual({ schemaVersion: 1, anchor: "bottom-left" });
		await reopened.setAnchor("top-left");
		expect(createStatusWindowPreferences(path).load()).toBe("top-left");
	});

	it("serializes concurrent changes so the last requested anchor wins", async () => {
		const path = await preferencePath();
		const prefs = createStatusWindowPreferences(path);
		await Promise.all([prefs.setAnchor("bottom-right"), prefs.setAnchor("bottom-left"), prefs.setAnchor("top-left")]);
		expect(prefs.load()).toBe("top-left");
		expect(JSON.parse(await readFile(path, "utf8"))).toEqual({ schemaVersion: 1, anchor: "top-left" });
	});

	it("falls back to top-right for corrupt, incompatible or unknown anchor data", async () => {
		const cases = [
			"{not-json",
			JSON.stringify({ schemaVersion: 2, anchor: "bottom-left" }),
			JSON.stringify({ schemaVersion: 1, anchor: "center" }),
			JSON.stringify({ schemaVersion: 1, anchor: "bottom-left", x: 100, y: 100 }),
			JSON.stringify({ schemaVersion: 1 }),
		];
		for (const content of cases) {
			const path = await preferencePath();
			await writeFile(path, content);
			const prefs = createStatusWindowPreferences(path);
			expect(prefs.load(), content).toBe("top-right");
			await prefs.setAnchor("bottom-right");
			expect(JSON.parse(await readFile(path, "utf8"))).toEqual({ schemaVersion: 1, anchor: "bottom-right" });
		}
	});

	it("rejects invalid anchors without touching the persisted value", async () => {
		const path = await preferencePath();
		const prefs = createStatusWindowPreferences(path);
		await prefs.setAnchor("bottom-left");
		await expect(prefs.setAnchor("center" as StatusWindowAnchor)).rejects.toThrow("invalid_status_window_anchor");
		expect(createStatusWindowPreferences(path).load()).toBe("bottom-left");
	});
});
