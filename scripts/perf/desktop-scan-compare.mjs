// Copyright The Open Forge contributors.
/**
 * 比较两份 Desktop baseline 报告的扫描 warm 样本，输出机器可读趋势 verdict。
 * 首轮 firstMs 受 OS cache 状态影响，不作为回归信号；机器、扫描根与扫描负载不一致时拒绝比较。
 */

import { summarizeValues } from "./baseline-stats.mjs";
import {
	evaluateMetric as evaluateBenchmarkMetric,
	nonNegativeNumber as nonNegativeBenchmarkNumber,
	parseCompareArgs,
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
const COMPARED_METRICS = Object.freeze([
	["walkWarmP50Ms", (scan) => scan.walk.firstRest.restSummary.p50],
	["searchWarmP50Ms", (scan) => scan.search.firstRest.restSummary.p50],
]);

export function parseArgs(argv) {
	return parseCompareArgs(argv, { defaultToleranceRatio: 0.2 });
}

function nonEmptyString(value, label) {
	if (typeof value !== "string" || value.length === 0) throw new Error(`${label} must be a non-empty string`);
	return value;
}

function nonNegativeInteger(value, label) {
	if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${label} must be a non-negative integer`);
	return value;
}

function positiveInteger(value, label) {
	if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${label} must be a positive integer`);
	return value;
}

