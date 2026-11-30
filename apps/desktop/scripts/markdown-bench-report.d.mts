// Copyright The Open Forge contributors.

export interface MarkdownBenchmarkResult {
	name?: string;
	correctness?: {
		matchesPlainRender?: boolean;
		firstDifferenceIndex?: number | null;
	};
}

export function validateMarkdownBenchmarkResults(results: MarkdownBenchmarkResult[]): {
	scenarioCount: number;
	oracle: "pass";
};
