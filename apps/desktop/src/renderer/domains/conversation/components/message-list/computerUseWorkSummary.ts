// Copyright The Open Forge contributors.
import type { ToolCallBlock } from "@shared/store/atoms";

export interface ComputerUseWorkSummary {
	readonly observations: number;
	readonly sent: number;
	readonly failed: number;
	readonly unknown: number;
}

const OBSERVATION_TOOLS = new Set(["computer_observe", "computer_snapshot", "computer_list_windows"]);

export function isComputerUseTool(toolName: string): boolean {
	return toolName.startsWith("computer_");
}

export function summarizeComputerUseBlocks(blocks: readonly ToolCallBlock[]): ComputerUseWorkSummary | undefined {
	if (!blocks.some((block) => isComputerUseTool(block.toolName))) return undefined;
	let observations = 0;
	let sent = 0;
	let failed = 0;
	let unknown = 0;
	for (const block of blocks) {
		if (!isComputerUseTool(block.toolName)) continue;
		if (OBSERVATION_TOOLS.has(block.toolName)) {
			observations += 1;
			continue;
		}
		const outcome = readFailure(block.result);
		if (outcome?.actionSent === "unknown" || outcome?.code === "action_outcome_unknown") {
			unknown += 1;
		} else if (block.status === "error" || block.isError) {
			failed += 1;
		} else if (block.status === "success") {
			sent += 1;
		} else if (block.status === "cancelled") {
			failed += 1;
		}
	}
	return { observations, sent, failed, unknown };
}

function readFailure(result: string | undefined): { code?: string; actionSent?: string } | undefined {
	if (!result) return undefined;
	try {
		const value: unknown = JSON.parse(result);
		if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
		const record = value as Record<string, unknown>;
		return {
			...(typeof record.code === "string" ? { code: record.code } : {}),
			...(typeof record.actionSent === "string" ? { actionSent: record.actionSent } : {}),
		};
	} catch {
		return undefined;
	}
}
