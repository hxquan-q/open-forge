// Copyright The Open Forge contributors.
import { describe, expect, it } from "vitest";
import { ComputerUseProgressPolicy } from "./computer-use-progress.js";

function failed(
	policy: ComputerUseProgressPolicy,
	code: string,
	actionSent: "no" | "unknown" = "no",
	readOnly = false,
) {
	policy.record({ toolName: "computer_click_point", readOnly, isError: true, code, actionSent });
}

describe("computer use no-progress policy", () => {
	it("allows one evidence-based correction for a different failure but stops the same failure twice", () => {
		const correction = new ComputerUseProgressPolicy();
		failed(correction, "uia_pattern_unavailable");
		failed(correction, "incomplete_locator");
		failed(correction, "stale_reference");
		expect(correction.gate(false).allowed).toBe(false);
		expect(correction.stop?.code).toBe("stopped_no_progress");

		const repeated = new ComputerUseProgressPolicy();
		failed(repeated, "uia_pattern_unavailable");
		failed(repeated, "uia_pattern_unavailable");
		expect(repeated.gate(false).allowed).toBe(false);
		expect(repeated.stop?.code).toBe("stopped_repeated_failure");
	});

	it("requires a fresh observation after an unknown outcome and never permits a second blind retry", () => {
		const policy = new ComputerUseProgressPolicy();
		failed(policy, "action_outcome_unknown", "unknown");
		const blocked = policy.gate(false);
		expect(blocked).toMatchObject({ allowed: false, code: "observation_required" });
		policy.record({ toolName: "computer_observe", readOnly: true, isError: false });
		expect(policy.gate(false).allowed).toBe(true);
		policy.record({ toolName: "computer_click_point", readOnly: false, isError: false });
		expect(policy.gate(false).allowed).toBe(true);
	});

	it("does not treat observations alone as progress and keeps a normal verified workflow running", () => {
		const stuck = new ComputerUseProgressPolicy();
		failed(stuck, "coordinates_out_of_range");
		stuck.record({ toolName: "computer_observe", readOnly: true, isError: false });
		failed(stuck, "coordinates_out_of_range");
		expect(stuck.stop?.code).toBe("stopped_repeated_failure");

		const healthy = new ComputerUseProgressPolicy();
		for (let index = 0; index < 10; index++) {
			healthy.record({ toolName: "computer_observe", readOnly: true, isError: false });
			healthy.record({ toolName: "computer_click_point", readOnly: false, isError: false, actionSent: "yes" });
		}
		expect(healthy.gate(false).allowed).toBe(true);
		expect(healthy.stop).toBeUndefined();
	});

	it("halts input immediately on permission denial or user stop but still allows read-only tools", () => {
		for (const [code, stop] of [
			["unauthorized", "stopped_permission_denied"],
			["cancelled", "stopped_user_stop"],
			["input_yield_target_changed", "stopped_target_changed"],
		] as const) {
			const policy = new ComputerUseProgressPolicy();
			failed(policy, code);
			expect(policy.stop?.code).toBe(stop);
			expect(policy.gate(false).allowed).toBe(false);
			expect(policy.gate(true).allowed).toBe(true);
		}
	});

	it("stops after a bounded total number of actions", () => {
		const policy = new ComputerUseProgressPolicy();
		for (let index = 0; index < 50; index++) {
			policy.record({ toolName: "computer_type", readOnly: false, isError: false, actionSent: "yes" });
		}
		expect(policy.gate(true).allowed).toBe(true);
		expect(policy.gate(false)).toMatchObject({ allowed: false, code: "stopped_action_budget" });
	});
});
