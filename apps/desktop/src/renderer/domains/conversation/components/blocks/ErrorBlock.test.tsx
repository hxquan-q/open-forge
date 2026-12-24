// @vitest-environment jsdom
// Copyright The Open Forge contributors.
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
	useTranslation: () => ({
		t: (key: string, values?: Record<string, unknown>) =>
			values ? `${key}(${Object.values(values).join("|")})` : key,
	}),
}));

vi.mock("@tanstack/react-router", () => ({
	useNavigate: () => vi.fn(),
}));

vi.mock("../message-list/expansionStore", () => ({
	useExpansion: () => [true, () => {}],
}));

vi.mock("@vetta-org/theme-ui/chat", () => ({
	ErrorBlockView: ({
		diagnostics,
		expanded,
		detail,
		labels,
	}: {
		diagnostics?: string;
		expanded?: boolean;
		detail?: string;
		labels?: { title?: string };
	}): ReactNode => (
		<div data-testid="error-block" data-expanded={String(expanded)}>
			<span data-testid="title">{labels?.title}</span>
			<span data-testid="detail">{detail}</span>
			<pre data-testid="diagnostics">{diagnostics}</pre>
		</div>
	),
}));

import type { ErrorBlock } from "@shared/store/atoms";
import { ErrorBlockView } from "./ErrorBlock";

describe("ErrorBlock diagnostics", () => {
	it("renders collapsible validation and persistence diagnostics with i18n keys", () => {
		const block: ErrorBlock = {
			type: "error",
			id: "error-1",
			kind: "unknown",
			text: "response validation failed",
			details: {
				code: "AI_RESPONSE_VALIDATION_FAILED",
				origin: "provider",
				responseValidation: {
					payloadType: "response.output_text.delta",
					stage: "wire_shape",
					transport: "sse",
					eventType: "response.output_text.delta",
					eventSequence: 3,
					errors: [
						{
							path: "/delta",
							message: "Expected string",
							expected: "string",
							actual: "object",
						},
					],
				},
				persistence: {
					code: "conversation_invalid_event",
					stage: "validate_event",
					path: "/message/role",
					message: "Missing message role",
				},
			},
		};

		render(<ErrorBlockView block={block} />);

		const root = screen.getByTestId("error-block");
		expect(root.getAttribute("data-expanded")).toBe("true");
		const diagnostics = screen.getByTestId("diagnostics").textContent ?? "";
		expect(diagnostics).toContain("messageList.errorBlock.diagnostic.validationStage(wire_shape)");
		expect(diagnostics).toContain(
			"messageList.errorBlock.diagnostic.validationPayloadType(response.output_text.delta)",
		);
		expect(diagnostics).toContain("messageList.errorBlock.diagnostic.validationTransport(sse)");
		expect(diagnostics).toContain("messageList.errorBlock.diagnostic.validationEventType(response.output_text.delta)");
		expect(diagnostics).toContain("messageList.errorBlock.diagnostic.validationEventSequence(3)");
		expect(diagnostics).toContain(
			"messageList.errorBlock.diagnostic.validationIssue(/delta|Expected string|string|object)",
		);
		expect(diagnostics).toContain("messageList.errorBlock.diagnostic.persistenceCode(conversation_invalid_event)");
		expect(diagnostics).toContain("messageList.errorBlock.diagnostic.persistenceStage(validate_event)");
		expect(diagnostics).toContain("messageList.errorBlock.diagnostic.persistencePath(/message/role)");
		expect(diagnostics).toContain("messageList.errorBlock.diagnostic.persistenceMessage(Missing message role)");
	});

	it("omits empty diagnostics and marks missing expected/actual values", () => {
		render(
			<ErrorBlockView
				block={{
					type: "error",
					id: "error-2",
					kind: "unknown",
					text: "plain error",
					details: {
						code: "AI_TRANSPORT_FAILED",
						responseValidation: {
							payloadType: "OpenAI Responses stream event",
							stage: "stream_state",
							errors: [{ path: "/item", message: "broken" }],
						},
					},
				}}
			/>,
		);

		const diagnostics = screen.getByTestId("diagnostics").textContent ?? "";
		expect(diagnostics).toContain("messageList.errorBlock.diagnostic.validationIssue(/item|broken|—|—)");
		expect(diagnostics).not.toContain("messageList.errorBlock.diagnostic.persistence");
	});
});
