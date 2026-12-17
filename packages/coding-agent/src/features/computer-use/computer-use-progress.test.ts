// Copyright The Open Forge contributors.
import { describe, expect, it } from "vitest";
import { ComputerUseProgressPolicy } from "./computer-use-progress.js";

function failed(
	policy: ComputerUseProgressPolicy,
	code: string,
	actionSent: "no" | "unknown" | "yes" = "no",
	readOnly = false,
	toolName = "computer_click_point",
) {
	policy.record({ toolName, readOnly, isError: true, code, actionSent });
}

function observed(policy: ComputerUseProgressPolicy, toolName = "computer_snapshot") {
	policy.record({ toolName, readOnly: true, isError: false });
}

describe("computer use immediate safety policy", () => {
	it("does not stop the turn after repeated rejected actions or a large action count", () => {
		const policy = new ComputerUseProgressPolicy();
		for (let index = 0; index < 10; index++) failed(policy, "uia_pattern_unavailable");
		for (let index = 0; index < 60; index++) {
			policy.record({ toolName: "computer_type", readOnly: false, isError: false, actionSent: "yes" });
		}
		expect(policy.stop).toBeUndefined();
		expect(policy.gate(false).allowed).toBe(true);
	});

	it("requires a fresh observation after an unknown outcome and never permits a blind retry", () => {
		const policy = new ComputerUseProgressPolicy();
		failed(policy, "action_outcome_unknown", "unknown");
		const blocked = policy.gate(false);
		expect(blocked).toMatchObject({ allowed: false, code: "observation_required" });
		policy.record({ toolName: "computer_list_windows", readOnly: true, isError: false });
		expect(policy.gate(false).allowed).toBe(false);
		policy.record({ toolName: "computer_observe", readOnly: true, isError: false });
		expect(policy.gate(false).allowed).toBe(true);
		policy.record({ toolName: "computer_click_point", readOnly: false, isError: false, actionSent: "yes" });
		expect(policy.gate(false).allowed).toBe(true);
		expect(policy.stop).toBeUndefined();
	});

	it("does not stop the turn after repeated unknown outcomes once each is followed by a fresh observation", () => {
		const policy = new ComputerUseProgressPolicy();
		for (let index = 0; index < 5; index++) {
			failed(policy, "action_outcome_unknown", "unknown");
			expect(policy.gate(false)).toMatchObject({ allowed: false, code: "observation_required" });
			observed(policy, index % 2 === 0 ? "computer_snapshot" : "computer_observe");
			expect(policy.gate(false).allowed).toBe(true);
		}
		expect(policy.stop).toBeUndefined();
	});

	it("treats an error with dispatched input as unknown until a fresh observation", () => {
		const policy = new ComputerUseProgressPolicy();
		failed(policy, "backend_failed", "yes");
		expect(policy.gate(false)).toMatchObject({ allowed: false, code: "observation_required" });
		observed(policy);
		expect(policy.gate(false).allowed).toBe(true);
	});

	it("allows a pre-dispatch stale reference failure to be followed by a new action without stopping the turn", () => {
		const policy = new ComputerUseProgressPolicy();
		failed(policy, "stale_reference");
		failed(policy, "stale_reference");
		expect(policy.stop).toBeUndefined();
		expect(policy.gate(false).allowed).toBe(true);
		observed(policy);
		expect(policy.gate(false).allowed).toBe(true);
	});

	it("halts input immediately on permission denial or user stop but still allows read-only tools", () => {
		for (const [code, stop] of [
			["unauthorized", "stopped_permission_denied"],
			["permission_denied", "stopped_permission_denied"],
			["cancelled", "stopped_user_stop"],
			["input_yield_recalled", "stopped_user_stop"],
			["stop_failed", "stopped_user_stop"],
		] as const) {
			const policy = new ComputerUseProgressPolicy();
			failed(policy, code);
			expect(policy.stop?.code).toBe(stop);
			expect(policy.gate(false).allowed).toBe(false);
			expect(policy.gate(true).allowed).toBe(true);
		}
	});

	it("applies a permission hard stop even when the refusal came from a read-only call", () => {
		const policy = new ComputerUseProgressPolicy();
		policy.record({
			toolName: "computer_snapshot",
			readOnly: true,
			isError: true,
			code: "unauthorized",
			actionSent: "no",
		});
		expect(policy.stop?.code).toBe("stopped_permission_denied");
		expect(policy.gate(false).allowed).toBe(false);
	});
});
