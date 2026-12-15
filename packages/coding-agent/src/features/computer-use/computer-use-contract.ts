// Copyright The Open Forge contributors.
import { type Static, Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import type { RuntimeToolResult, SessionInputRequest } from "@vetta/runtime-core/kernel";
import { defineSessionExtensionFunction } from "@vetta/runtime-core/session-extensions";

export const COMPUTER_OBSERVE_TOOL = "computer_observe";
export const computerUseRef = Type.String({ minLength: 1, maxLength: 128 });
export const computerUseElement = { snapshotId: computerUseRef, element: Type.Integer({ minimum: 1, maximum: 256 }) };
export const computerUsePoint = { revision: computerUseRef, x: Type.Integer(), y: Type.Integer() };
export const computerUseClickCount = Type.Optional(Type.Union([Type.Literal(1), Type.Literal(2)]));
export const computerUseScrollAmount = Type.Integer({ minimum: -120, maximum: 120 });
export const computerUseText = Type.String({ maxLength: 16_384 });
const object = { additionalProperties: false } as const;
export const ComputerUseInputSchema = Type.Union([
	Type.Object({ action: Type.Literal("observe") }, object),
	Type.Object({ action: Type.Literal("snapshot"), window: Type.Optional(computerUseRef) }, object),
	Type.Object({ action: Type.Literal("list_windows") }, object),
	Type.Object({ action: Type.Literal("focus_window"), window: computerUseRef }, object),
	Type.Object({ action: Type.Literal("click"), ...computerUsePoint, count: computerUseClickCount }, object),
	Type.Object({ action: Type.Literal("click"), ...computerUseElement, count: Type.Optional(Type.Literal(1)) }, object),
	Type.Object({ action: Type.Literal("press"), keys: computerUseRef, target: Type.Optional(computerUseRef) }, object),
	Type.Object({ action: Type.Literal("type"), text: computerUseText, target: Type.Optional(computerUseRef) }, object),
	Type.Object({ action: Type.Literal("type"), ...computerUseElement, text: computerUseText }, object),
	Type.Object({ action: Type.Literal("scroll"), ...computerUsePoint, amount: computerUseScrollAmount }, object),
	Type.Object({ action: Type.Literal("scroll"), ...computerUseElement, amount: computerUseScrollAmount }, object),
]);
export type ComputerUseInput = Static<typeof ComputerUseInputSchema>;
export function readComputerUseInput(input: unknown): ComputerUseInput {
	if (!Value.Check(ComputerUseInputSchema, input)) throw new Error("Invalid computer_use input");
	return input;
}
export interface ComputerUseRequest {
	readonly sessionId: string;
	readonly turnId: string;
	readonly scope: string;
	readonly input: ComputerUseInput;
}

export type ComputerUseScopeRequest = { readonly sessionId: string; readonly turnId: string } & (
	| { readonly action: "admit"; readonly requests: readonly (SessionInputRequest | undefined)[] }
	| { readonly action: "release" }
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
