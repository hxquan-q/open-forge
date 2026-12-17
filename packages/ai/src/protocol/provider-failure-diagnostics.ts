// Copyright The Open Forge contributors.
import { type Static, Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";

export const AIErrorPhaseSchema = Type.Union([
	Type.Literal("resolve"),
	Type.Literal("request"),
	Type.Literal("response"),
	Type.Literal("stream"),
	Type.Literal("decode"),
]);
export type AIErrorPhase = Static<typeof AIErrorPhaseSchema>;

const wireValueTypes = ["missing", "null", "array", "object", "string", "number", "boolean", "other"] as const;
const WireValueTypeSchema = Type.Union(wireValueTypes.map((value) => Type.Literal(value)));
export type WireValueType = (typeof wireValueTypes)[number];

export function wireValueType(value: unknown): WireValueType {
	if (value === undefined) return "missing";
	if (value === null) return "null";
	if (Array.isArray(value)) return "array";
	const type = typeof value;
	return type === "object" || type === "string" || type === "number" || type === "boolean" ? type : "other";
}

const bounded = (maxLength: number) => Type.String({ minLength: 1, maxLength });
const IssueSchema = Type.Object(
	{
		path: bounded(240),
		message: bounded(300),
		expected: Type.Optional(bounded(120)),
		actual: Type.Optional(WireValueTypeSchema),
	},
	{ additionalProperties: false },
);

export const AIResponseValidationSchema = Type.Object(
	{
		payloadType: bounded(120),
		stage: Type.Optional(
			Type.Union([Type.Literal("json_decode"), Type.Literal("wire_shape"), Type.Literal("stream_state")]),
		),
		transport: Type.Optional(Type.Union([Type.Literal("sse"), Type.Literal("websocket")])),
		eventType: Type.Optional(bounded(120)),
		eventSequence: Type.Optional(Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER })),
		errors: Type.Array(IssueSchema, { minItems: 1, maxItems: 5 }),
	},
	{ additionalProperties: false },
);

export type AIResponseValidationIssue = Readonly<Static<typeof IssueSchema>>;
export type AIResponseValidationDetails = Readonly<Omit<Static<typeof AIResponseValidationSchema>, "errors">> & {
	readonly errors: readonly AIResponseValidationIssue[];
};

export function isAIResponseValidationDetails(value: unknown): value is AIResponseValidationDetails {
	return Value.Check(AIResponseValidationSchema, value);
}

/** Legacy transport fields remain readable; new wire diagnostics never include raw values. */
export const AIProviderFailureDiagnosticProperties = {
	statusCode: Type.Optional(Type.Number()),
	provider: Type.Optional(Type.String()),
	modelId: Type.Optional(Type.String()),
	requestId: Type.Optional(Type.String()),
	providerCode: Type.Optional(Type.String()),
	phase: Type.Optional(AIErrorPhaseSchema),
	url: Type.Optional(Type.String()),
	responseHeaders: Type.Optional(Type.Record(Type.String(), Type.String())),
	responseBodyPreview: Type.Optional(Type.String()),
	retryAfterMs: Type.Optional(Type.Number({ minimum: 0 })),
	responseValidation: Type.Optional(AIResponseValidationSchema),
} as const;

const DiagnosticsSchema = Type.Object(AIProviderFailureDiagnosticProperties, { additionalProperties: false });
export type AIProviderFailureDiagnostics = Readonly<Omit<Static<typeof DiagnosticsSchema>, "responseValidation">> & {
	readonly responseValidation?: AIResponseValidationDetails;
};

/** Cross-process/history inputs are not themselves trusted AIError instances. */
export function readAIProviderFailureDiagnostics(value: unknown): AIProviderFailureDiagnostics | undefined {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
	const fields = Object.fromEntries(
		Object.entries(value).filter(([key]) => Object.hasOwn(AIProviderFailureDiagnosticProperties, key)),
	);
	return Value.Check(DiagnosticsSchema, fields) ? fields : undefined;
}
