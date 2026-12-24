// Copyright The Open Forge contributors.

import type { ComputerUseActionSent } from "./computer-use-contract.js";
export type { ComputerUseActionSent };
export type ComputerUseStopCode = "stopped_permission_denied" | "stopped_user_stop";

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

const STOP_CODES = new Map<string, ComputerUseStopCode>([
	["unauthorized", "stopped_permission_denied"],
	["permission_denied", "stopped_permission_denied"],
	["cancelled", "stopped_user_stop"],
	["input_yield_recalled", "stopped_user_stop"],
	["stop_failed", "stopped_user_stop"],
]);
const OBSERVATION_TOOLS = new Set(["computer_snapshot", "computer_observe"]);
const STOP_GUIDANCE: Readonly<Record<ComputerUseStopCode, string>> = {
	stopped_permission_denied:
		"Desktop input is no longer authorized for this turn. Stop sending input and report the authorization state.",
	stopped_user_stop:
		"The user stopped or took over desktop control. Stop sending input, do not resume or restore desktop actions automatically, and report the last confirmed state.",
};

/**
 * Turn-local immediate safety policy. Only explicit user or permission stops
 * close the turn; failed actions and unknown outcomes do not accumulate into a
 * stop. An unknown outcome still requires a fresh successful observation before
 * any further input.
 */
export class ComputerUseProgressPolicy {
	private requiresObservation = false;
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
					"The previous input may have taken effect. Observe the target again before sending more input. Do not repeat or substitute the input.",
			};
		}
		return { allowed: true };
	}

	record(outcome: ComputerUseOutcome): void {
		if (this.stopped) return;
		if (outcome.isError && outcome.code) {
			const stopCode = STOP_CODES.get(outcome.code);
			if (stopCode) {
				this.stopped = { code: stopCode, guidance: STOP_GUIDANCE[stopCode] };
				return;
			}
			if (
				!outcome.readOnly &&
				(outcome.code === "action_outcome_unknown" ||
					outcome.actionSent === "unknown" ||
					outcome.actionSent === "yes")
			) {
				this.requiresObservation = true;
				return;
			}
		}
		if (outcome.readOnly) {
			if (!outcome.isError && OBSERVATION_TOOLS.has(outcome.toolName)) this.requiresObservation = false;
			return;
		}
		if (!outcome.isError) this.requiresObservation = false;
	}
}