function assertObject(value, label) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must be an object`);
	return value;
}

function assertTimingSamples(samplesMs, expectedRuns, label) {
	if (!Array.isArray(samplesMs) || samplesMs.length !== expectedRuns) {
		throw new Error(`${label}.samplesMs length must match parameters.runs`);
	}
	for (const [index, value] of samplesMs.entries()) {
		nonNegativeBenchmarkNumber(value, `${label}.samplesMs[${index}]`);
	}
}

function assertWarmSummary(firstRest, label, samplesMs) {
	assertObject(firstRest, `${label}.firstRest`);
	nonNegativeBenchmarkNumber(firstRest.firstMs, `${label}.firstRest.firstMs`);
	if (!Array.isArray(firstRest.restSamplesMs) || firstRest.restSamplesMs.length === 0) {
		throw new Error(`${label}.firstRest.restSamplesMs must be a non-empty array`);
	}
	if (firstRest.firstMs !== samplesMs[0]) throw new Error(`${label}.firstRest.firstMs must equal the first sample`);
	if (
		firstRest.restSamplesMs.length !== samplesMs.length - 1 ||
		firstRest.restSamplesMs.some((value, index) => value !== samplesMs[index + 1])
	) {
		throw new Error(`${label}.firstRest.restSamplesMs must equal the trailing samples`);
	}
	for (const [index, value] of firstRest.restSamplesMs.entries()) {
		nonNegativeBenchmarkNumber(value, `${label}.firstRest.restSamplesMs[${index}]`);
	}
	assertObject(firstRest.restSummary, `${label}.firstRest.restSummary`);
	nonNegativeBenchmarkNumber(firstRest.restSummary.p50, `${label}.firstRest.restSummary.p50`);
	const expected = summarizeValues(firstRest.restSamplesMs);
	if (firstRest.restSummary.n !== firstRest.restSamplesMs.length || firstRest.restSummary.p50 !== expected.p50) {
		throw new Error(`${label}.firstRest.restSummary must summarize restSamplesMs`);
	}
}

function assertReport(report, label) {
	assertObject(report, `${label} report`);
	if (report.schemaVersion !== 1) throw new Error(`${label}.schemaVersion must be 1`);
	if (report.tool !== "scripts/perf/desktop-baseline.mjs") {
		throw new Error(`${label}.tool must be scripts/perf/desktop-baseline.mjs`);
	}
	if (report.units?.time !== "ms") throw new Error(`${label}.units.time must be ms`);
	assertObject(report.machine, `${label}.machine`);
	for (const key of ["platform", "osRelease", "arch", "cpuModel"]) {
		nonEmptyString(report.machine[key], `${label}.machine.${key}`);
	}
	positiveInteger(report.machine.logicalCpuCount, `${label}.machine.logicalCpuCount`);
	positiveInteger(report.machine.totalMemoryBytes, `${label}.machine.totalMemoryBytes`);
	assertObject(report.tools, `${label}.tools`);
	nonEmptyString(report.tools.runtime, `${label}.tools.runtime`);
	assertObject(report.parameters, `${label}.parameters`);
	const runs = positiveInteger(report.parameters.runs, `${label}.parameters.runs`);
	nonEmptyString(report.parameters.scanRoot, `${label}.parameters.scanRoot`);
	nonEmptyString(report.parameters.keyword, `${label}.parameters.keyword`);

	const scan = assertObject(report.scan, `${label}.scan`);
	const walk = assertObject(scan.walk, `${label}.scan.walk`);
	nonEmptyString(walk.method, `${label}.scan.walk.method`);
	if (!Array.isArray(walk.skippedDirectories) || walk.skippedDirectories.some((value) => typeof value !== "string")) {
		throw new Error(`${label}.scan.walk.skippedDirectories must be a string array`);
	}
	nonNegativeInteger(walk.files, `${label}.scan.walk.files`);
	positiveInteger(walk.directories, `${label}.scan.walk.directories`);
	assertTimingSamples(walk.samplesMs, runs, `${label}.scan.walk`);
	assertWarmSummary(walk.firstRest, `${label}.scan.walk`, walk.samplesMs);

	const search = assertObject(scan.search, `${label}.scan.search`);
	if (search.available !== true) throw new Error(`${label}.scan.search.available must be true`);
	nonEmptyString(search.tool, `${label}.scan.search.tool`);
	nonEmptyString(search.version, `${label}.scan.search.version`);
	if (!Array.isArray(search.arguments) || search.arguments.some((value) => typeof value !== "string")) {
		throw new Error(`${label}.scan.search.arguments must be a string array`);
	}
	nonNegativeInteger(search.matchedFiles, `${label}.scan.search.matchedFiles`);
	assertTimingSamples(search.samplesMs, runs, `${label}.scan.search`);
	assertWarmSummary(search.firstRest, `${label}.scan.search`, search.samplesMs);
}

function assertSameValue(baseline, current, label) {
	if (baseline !== current) {
		throw new Error(`${label} differs: baseline=${String(baseline)} current=${String(current)}`);
	}
}

function assertSameEnvironment(baseline, current) {
	for (const key of MACHINE_KEYS) assertSameValue(baseline.machine[key], current.machine[key], `machine.${key}`);
	assertSameValue(baseline.tools.runtime, current.tools.runtime, "tools.runtime");
	for (const key of ["runs", "scanRoot", "keyword"]) {
		assertSameValue(baseline.parameters[key], current.parameters[key], `parameters.${key}`);
	}
	assertSameValue(baseline.scan.walk.method, current.scan.walk.method, "scan.walk.method");
	assertSameValue(
		JSON.stringify(baseline.scan.walk.skippedDirectories),
		JSON.stringify(current.scan.walk.skippedDirectories),
		"scan.walk.skippedDirectories",
	);
	assertSameValue(baseline.scan.walk.files, current.scan.walk.files, "scan.walk.files");
	assertSameValue(baseline.scan.walk.directories, current.scan.walk.directories, "scan.walk.directories");
	assertSameValue(baseline.scan.search.tool, current.scan.search.tool, "scan.search.tool");
	assertSameValue(baseline.scan.search.version, current.scan.search.version, "scan.search.version");
	assertSameValue(
		JSON.stringify(baseline.scan.search.arguments),
		JSON.stringify(current.scan.search.arguments),
		"scan.search.arguments",
	);
	assertSameValue(baseline.scan.search.matchedFiles, current.scan.search.matchedFiles, "scan.search.matchedFiles");
}

export function compareDesktopScanReports(baseline, current, { toleranceRatio = 0.2 } = {}) {
	assertReport(baseline, "baseline");
	assertReport(current, "current");
	assertSameEnvironment(baseline, current);
	const tolerance = positiveNumber(toleranceRatio, "toleranceRatio");
	const metrics = {};
	const statuses = [];
	for (const [name, readMetric] of COMPARED_METRICS) {
		metrics[name] = evaluateBenchmarkMetric({
			name,
			baseline: readMetric(baseline.scan),
			current: readMetric(current.scan),
			direction: "lower",
			toleranceRatio: tolerance,
			allowZeroCurrent: true,
		});
		statuses.push(metrics[name].status);
	}
	return {
		verdict: verdictFromStatuses(statuses),
		toleranceRatio: tolerance,
		environment: {
			machine: Object.fromEntries(MACHINE_KEYS.map((key) => [key, baseline.machine[key]])),
			runtime: baseline.tools.runtime,
			scanRoot: baseline.parameters.scanRoot,
			keyword: baseline.parameters.keyword,
			runs: baseline.parameters.runs,
		},
		invariants: {
			walk: {
				method: baseline.scan.walk.method,
				skippedDirectories: baseline.scan.walk.skippedDirectories,
				files: baseline.scan.walk.files,
				directories: baseline.scan.walk.directories,
			},
			search: {
				tool: baseline.scan.search.tool,
				version: baseline.scan.search.version,
				arguments: baseline.scan.search.arguments,
				matchedFiles: baseline.scan.search.matchedFiles,
			},
		},
		metrics,
	};
}

function usage() {
	return "node scripts/perf/desktop-scan-compare.mjs --baseline base.json --current current.json [--tolerance 0.2] [--out compare.json] [--report-only]";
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
		const result = compareDesktopScanReports(baseline, current, { toleranceRatio: options.toleranceRatio });
		if (options.out) await writeJsonReport(options.out, result);
		console.log(`METRIC desktop-scan-compare ${JSON.stringify(result)}`);
		if (result.verdict === "regression" && !options.reportOnly) process.exit(1);
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}
