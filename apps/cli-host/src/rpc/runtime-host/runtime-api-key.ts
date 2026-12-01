// Copyright The Open Forge contributors.
import type { Api, Model } from "@vetta/ai";
import type { CodingAgentBootstrap } from "@vetta/coding-agent/bootstrap";

type RuntimeApiKeyArgs = Pick<CodingAgentBootstrap["parsed"], "apiKey" | "model" | "provider">;
type RuntimeApiKeyAuthStorage = Pick<CodingAgentBootstrap["authStorage"], "setRuntimeApiKey">;

export function injectRuntimeApiKeyArgument(options: {
	readonly parsed: RuntimeApiKeyArgs;
	readonly models: readonly Model<Api>[];
	readonly defaultProvider?: string;
	readonly customProviders?: readonly string[];
	readonly authStorage: RuntimeApiKeyAuthStorage;
}): void {
	if (!options.parsed.apiKey) return;
	const provider = inferRuntimeApiKeyProvider(options);
	if (provider) options.authStorage.setRuntimeApiKey(provider, options.parsed.apiKey);
}

export function inferRuntimeApiKeyProvider(options: {
	readonly parsed: RuntimeApiKeyArgs;
	readonly models: readonly Model<Api>[];
	readonly defaultProvider?: string;
	readonly customProviders?: readonly string[];
}): string | undefined {
	const { parsed, models } = options;
	if (parsed.provider) return canonicalProvider(parsed.provider, models) ?? parsed.provider;
	if (parsed.model) {
		const slashIndex = parsed.model.indexOf("/");
		if (slashIndex > 0) {
			const provider = canonicalProvider(parsed.model.slice(0, slashIndex), models);
			if (provider) return provider;
		}
		const exactMatches = models.filter((model) => model.id.toLowerCase() === parsed.model?.toLowerCase());
		if (exactMatches.length === 1) return exactMatches[0].provider;
	}
	if (options.defaultProvider) return canonicalProvider(options.defaultProvider, models) ?? options.defaultProvider;
	if (options.customProviders?.length === 1) return options.customProviders[0];
	const providers = new Set(models.map((model) => model.provider));
	return providers.size === 1 ? [...providers][0] : undefined;
}

function canonicalProvider(provider: string, models: readonly Model<Api>[]): string | undefined {
	const lower = provider.toLowerCase();
	return models.find((model) => model.provider.toLowerCase() === lower)?.provider;
}
