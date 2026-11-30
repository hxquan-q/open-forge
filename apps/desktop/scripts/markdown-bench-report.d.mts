// Copyright The Open Forge contributors.

export interface MarkdownBenchmarkResult {
	name?: string;
	correctness?: {
		matchesPlainRender?: boolean;
		textContentMatches?: boolean;
		firstDifferenceIndex?: number | null;
	};
}

export function validateMarkdownBenchmarkResults(results: MarkdownBenchmarkResult[]): {
	scenarioCount: number;
	oracle: "pass";
};
