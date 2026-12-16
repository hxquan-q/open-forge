// Copyright The Open Forge contributors.
import { describe, expect, it } from "vitest";
import { describeComputerUseInvocation } from "./diagnostics.js";

describe("computer-use diagnostic projection", () => {
	it("records only opaque identifiers and typed outcomes, never input text, keys, or titles", () => {
		const entry = describeComputerUseInvocation(
			{
				sessionId: "session-1",
				turnId: "turn-1",
				scope: "scope-1",
				input: { action: "type", text: "secret-password", target: "keyboard-ref" },
			},
			{
				isError: true,
				content: [
					{
						type: "text",
						text: JSON.stringify({
							ok: false,
							code: "no_safe_keyboard_target",
							actionSent: "no",
							guidance: "Window title: Secret Document",
						}),
					},
				],
				details: { code: "no_safe_keyboard_target", actionSent: "no" },
			},
			12.4,
		);
		expect(entry).toEqual({
			action: "type",
			targetType: "keyboard",
			observationId: "keyboard-ref",
			code: "no_safe_keyboard_target",
			actionSent: "no",
			durationMs: 12,
		});
		expect(JSON.stringify(entry)).not.toContain("secret-password");
		expect(JSON.stringify(entry)).not.toContain("Secret Document");
	});
});
