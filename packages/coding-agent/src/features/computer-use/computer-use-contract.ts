// Copyright The Open Forge contributors.
import { type Static, Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import type { RuntimeToolResult, SessionInputRequest } from "@vetta/runtime-core/kernel";
import { defineRuntimeObservation } from "@vetta/runtime-core/observation";
import { defineSessionExtensionFunction } from "@vetta/runtime-core/session-extensions";

export const COMPUTER_OBSERVE_TOOL = "computer_observe";
export const computerUseRef = Type.String({ minLength: 1, maxLength: 128 });
export const computerUseElement = { snapshotId: computerUseRef, element: Type.Integer({ minimum: 1, maximum: 256 }) };
export const computerUsePoint = { revision: computerUseRef, x: Type.Integer(), y: Type.Integer() };
export const computerUseClickCount = Type.Optional(Type.Integer({ minimum: 1, maximum: 2 }));
export const computerUseScrollAmount = Type.Integer({ minimum: -120, maximum: 120 });
export const computerUseText = Type.String({ maxLength: 16_384 });
export const computerUseDragPoint = {
	revision: computerUseRef,
	fromX: Type.Integer(),
	fromY: Type.Integer(),
	toX: Type.Integer(),
	toY: Type.Integer(),
};
export type ComputerUseModifier = "shift" | "ctrl" | "alt";
export type ComputerUseButton = "left" | "right" | "middle";
const computerUseButtonSchema = Type.Union([Type.Literal("left"), Type.Literal("right"), Type.Literal("middle")], {
	description: "Mouse button; defaults to left.",
});
const computerUseModifiersSchema = Type.Array(
	Type.Union([Type.Literal("shift"), Type.Literal("ctrl"), Type.Literal("alt")]),
	{
		maxItems: 3,
		uniqueItems: true,
		description: "Modifier keys held for the complete gesture. Windows-key shortcuts are not available.",
	},
);
export const computerUseButton = Type.Optional(computerUseButtonSchema);
export const computerUseModifiers = Type.Optional(computerUseModifiersSchema);
const object = { additionalProperties: false } as const;
export const ComputerUseInputSchema = Type.Union([
	Type.Object({ action: Type.Literal("observe") }, object),
	Type.Object({ action: Type.Literal("snapshot"), window: Type.Optional(computerUseRef) }, object),
	Type.Object({ action: Type.Literal("list_windows") }, object),
	Type.Object({ action: Type.Literal("focus_window"), window: computerUseRef }, object),
	Type.Object(
		{
			action: Type.Literal("click"),
			...computerUsePoint,
			count: computerUseClickCount,
			button: computerUseButton,
			modifiers: computerUseModifiers,
		},
		object,
	),
	Type.Object({ action: Type.Literal("click"), ...computerUseElement }, object),
	Type.Object({ action: Type.Literal("press"), keys: computerUseRef, target: computerUseRef }, object),
	Type.Object({ action: Type.Literal("type"), text: computerUseText, target: computerUseRef }, object),
	Type.Object({ action: Type.Literal("type"), ...computerUseElement, text: computerUseText }, object),
	Type.Object(
		{
			action: Type.Literal("scroll"),
			...computerUsePoint,
			amount: computerUseScrollAmount,
			modifiers: computerUseModifiers,
		},
		object,
	),
	Type.Object({ action: Type.Literal("scroll"), ...computerUseElement, amount: computerUseScrollAmount }, object),
	Type.Object(
		{
			action: Type.Literal("drag"),
			...computerUseDragPoint,
			button: computerUseButton,
			modifiers: computerUseModifiers,
		},
		object,
	),
]);
export type ComputerUseInput = Static<typeof ComputerUseInputSchema>;
export type ComputerUseActionSent = "no" | "yes" | "unknown";
export type ComputerUseInputErrorCode =
	| "incomplete_locator"
	| "conflicting_locators"
	| "unexpected_field"
	| "missing_field"
	| "invalid_field_value"
	| "invalid_scroll_amount"
	| "invalid_input";
export class ComputerUseInputError extends Error {
	constructor(
		readonly code: ComputerUseInputErrorCode,
		message: string,
	) {
		super(message);
		this.name = "ComputerUseInputError";
	}
}
const inputFailureHints: Readonly<Record<ComputerUseInputErrorCode, string>> = {
	incomplete_locator:
		"Provide one complete locator: snapshotId and element for an element tool, or revision, x and y for a point tool. No input was sent.",
	conflicting_locators:
		"Use only one locator. Element tools take snapshotId and element; point tools take revision, x and y. Do not mix them. No input was sent.",
	unexpected_field: "Remove fields that the selected computer use tool does not declare. No input was sent.",
	missing_field:
		"Provide every required field. Physical keyboard tools also need target from a fresh observation's keyboardTarget. No input was sent.",
	invalid_field_value:
		"Check field types and ranges. Coordinates are non-negative screenshot pixels, element is 1-256, and text is bounded. No input was sent.",
	invalid_scroll_amount: "amount must be a non-zero integer between -120 and 120. No input was sent.",
	invalid_input: "Use only the fields declared by the selected computer use tool. No input was sent.",
};
export function computerUseInputFailureMessage(code: ComputerUseInputErrorCode): string {
	return `Invalid computer_use input [${code}]: ${inputFailureHints[code]}`;
}
function shapeFailure(input: unknown, expectedAction?: string): ComputerUseInputErrorCode {
	if (typeof input !== "object" || input === null || Array.isArray(input)) return "invalid_input";
	const value = input as Record<string, unknown>;
	const action = typeof value.action === "string" ? value.action : expectedAction;
	const keys = new Set(Object.keys(value));
	const element = "snapshotId" in value || "element" in value;
	const point = "revision" in value || "x" in value || "y" in value;
	const target = "target" in value;
	const hasElementPair = "snapshotId" in value && "element" in value;
	const hasPoint = "revision" in value && "x" in value && "y" in value;
	if (action === "click" || action === "scroll") {
		if (element && (point || "target" in value)) return "conflicting_locators";
		if (point && !hasPoint) return "incomplete_locator";
		if (element && !hasElementPair) return "incomplete_locator";
		if (!element && !point) return "incomplete_locator";
		if (element && ("count" in value || "modifiers" in value || "button" in value)) return "unexpected_field";
		if (action === "scroll" && typeof value.amount === "number" && value.amount === 0) return "invalid_scroll_amount";
		const allowed =
			action === "click"
				? new Set(["action", "snapshotId", "element", "revision", "x", "y", "count", "button", "modifiers"])
				: new Set(["action", "snapshotId", "element", "revision", "x", "y", "amount", "modifiers"]);
		if ([...keys].some((key) => !allowed.has(key))) return "unexpected_field";
		return "invalid_field_value";
	}
	if (action === "drag") {
		if (element) return "conflicting_locators";
		if (!hasPoint || !("fromX" in value && "fromY" in value && "toX" in value && "toY" in value))
			return "incomplete_locator";
		const allowed = new Set(["action", "revision", "fromX", "fromY", "toX", "toY", "button", "modifiers"]);
		if ([...keys].some((key) => !allowed.has(key))) return "unexpected_field";
		return "invalid_field_value";
	}
	if (action === "type") {
		if (element && target) return "conflicting_locators";
		if (element && !hasElementPair) return "incomplete_locator";
		if (!element && !target) return "missing_field";
		if (element && "target" in value) return "conflicting_locators";
		const allowed = element
			? new Set(["action", "snapshotId", "element", "text"])
			: new Set(["action", "text", "target"]);
		if ([...keys].some((key) => !allowed.has(key))) return "unexpected_field";
		return "invalid_field_value";
	}
	if (action === "press") {
		if (!target) return "missing_field";
		const allowed = new Set(["action", "keys", "target"]);
		if ([...keys].some((key) => !allowed.has(key))) return "unexpected_field";
		return "invalid_field_value";
	}
	if (action === "focus_window") {
		if (!("window" in value)) return "missing_field";
		const allowed = new Set(["action", "window"]);
		if ([...keys].some((key) => !allowed.has(key))) return "unexpected_field";
		return "invalid_field_value";
	}
	const allowedByAction: Readonly<Record<string, ReadonlySet<string>>> = {
		observe: new Set(["action"]),
		list_windows: new Set(["action"]),
		snapshot: new Set(["action", "window"]),
	};
	const allowed = action ? allowedByAction[action] : undefined;
	if (!allowed) return "invalid_input";
	if ([...keys].some((key) => !allowed.has(key))) return "unexpected_field";
	return "invalid_field_value";
}
export function readComputerUseInput(input: unknown): ComputerUseInput {
	if (!Value.Check(ComputerUseInputSchema, input)) {
		const code = shapeFailure(input);
		throw new ComputerUseInputError(code, computerUseInputFailureMessage(code));
	}
	const value = input as Record<string, unknown>;
	if (value.action === "scroll" && value.amount === 0) {
		throw new ComputerUseInputError("invalid_scroll_amount", computerUseInputFailureMessage("invalid_scroll_amount"));
	}
	return input as ComputerUseInput;
}
export function isReadOnlyComputerUseInput(input: Pick<ComputerUseInput, "action">): boolean {
	return input.action === "observe" || input.action === "snapshot" || input.action === "list_windows";
}
export interface ComputerUseRequest {
	readonly sessionId: string;
	readonly turnId: string;
	readonly scope: string;
	readonly input: ComputerUseInput;
}
export function computerUseInputTargetType(input: ComputerUseInput): string {
	if (input.action === "observe") return "desktop";
	if (input.action === "snapshot") {
		if (!input.window || input.window === "foreground") return "foreground";
		return input.window === "desktop" || input.window === "taskbar" ? input.window : "window";
	}
	if (input.action === "list_windows" || input.action === "focus_window") return "window";
	if (input.action === "press" || (input.action === "type" && !("element" in input))) return "keyboard";
	return "element" in input ? "element" : "point";
}
export function computerUseInputObservationId(input: ComputerUseInput): string | undefined {
	if ("revision" in input) return input.revision;
	if ("snapshotId" in input) return input.snapshotId;
	if (input.action === "press" || (input.action === "type" && !("element" in input))) return input.target;
	if (input.action === "focus_window") return input.window;
	return undefined;
}
export const COMPUTER_USE_OBSERVATION_DOMAIN = "coding-agent.computer-use";
export interface ComputerUseDiagnostic {
	readonly phase: "model_request";
	readonly toolName: string;
	readonly targetType: string;
	readonly observationId?: string;
	readonly code?: string;
	readonly actionSent?: ComputerUseActionSent;
	readonly imageInProviderRequest?: boolean;
	readonly imageOmissionReason?: string;
	readonly finalizationMs: number;
	readonly totalFinalizationMs: number;
}
export const COMPUTER_USE_DIAGNOSTIC_OBSERVATION = defineRuntimeObservation<ComputerUseDiagnostic>(
	COMPUTER_USE_OBSERVATION_DOMAIN,
	"diagnostic",
	"info",
);
export function computerUseToolTargetType(toolName: string): string {
	if (toolName === "computer_observe") return "desktop";
	if (toolName === "computer_snapshot") return "foreground";
	if (toolName === "computer_list_windows" || toolName === "computer_focus_window") return "window";
	if (toolName === "computer_press" || toolName === "computer_type") return "keyboard";
	if (
		toolName === "computer_set_value" ||
		toolName === "computer_click_element" ||
		toolName === "computer_scroll_element"
	)
		return "element";
	if (
		toolName === "computer_click_point" ||
		toolName === "computer_scroll_point" ||
		toolName === "computer_drag_point"
	)
		return "point";
	return "unknown";
}
export type ComputerUseScopeRequest = { readonly sessionId: string; readonly turnId: string } & (
	| { readonly action: "admit"; readonly requests: readonly (SessionInputRequest | undefined)[] }
	| { readonly action: "release"; readonly completed?: true }
);
export const COMPUTER_USE_SCOPE_FUNCTION = defineSessionExtensionFunction<ComputerUseScopeRequest, string | undefined>(
	"coding-agent.computer-use",
	"scope",
);
export const COMPUTER_USE_FUNCTION = defineSessionExtensionFunction<ComputerUseRequest, RuntimeToolResult>(
	"coding-agent.computer-use",
	"invoke",
);
export const COMPUTER_USE_DESCRIPTION =
	"Operate the Windows desktop using fresh accessibility snapshots, with screenshots as a fallback.";
