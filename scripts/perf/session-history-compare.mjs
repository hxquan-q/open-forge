// Copyright The Open Forge contributors.
/**
 * 比较两份 session-history benchmark `--out` 报告，输出机器可读趋势 verdict。
 * 只比较同一夹具形状；跨机器或跨夹具的数字不能直接视为回归。
 */
import {
	evaluateMetric as evaluateBenchmarkMetric,
	parseCompareArgs,
	positiveNumber,
	readJsonReport,
	verdictFromStatuses,
	writeJsonReport,
} from "./benchmark-compare.mjs";
import { isDirectRun } from "./direct-run.mjs";

const COMPARED_METRICS = Object.freeze([
	["listWarmMedianMs", "lower"],
	["wholeReadMedianMs", "lower"],
	["unchangedCacheMedianMs", "lower"],
	["incrementalReadMedianMs", "lower"],
	["finalWholeReadMedianMs", "lower"],
	["incrementalSpeedup", "higher"],
]);

const FIXTURE_KEYS = Object.freeze(["sessions", "initialTurns", "finalTurns", "fileSizeBytes", "holdout"]);

export function parseArgs(argv) {
	return parseCompareArgs(argv);
}

export const evaluateMetric = evaluateBenchmarkMetric;

function assertComparableReport(report, label) {
	if (!report || typeof report !== "object" || Array.isArray(report))
		throw new Error(`${label} report must be an object`);
	if (report.correctness?.ok !== true) throw new Error(`${label} report correctness.ok must be true`);
	if (!report.fixture || typeof report.fixture !== "object") throw new Error(`${label} report is missing fixture`);
	for (const key of FIXTURE_KEYS) {
		const value = report.fixture[key];
		if (key === "holdout") {
			if (typeof value !== "boolean") throw new Error(`${label} fixture.${key} must be a boolean`);
		} else if (!Number.isSafeInteger(value) || value < 1) {
			throw new Error(`${label} fixture.${key} must be a positive integer`);
		}
	}
	if (!report.metrics || typeof report.metrics !== "object") throw new Error(`${label} report is missing metrics`);
}

function assertSameFixture(baseline, current) {
	for (const key of FIXTURE_KEYS) {
		if (baseline.fixture[key] !== current.fixture[key]) {
			throw new Error(
				`fixture ${key} differs: baseline=${String(baseline.fixture[key])} current=${String(current.fixture[key])}`,
			);
		}
	}
}

export function compareSessionHistoryReports(baseline, current, { toleranceRatio = 0.1 } = {}) {
	assertComparableReport(baseline, "baseline");
	assertComparableReport(current, "current");
	assertSameFixture(baseline, current);
	const tolerance = positiveNumber(toleranceRatio, "toleranceRatio");
	const metrics = {};
	for (const [name, direction] of COMPARED_METRICS) {
		if (!(name in baseline.metrics) || !(name in current.metrics)) throw new Error(`missing required metric ${name}`);
		metrics[name] = evaluateMetric({
			name,
			baseline: baseline.metrics[name],
			current: current.metrics[name],
			direction,
			toleranceRatio: tolerance,
		});
	}
	const statuses = Object.values(metrics).map((metric) => metric.status);
	const verdict = verdictFromStatuses(statuses);
	return {
		verdict,
		toleranceRatio: tolerance,
		fixture: Object.fromEntries(FIXTURE_KEYS.map((key) => [key, baseline.fixture[key]])),
		metrics,
	};
}

function usage() {
	return "node scripts/perf/session-history-compare.mjs --baseline base.json --current current.json [--tolerance 0.1] [--out compare.json] [--report-only]";
}

if (isDirectRun(import.meta.url)) {
	try {
		const options = parseArgs(process.argv.slice(2));
		if (options.help) {
			console.log(usage());
			process.exit(0);
		}
		const baseline = await readJsonReport(options.baseline, "baseline");
		const current = await readJsonReport(options.current, "current");
		const result = compareSessionHistoryReports(baseline, current, { toleranceRatio: options.toleranceRatio });
		if (options.out) await writeJsonReport(options.out, result);
		console.log(`METRIC session-history-compare ${JSON.stringify(result)}`);
		if (result.verdict === "regression" && !options.reportOnly) process.exit(1);
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}
