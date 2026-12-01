// Modified by The Open Forge contributors.
// @vitest-environment jsdom

import { expect, it } from "vitest";
import { matchesRecordedShortcut } from "./platform";

it("accepts ctrl-prefixed bindings through the Windows/Linux mod key", () => {
	expect(matchesRecordedShortcut("mod+tab", "ctrl+tab", false)).toBe(true);
	expect(matchesRecordedShortcut("mod+shift+tab", "ctrl+tab", false)).toBe(false);
});

it("keeps exact ctrl matching on macOS", () => {
	expect(matchesRecordedShortcut("ctrl+tab", "ctrl+tab", true)).toBe(true);
	expect(matchesRecordedShortcut("mod+tab", "ctrl+tab", true)).toBe(false);
});
