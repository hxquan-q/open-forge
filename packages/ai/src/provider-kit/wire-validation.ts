// Modified by The Open Forge contributors.
import type { Static, TSchema } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import {
	AI_ERROR_CODES,
	AIError,
	type AIResponseValidationDetails,
	type Provider,
	wireValueType,
} from "../protocol/index.js";

export interface WireValidationContext {
	readonly provider?: Provider;
	readonly payloadType: string;
	readonly pathPrefix?: string;
}

export function validateWirePayload<TSchemaValue extends TSchema>(
	schema: TSchemaValue,
	value: unknown,
	context: WireValidationContext,
): Static<TSchemaValue> {
	if (Value.Check(schema, value)) return value as Static<TSchemaValue>;
	const errors = [];
	for (const error of Value.Errors(schema, value)) {
		const expected = expectedType(error.schema);
		errors.push({
			path: (`${context.pathPrefix ?? ""}${error.path}` || "/").slice(0, 240),
			message: `Expected ${expected}`,
			expected,
			actual: wireValueType(error.value),
		});
		if (errors.length === 5) break;
	}
	const metadata = {
		payloadType: context.payloadType.slice(0, 120),
		stage: "wire_shape",
		errors,
	} satisfies AIResponseValidationDetails;
	throw new AIError(AI_ERROR_CODES.RESPONSE_VALIDATION_FAILED, `${context.payloadType} response validation failed`, {
		provider: context.provider,
		phase: "stream",
		metadata,
	});
}

function expectedType(schema: TSchema): string {
	if (typeof schema.type === "string") return schema.type.slice(0, 120);
	if (Array.isArray(schema.anyOf)) return "union member";
	return "schema value";
}
