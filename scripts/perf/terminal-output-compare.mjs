// Copyright The Open Forge contributors.
/**
 * 比较两份 terminal-output benchmark `--out` 报告，输出机器可读趋势 verdict。
 * 小块输出 benchmark 是亚毫秒微基准；机器、运行时和夹具形状不一致时拒绝比较。
 */
import {
	assertSameValue,
	evaluateMetric as evaluateBenchmarkMetric,
	nonEmptyString,
	parseCompareArgs,
	positiveInteger,
	positiveNumber,
	readJsonReport,
	verdictFromStatuses,
	writeJsonReport,
} from "./benchmark-compare.mjs";
import { isDirectRun } from "./direct-run.mjs";

const MACHINE_KEYS = Object.freeze([
	"platform",
	"osRelease",
	"arch",
	"cpuModel",
	"logicalCpuCount",
	"totalMemoryBytes",
]);
const FIXTURE_KEYS = Object.freeze([
	"chunks",
	"chunkLength",
	"limit",
	"repeats",
	"retainedCount",
	"retainedLength",
	"holdout",
]);
const COMPARED_METRICS = Object.freeze([
	["floodPushMedianMs", "lower"],
	["replayMedianMs", "lower"],
]);

export function parseArgs(argv) {
	return parseCompareArgs(argv, { defaultToleranceRatio: 0.25 });
}

function assertReport(report, label) {
	if (!report || typeof report !== "object" || Array.isArray(report))
		throw new Error(`${label} report must be an object`);
	if (report.correctness?.ok !== true) throw new Error(`${label} report correctness.ok must be true`);
	if (!report.machine || typeof report.machine !== "object") throw new Error(`${label} report is missing machine`);
	for (const key of ["platform", "osRelease", "arch", "cpuModel"])
		nonEmptyString(report.machine[key], `${label}.machine.${key}`);
	positiveInteger(report.machine.logicalCpuCount, `${label}.machine.logicalCpuCount`);
	positiveInteger(report.machine.totalMemoryBytes, `${label}.machine.totalMemoryBytes`);
	if (!report.tools || typeof report.tools !== "object") throw new Error(`${label} report is missing tools`);
	nonEmptyString(report.tools.runtime, `${label}.tools.runtime`);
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

function assertSameMeasurementShape(baseline, current) {
	for (const key of MACHINE_KEYS) assertSameValue(baseline.machine[key], current.machine[key], `machine.${key}`);
	assertSameValue(baseline.tools.runtime, current.tools.runtime, "tools.runtime");
	for (const key of FIXTURE_KEYS) assertSameValue(baseline.fixture[key], current.fixture[key], `fixture.${key}`);
}

export function compareTerminalOutputReports(baseline, current, { toleranceRatio = 0.25 } = {}) {
	assertReport(baseline, "baseline");
	assertReport(current, "current");
	assertSameMeasurementShape(baseline, current);
	const tolerance = positiveNumber(toleranceRatio, "toleranceRatio");
	const metrics = {};
	const statuses = [];
	for (const [name, direction] of COMPARED_METRICS) {
		if (!(name in baseline.metrics) || !(name in current.metrics)) throw new Error(`missing required metric ${name}`);
		metrics[name] = evaluateBenchmarkMetric({
			name,
			baseline: baseline.metrics[name],
			current: current.metrics[name],
			direction,
			toleranceRatio: tolerance,
		});
		statuses.push(metrics[name].status);
	}
	return {
		verdict: verdictFromStatuses(statuses),
		toleranceRatio: tolerance,
		environment: {
			machine: Object.fromEntries(MACHINE_KEYS.map((key) => [key, baseline.machine[key]])),
			runtime: baseline.tools.runtime,
		},
		fixture: Object.fromEntries(FIXTURE_KEYS.map((key) => [key, baseline.fixture[key]])),
		metrics,
	};
}

function usage() {
	return "node scripts/perf/terminal-output-compare.mjs --baseline base.json --current current.json [--tolerance 0.25] [--out compare.json] [--report-only]";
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
		const result = compareTerminalOutputReports(baseline, current, { toleranceRatio: options.toleranceRatio });
		if (options.out) await writeJsonReport(options.out, result);
		console.log(`METRIC terminal-output-compare ${JSON.stringify(result)}`);
		if (result.verdict === "regression" && !options.reportOnly) process.exit(1);
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}
