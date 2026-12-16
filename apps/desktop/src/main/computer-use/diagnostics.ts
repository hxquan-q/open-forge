// Copyright The Open Forge contributors.
import {
	type ComputerUseActionSent,
	type ComputerUseInput,
	type ComputerUseRequest,
	computerUseInputObservationId,
	computerUseInputTargetType,
} from "@vetta/coding-agent/function-extensions";
import type { RuntimeToolResult } from "@vetta/runtime-core/kernel";

export interface ComputerUseInvocationLog {
	readonly action: ComputerUseInput["action"];
	readonly targetType: string;
	readonly observationId?: string;
	readonly code?: string;
	readonly actionSent?: ComputerUseActionSent;
	readonly progress?: { readonly completed: number; readonly total: number };
	readonly durationMs: number;
}

export function describeComputerUseInvocation(
	request: ComputerUseRequest,
	result: RuntimeToolResult,
	durationMs: number,
): ComputerUseInvocationLog {
	const details =
		result.details && typeof result.details === "object" && !Array.isArray(result.details)
			? (result.details as Record<string, unknown>)
			: undefined;
	const text = result.content.find((item) => item.type === "text");
	let parsed: Record<string, unknown> | undefined;
	if (text?.type === "text") {
		try {
			const value: unknown = JSON.parse(text.text);
			if (value && typeof value === "object" && !Array.isArray(value)) parsed = value as Record<string, unknown>;
		} catch {
			// Non-JSON receipts contain no structured diagnostic fields.
		}
	}
	const code =
		typeof details?.code === "string" ? details.code : typeof parsed?.code === "string" ? parsed.code : undefined;
	const actionSent =
		details?.actionSent === "no" || details?.actionSent === "yes" || details?.actionSent === "unknown"
			? details.actionSent
			: parsed?.actionSent === "no" || parsed?.actionSent === "yes" || parsed?.actionSent === "unknown"
				? parsed.actionSent
				: undefined;
	const progress =
		details?.progress && typeof details.progress === "object" && !Array.isArray(details.progress)
			? (details.progress as { completed?: unknown; total?: unknown })
			: undefined;
	const observationId =
		typeof details?.observationId === "string" ? details.observationId : computerUseInputObservationId(request.input);
	return {
		action: request.input.action,
		targetType: computerUseInputTargetType(request.input),
		...(observationId ? { observationId } : {}),
		...(code ? { code } : {}),
		...(actionSent ? { actionSent } : {}),
		...(typeof progress?.completed === "number" && typeof progress.total === "number"
			? { progress: { completed: progress.completed, total: progress.total } }
			: {}),
		durationMs: Math.max(0, Math.round(durationMs)),
	};
}
