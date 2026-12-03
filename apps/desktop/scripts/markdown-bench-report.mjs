// Copyright The Open Forge contributors.

export function validateMarkdownBenchmarkResults(results) {
	if (!Array.isArray(results) || results.length === 0) throw new Error("markdown benchmark results must be a non-empty array");
	for (const result of results) {
		const name = result?.name ?? "<unknown>";
		if (result?.correctness?.textContentMatches === false) {
			throw new Error(`markdown benchmark oracle failed for ${name}: visible text mismatch at ${result?.correctness?.textDifferenceIndex ?? "unknown"}; streamed=${JSON.stringify(result?.correctness?.streamedTextDifference ?? "")}; plain=${JSON.stringify(result?.correctness?.plainTextDifference ?? "")}`);
		}
		if (result?.correctness?.matchesPlainRender !== true) {
			const detail = result?.correctness?.firstDifferenceIndex ?? "unknown";
			throw new Error(`markdown benchmark oracle failed for ${name}; first difference index: ${detail}; streamed=${JSON.stringify(result?.correctness?.streamedDifference ?? "")}; plain=${JSON.stringify(result?.correctness?.plainDifference ?? "")}`);
		}
	}
	return { scenarioCount: results.length, oracle: "pass" };
}
