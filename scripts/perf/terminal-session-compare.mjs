// Copyright The Open Forge contributors.
/**
 * 比较两份 TerminalSession fanout 或真实 PTY 输出洪水 benchmark `--out` 报告。
 * 只有机器、运行时、报告类型与夹具形状一致时才输出趋势 verdict。
 */
import {
	assertSameArray,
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
const FLOOD_FIXTURE_KEYS = Object.freeze(["chunks", "chunkLength", "totalBytes", "repeats", "holdout"]);
const INTERACTIVE_FIXTURE_KEYS = Object.freeze([
	"shell",
	"shellFamily",
	"home",
	"cols",
	"rows",
	"shellArgs",
	"tokenLength",
	"tailTokenLength",
	"rounds",
	"holdout",
]);
const KINDS = Object.freeze({
	fanout: Object.freeze({
		fixtureKeys: FLOOD_FIXTURE_KEYS,
		metrics: Object.freeze([
			["emitMedianMs", "lower"],
			["drainMedianMs", "lower"],
			["dataEventCountMedian", "lower"],
		]),
	}),
	"pty-flood": Object.freeze({
		fixtureKeys: FLOOD_FIXTURE_KEYS,
		metrics: Object.freeze([
			["drainMedianMs", "lower"],
			["sessionDataEventCountMedian", "lower"],
		]),
	}),
	"pty-interactive": Object.freeze({
		fixtureKeys: INTERACTIVE_FIXTURE_KEYS,
		metrics: Object.freeze([
			["startupTokenMedianMs", "lower"],
			["tailExitMedianMs", "lower"],
			["dataEventCountMedian", "lower"],
		]),
	}),
});

export function parseArgs(argv) {
	return parseCompareArgs(argv, { defaultToleranceRatio: 0.25 });
}

function assertReport(report, label) {
	if (!report || typeof report !== "object" || Array.isArray(report))
		throw new Error(`${label} report must be an object`);
	if (report.correctness?.ok !== true) throw new Error(`${label} report correctness.ok must be true`);
	if (report.verdict !== "ok") throw new Error(`${label} report verdict must be ok`);
	if (!report.machine || typeof report.machine !== "object") throw new Error(`${label} report is missing machine`);
	for (const key of ["platform", "osRelease", "arch", "cpuModel"])
		nonEmptyString(report.machine[key], `${label}.machine.${key}`);
	positiveInteger(report.machine.logicalCpuCount, `${label}.machine.logicalCpuCount`);
	positiveInteger(report.machine.totalMemoryBytes, `${label}.machine.totalMemoryBytes`);
	if (!report.tools || typeof report.tools !== "object") throw new Error(`${label} report is missing tools`);
	for (const [key, value] of Object.entries(report.tools)) nonEmptyString(value, `${label}.tools.${key}`);
	if (!report.fixture || typeof report.fixture !== "object") throw new Error(`${label} report is missing fixture`);
	if (!report.metrics || typeof report.metrics !== "object") throw new Error(`${label} report is missing metrics`);
}

function assertFixtureShape(report, label, kind) {
	if (kind === "pty-interactive") {
		if (!/^[a-f0-9]{64}$/.test(report.tools.shellSha256 || ""))
			throw new Error(`${label}.tools.shellSha256 must be a SHA-256 hex digest`);
		for (const key of ["shell", "shellFamily", "home"])
			nonEmptyString(report.fixture[key], `${label}.fixture.${key}`);
		for (const key of ["cols", "rows", "tokenLength", "tailTokenLength", "rounds"])
			positiveInteger(report.fixture[key], `${label}.fixture.${key}`);
		if (
			!Array.isArray(report.fixture.shellArgs) ||
			report.fixture.shellArgs.some((value) => typeof value !== "string")
		)
			throw new Error(`${label}.fixture.shellArgs must be a string array`);
		if (typeof report.fixture.holdout !== "boolean") throw new Error(`${label}.fixture.holdout must be a boolean`);
		return;
	}
	for (const key of FLOOD_FIXTURE_KEYS) {
		const value = report.fixture[key];
		if (key === "holdout") {
			if (typeof value !== "boolean") throw new Error(`${label} fixture.${key} must be a boolean`);
		} else if (!Number.isSafeInteger(value) || value < 1) {
			throw new Error(`${label} fixture.${key} must be a positive integer`);
		}
	}
}

function detectKind(report, label) {
	const fanout = typeof report.metrics.fanoutCompressionRatio === "number";
	const ptyFlood = typeof report.metrics.rawPtyDataEventCountMedian === "number";
	const interactive = typeof report.metrics.postTailExitMedianMs === "number";
	if ([fanout, ptyFlood, interactive].filter(Boolean).length !== 1)
		throw new Error(`${label} report must match exactly one terminal session benchmark kind`);
	if (fanout) return "fanout";
	if (ptyFlood) return "pty-flood";
	return "pty-interactive";
}

function assertSameMeasurementShape(baseline, current, kind) {
	for (const key of MACHINE_KEYS) assertSameValue(baseline.machine[key], current.machine[key], `machine.${key}`);
	const baselineToolKeys = Object.keys(baseline.tools).sort();
	assertSameValue(JSON.stringify(baselineToolKeys), JSON.stringify(Object.keys(current.tools).sort()), "tools keys");
	for (const key of baselineToolKeys) assertSameValue(baseline.tools[key], current.tools[key], `tools.${key}`);
	for (const key of KINDS[kind].fixtureKeys) {
		if (key === "shellArgs") assertSameArray(baseline.fixture[key], current.fixture[key], `fixture.${key}`);
		else assertSameValue(baseline.fixture[key], current.fixture[key], `fixture.${key}`);
	}
}

export function compareTerminalSessionReports(baseline, current, { toleranceRatio = 0.25 } = {}) {
	assertReport(baseline, "baseline");
	assertReport(current, "current");
	const baselineKind = detectKind(baseline, "baseline");
	const currentKind = detectKind(current, "current");
	assertSameValue(baselineKind, currentKind, "benchmark kind");
	assertFixtureShape(baseline, "baseline", baselineKind);
	assertFixtureShape(current, "current", currentKind);
	assertSameMeasurementShape(baseline, current, baselineKind);
	const tolerance = positiveNumber(toleranceRatio, "toleranceRatio");
	const metrics = {};
	const statuses = [];
	for (const [name, direction] of KINDS[baselineKind].metrics) {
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
		kind: baselineKind,
		toleranceRatio: tolerance,
		environment: {
			machine: Object.fromEntries(MACHINE_KEYS.map((key) => [key, baseline.machine[key]])),
			tools: { ...baseline.tools },
		},
		fixture: Object.fromEntries(KINDS[baselineKind].fixtureKeys.map((key) => [key, baseline.fixture[key]])),
		metrics,
	};
}

function usage() {
	return "node scripts/perf/terminal-session-compare.mjs --baseline base.json --current current.json [--tolerance 0.25] [--out compare.json] [--report-only]";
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
		const result = compareTerminalSessionReports(baseline, current, { toleranceRatio: options.toleranceRatio });
		if (options.out) await writeJsonReport(options.out, result);
		console.log(`METRIC terminal-session-compare ${JSON.stringify(result)}`);
		if (result.verdict === "regression" && !options.reportOnly) process.exit(1);
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}
