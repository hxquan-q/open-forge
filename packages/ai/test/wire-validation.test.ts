// Modified by The Open Forge contributors.
import { Type } from "@sinclair/typebox";
import { describe, expect, it } from "vitest";
import { validateWirePayload } from "../src/provider-kit/wire-validation.js";

const schema = Type.Object({ type: Type.Literal("delta"), index: Type.Number() });

describe("wire payload validation", () => {
	it("returns a typed valid payload", () => {
		const result = validateWirePayload(schema, { type: "delta", index: 1 }, { payloadType: "test event" });

		expect(result.index).toBe(1);
	});

	it("throws a structured response validation error without echoing the raw value", () => {
		let thrown: unknown;
		try {
			validateWirePayload(schema, { type: "delta", index: "one" }, { provider: "test", payloadType: "test event" });
		} catch (error) {
			thrown = error;
		}
		expect(thrown).toMatchObject({
			code: "AI_RESPONSE_VALIDATION_FAILED",
			provider: "test",
			phase: "stream",
			metadata: {
				payloadType: "test event",
				stage: "wire_shape",
				errors: [{ path: "/index", message: "Expected number", expected: "number", actual: "string" }],
			},
		});
		const metadata = (thrown as { readonly metadata?: { readonly errors?: readonly Record<string, unknown>[] } })
			.metadata;
		expect(metadata?.errors?.[0]).not.toHaveProperty("received");
		expect(JSON.stringify(thrown)).not.toContain('"one"');
	});
});
