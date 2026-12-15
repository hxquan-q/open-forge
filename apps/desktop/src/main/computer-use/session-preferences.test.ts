// Copyright The Open Forge contributors.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { createComputerUseSessionPreferences } from "./session-preferences.js";

it("defaults to off and preserves per-session choices when the preference store is reopened", async () => {
	const dir = await mkdtemp(join(tmpdir(), "computer-use-preferences-"));
	const path = join(dir, "session-preferences.json");
	try {
		const first = createComputerUseSessionPreferences(path);
		expect(await first.isEnabled("C:/sessions/a.jsonl")).toBe(false);
		await Promise.all([first.setEnabled("C:/sessions/a.jsonl", true), first.setEnabled("C:/sessions/b.jsonl", true)]);
		const reopened = createComputerUseSessionPreferences(path);
		expect(await reopened.isEnabled("C:/sessions/a.jsonl")).toBe(true);
		expect(await reopened.isEnabled("C:/sessions/b.jsonl")).toBe(true);
		expect(await reopened.isEnabled("C:/sessions/c.jsonl")).toBe(false);
		await reopened.setEnabled("C:/sessions/a.jsonl", false);
		const afterDisable = createComputerUseSessionPreferences(path);
		expect(await afterDisable.isEnabled("C:/sessions/a.jsonl")).toBe(false);
		expect(await afterDisable.isEnabled("C:/sessions/b.jsonl")).toBe(true);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});
