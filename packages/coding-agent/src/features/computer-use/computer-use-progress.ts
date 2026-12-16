// Copyright The Open Forge contributors.

import type { ComputerUseActionSent } from "./computer-use-contract.js";
export type { ComputerUseActionSent };
export type ComputerUseStopCode =
	| "stopped_no_progress"
	| "stopped_repeated_failure"
	| "stopped_outcome_unknown"
	| "stopped_action_budget"
	| "stopped_permission_denied"
	| "stopped_user_stop"
	| "stopped_target_changed";

export interface ComputerUseStop {
	readonly code: ComputerUseStopCode;
	readonly guidance: string;
}

export interface ComputerUseOutcome {
	readonly toolName: string;
	readonly readOnly: boolean;
	readonly isError: boolean;
	readonly code?: string;
	readonly actionSent?: ComputerUseActionSent;
}

export interface ComputerUseActionGate {
	readonly allowed: boolean;
	readonly code?: string;
	readonly guidance?: string;
}

const MAX_REJECTED_ATTEMPTS = 3;
const MAX_REPEATED_REJECTED = 2;
const MAX_UNKNOWN_OUTCOMES = 2;
export const MAX_COMPUTER_USE_ACTIONS_PER_TURN = 50;
const REJECTED_STOP_CODES = new Map<string, ComputerUseStopCode>([
	["unauthorized", "stopped_permission_denied"],
	["permission_denied", "stopped_permission_denied"],
	["cancelled", "stopped_user_stop"],
	["input_yield_recalled", "stopped_user_stop"],
	["input_yield_expired", "stopped_user_stop"],
	["stop_failed", "stopped_user_stop"],
	["input_yield_target_changed", "stopped_target_changed"],
]);
const REOBSERVE_CODES = new Set([
	"stale_reference",
	"stale_target",
	"screenshot_expired",
	"no_safe_keyboard_target",
	"action_outcome_unknown",
]);
const STOP_GUIDANCE: Readonly<Record<ComputerUseStopCode, string>> = {
	stopped_no_progress:
		"No confirmable progress was made after repeated computer input failures. Stop sending desktop input in this turn; report the target, the last confirmed state, and the failure instead of retrying.",
	stopped_repeated_failure:
		"The same computer input failure repeated without progress. Stop sending desktop input in this turn; report the target, the last confirmed state, and the failure instead of switching methods or retrying.",
	stopped_outcome_unknown:
		"More than one computer input ended with an unknown outcome. Stop sending desktop input in this turn and report that the result could not be verified.",
	stopped_action_budget:
		"This turn reached its bounded computer input action budget. Stop sending desktop input and report the last confirmed state.",
	stopped_permission_denied:
		"Desktop input is no longer authorized for this turn. Stop sending input and report the authorization state.",
	stopped_user_stop:
		"The user stopped or took over desktop control. Stop sending input and report the last confirmed state.",
	stopped_target_changed:
		"The confirmed desktop target changed while control was yielded. Stop sending input and report the change.",
};

/**
 * Turn-local no-progress policy. Observations are not progress; only a
 * successfully dispatched input resets the failure streak. An unknown
 * outcome requires a fresh successful observation before any more input.
 */
export class ComputerUseProgressPolicy {
	private rejected = 0;
	private lastRejectedCode: string | undefined;
	private repeatedCodeCount = 0;
	private unknownOutcomes = 0;
	private requiresObservation = false;
	private totalActions = 0;
	private stopped: ComputerUseStop | undefined;

	get stop(): ComputerUseStop | undefined {
		return this.stopped;
	}

	get requiresFreshObservation(): boolean {
		return this.requiresObservation;
	}

	gate(readOnly: boolean): ComputerUseActionGate {
		if (readOnly) return { allowed: true };
		if (this.stopped) {
			return { allowed: false, code: this.stopped.code, guidance: this.stopped.guidance };
		}
		if (this.requiresObservation) {
			return {
				allowed: false,
				code: "observation_required",
				guidance:
					"The previous input may have taken effect or the reference became stale. Observe the target again before sending more input. Do not repeat or substitute the input.",
			};
		}
		if (this.totalActions >= MAX_COMPUTER_USE_ACTIONS_PER_TURN) {
			this.stopped = { code: "stopped_action_budget", guidance: STOP_GUIDANCE.stopped_action_budget };
			return { allowed: false, code: this.stopped.code, guidance: this.stopped.guidance };
		}
		return { allowed: true };
	}

	record(outcome: ComputerUseOutcome): void {
		if (this.stopped) return;
		if (outcome.readOnly) {
			if (!outcome.isError) this.requiresObservation = false;
			return;
		}
		this.totalActions += 1;
		if (!outcome.isError) {
			this.rejected = 0;
			this.lastRejectedCode = undefined;
			this.repeatedCodeCount = 0;
			this.unknownOutcomes = 0;
			this.requiresObservation = false;
			return;
		}
		const code = outcome.code ?? "unknown_failure";
		const stopCode = REJECTED_STOP_CODES.get(code);
		if (stopCode) {
			this.stopped = { code: stopCode, guidance: STOP_GUIDANCE[stopCode] };
			return;
		}
		if (outcome.actionSent === "unknown" || code === "action_outcome_unknown") {
			this.unknownOutcomes += 1;
			this.requiresObservation = true;
			if (this.unknownOutcomes >= MAX_UNKNOWN_OUTCOMES) {
				this.stopped = { code: "stopped_outcome_unknown", guidance: STOP_GUIDANCE.stopped_outcome_unknown };
			}
			return;
		}
		if (outcome.actionSent === "yes") {
			this.unknownOutcomes += 1;
			this.requiresObservation = true;
			if (this.unknownOutcomes >= MAX_UNKNOWN_OUTCOMES) {
				this.stopped = { code: "stopped_outcome_unknown", guidance: STOP_GUIDANCE.stopped_outcome_unknown };
			}
			return;
		}
		this.rejected += 1;
		if (code === this.lastRejectedCode) this.repeatedCodeCount += 1;
		else {
			this.lastRejectedCode = code;
			this.repeatedCodeCount = 1;
		}
		if (REOBSERVE_CODES.has(code)) this.requiresObservation = true;
		if (this.repeatedCodeCount >= MAX_REPEATED_REJECTED) {
			this.stopped = { code: "stopped_repeated_failure", guidance: STOP_GUIDANCE.stopped_repeated_failure };
		} else if (this.rejected >= MAX_REJECTED_ATTEMPTS) {
			this.stopped = { code: "stopped_no_progress", guidance: STOP_GUIDANCE.stopped_no_progress };
		}
	}
}
