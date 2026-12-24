// Copyright The Open Forge contributors.

import { describe, expect, it } from "vitest";
import { ComputerUseSessionAuthority } from "./session-authority.js";

describe("computer use authority", () => {
	it("requires the actual composer request and actual eligible session, not copied request data", () => {
		const authority = new ComputerUseSessionAuthority();
		authority.register("code", "C:/code.jsonl", true);
		authority.register("team", "C:/team.jsonl", false);
		authority.setEnabled("code", true);
		authority.setEnabled("team", true);
		const request = { displayText: "Use the editor", payload: { metadata: { computerUse: true } } };
		const generation = authority.get("code")?.generation;
		authority.captureComposerRequest("code", generation)?.(request);
		expect(authority.captureComposerRequest("team", generation)).toBeUndefined();
		expect(authority.admit("team", "team-turn", [request])).toBeUndefined();
		expect(authority.admit("code", "replayed", [structuredClone(request)])).toBeUndefined();
		const scope = authority.admit("code", "turn", [request]);
		expect(scope).toBeDefined();
		expect(authority.allows("code", "turn", scope ?? "")).toBe(true);
		expect(authority.allows("code", "another-turn", scope ?? "")).toBe(false);
		expect(authority.allows("team", "turn", scope ?? "")).toBe(false);
	});

	it("keeps the started scope when switched off, but invalidates requests still waiting in the queue", () => {
		const authority = new ComputerUseSessionAuthority();
		authority.register("code", "C:/code.jsonl", true);
		authority.setEnabled("code", true);
		const direct = { displayText: "First message", payload: {} };
		const queued = { displayText: "Follow-up", payload: {} };
		const generation = authority.get("code")?.generation;
		authority.captureComposerRequest("code", generation)?.(direct);
		authority.captureComposerRequest("code", generation)?.(queued);
		const scope = authority.admit("code", "turn", [direct]);
		authority.setEnabled("code", false);
		expect(authority.allows("code", "turn", scope ?? "")).toBe(true);
		authority.setEnabled("code", true);
		expect(authority.admit("code", "turn", [queued])).toBeUndefined();
		expect(authority.allows("code", "turn", scope ?? "")).toBe(false);
	});

	it("rotates scope for a new eligible input within the same turn and clears it on release", () => {
		const authority = new ComputerUseSessionAuthority();
		authority.register("code", "C:/code.jsonl", true);
		authority.setEnabled("code", true);
		const direct = { displayText: "First message", payload: {} };
		const queued = { displayText: "Follow-up", payload: {} };
		const generation = authority.get("code")?.generation;
		authority.captureComposerRequest("code", generation)?.(direct);
		authority.captureComposerRequest("code", generation)?.(queued);
		const first = authority.admit("code", "turn", [direct]);
		const second = authority.admit("code", "turn", [queued]);
		expect(second).toBeDefined();
		expect(second).not.toBe(first);
		expect(authority.allows("code", "turn", first ?? "")).toBe(false);
		expect(authority.allows("code", "turn", second ?? "")).toBe(true);
		authority.release("code", "turn");
		expect(authority.allows("code", "turn", second ?? "")).toBe(false);
		expect(authority.admit("code", "later", [queued])).toBeUndefined();
	});

	it("denies the whole batch if mixed with an untrusted queued input", () => {
		const authority = new ComputerUseSessionAuthority();
		authority.register("code", "C:/code.jsonl", true, true);
		const queued = { displayText: "Follow-up", payload: {} };
		authority.captureComposerRequest("code", authority.get("code")?.generation)?.(queued);
		expect(authority.admit("code", "turn", [undefined, queued])).toBeUndefined();
		expect(authority.admit("code", "turn", [queued])).toBeUndefined();
	});

	it("does not revive a submission waiting before registration if its composer generation changed", () => {
		const authority = new ComputerUseSessionAuthority();
		authority.register("code", "C:/code.jsonl", true);
		const offGeneration = authority.get("code")?.generation;
		authority.setEnabled("code", true);
		expect(authority.captureComposerRequest("code", offGeneration)).toBeUndefined();
		const previousGeneration = authority.get("code")?.generation;
		authority.setEnabled("code", false);
		authority.setEnabled("code", true);
		expect(authority.captureComposerRequest("code", previousGeneration)).toBeUndefined();
		expect(authority.captureComposerRequest("code", authority.get("code")?.generation)).toBeDefined();
	});
});
