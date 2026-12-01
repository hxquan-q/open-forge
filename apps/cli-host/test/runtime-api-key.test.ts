// Copyright The Open Forge contributors.
import type { Api, Model } from "@vetta/ai";
import { describe, expect, it } from "vitest";
import { inferRuntimeApiKeyProvider, injectRuntimeApiKeyArgument } from "../src/rpc/runtime-host/runtime-api-key.js";

function model(provider: string, id = "model"): Model<Api> {
	return {
		provider,
		id,
		name: id,
		api: "openai-responses",
		baseUrl: "https://example.test",
		reasoning: false,
		input: ["text"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: 1000,
		maxTokens: 100,
	};
}

describe("runtime API key argument injection", () => {
	it("infers the sole configured provider before model availability filtering", () => {
		expect(
			inferRuntimeApiKeyProvider({
				parsed: { apiKey: "cli-key" },
				models: [model("cpa-gateway")],
			}),
		).toBe("cpa-gateway");
	});

	it("infers the sole custom provider even when built-in catalog entries exist", () => {
		expect(
			inferRuntimeApiKeyProvider({
				parsed: { apiKey: "cli-key" },
				models: [model("anthropic", "claude"), model("cpa-gateway")],
				customProviders: ["cpa-gateway"],
			}),
		).toBe("cpa-gateway");
	});

	it("injects an explicit slash-model provider before initial model resolution", () => {
		const calls: Array<[string, string]> = [];
		injectRuntimeApiKeyArgument({
			parsed: { apiKey: "cli-key", model: "CPA-Gateway/custom-model" },
			models: [model("cpa-gateway", "custom-model")],
			authStorage: {
				setRuntimeApiKey(provider, key) {
					calls.push([provider, key]);
				},
			},
		});

		expect(calls).toEqual([["cpa-gateway", "cli-key"]]);
	});

	it("does not guess a provider when multiple unscoped providers are configured", () => {
		expect(
			inferRuntimeApiKeyProvider({
				parsed: { apiKey: "cli-key" },
				models: [model("one"), model("two")],
			}),
		).toBeUndefined();
	});
});
