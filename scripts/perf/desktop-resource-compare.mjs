// Copyright The Open Forge contributors.
/**
 * 比较两份 desktop-baseline JSON 的启动与内存趋势。
 * 机器、应用形态、采样参数、启动测量方法和进程计数不一致时拒绝比较；commit 预期不同，不参与一致性校验。
 */

import { PROCESS_TYPES, summarize } from "./baseline-stats.mjs";
import {
	assertPlainObject,
	assertSameArray,
	assertSameValue,
	evaluateMetric as evaluateBenchmarkMetric,
	nonEmptyString,
	nonNegativeNumber as nonNegativeBenchmarkNumber,
	nonNegativeInteger,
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
const PARAMETER_KEYS = Object.freeze([
	"runs",
	"sessions",
	"idleMs",
	"startupTimeoutMs",
	"pollIntervalMs",
	"cooldownMs",
]);
const MEMORY_TYPES = Object.freeze([...PROCESS_TYPES, "total"]);

export function parseArgs(argv) {
	const rest = [];
	let memoryToleranceRatio = 0.5;
	for (let index = 0; index < argv.length; index += 1) {
		const arg = argv[index];
		const equalsIndex = arg.indexOf("=");
		const inline = equalsIndex === -1 ? undefined : arg.slice(equalsIndex + 1);
		const flag = equalsIndex === -1 ? arg : arg.slice(0, equalsIndex);
		if (flag !== "--memory-tolerance") {
			rest.push(arg);
			continue;
		}
		let raw = inline;
		if (raw === undefined) {
			index += 1;
			if (index >= argv.length || argv[index].startsWith("--"))
				throw new Error("--memory-tolerance requires a value");
			raw = argv[index];
		}
		if (raw.length === 0) throw new Error("--memory-tolerance requires a value");
		memoryToleranceRatio = Number(raw);
		if (!Number.isFinite(memoryToleranceRatio) || memoryToleranceRatio <= 0) {
			throw new Error("--memory-tolerance must be a positive finite number");
		}
	}
	return { ...parseCompareArgs(rest, { defaultToleranceRatio: 0.2 }), memoryToleranceRatio };
}

function assertStringArray(value, label) {
	if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
		throw new Error(`${label} must be a string array`);
	}
	return value;
}

function assertMetricValue(value, label) {
	if (value === null || value === undefined) return;
	nonNegativeBenchmarkNumber(value, label);
}

function assertRun(run, label) {
	assertPlainObject(run, label);
	nonEmptyString(run.startup?.method, `${label}.startup.method`);
	const metrics = assertPlainObject(run.metrics, `${label}.metrics`);
	for (const [key, value] of Object.entries(metrics)) assertMetricValue(value, `${label}.metrics.${key}`);
}

function assertSummaryRecord(value, label) {
	const record = assertPlainObject(value, label);
	positiveInteger(record.n, `${label}.n`);
	for (const key of ["min", "p50", "p95", "max", "mean"]) nonNegativeBenchmarkNumber(record[key], `${label}.${key}`);
	return record;
}

function sameSummaryRecord(actual, expected, label) {
	for (const key of ["n", "min", "p50", "p95", "max", "mean"]) {
		if (actual[key] !== expected[key]) throw new Error(`${label} must summarize run metrics`);
	}
}

function countStartupMethods(runs) {
	const counts = {};
	for (const run of runs) counts[run.startup.method] = (counts[run.startup.method] ?? 0) + 1;
	return counts;
}

function assertSameStringMap(actual, expected, label) {
	const actualKeys = Object.keys(actual).sort();
	const expectedKeys = Object.keys(expected).sort();
	if (JSON.stringify(actualKeys) !== JSON.stringify(expectedKeys))
		throw new Error(`${label} keys must match run metrics`);
	for (const key of actualKeys) {
		if (actual[key] !== expected[key]) throw new Error(`${label}.${key} must match run metrics`);
	}
}

function assertConsistentSummary(report, label) {
	const summary = assertPlainObject(report.summary, `${label}.summary`);
	if (summary.runCount !== report.parameters.runs)
		throw new Error(`${label}.summary.runCount must match parameters.runs`);
	assertPlainObject(summary.startupMethods, `${label}.summary.startupMethods`);
	assertSameStringMap(summary.startupMethods, countStartupMethods(report.runs), `${label}.summary.startupMethods`);
	if (summary.maxRelativeRange !== report.parameters.maxRelativeRange) {
		throw new Error(`${label}.summary.maxRelativeRange must match parameters.maxRelativeRange`);
	}
	const expected = summarize(report.runs.map((run) => run.metrics));
	const actual = assertPlainObject(summary.summary, `${label}.summary.summary`);
	const expectedKeys = Object.keys(expected).sort();
	const actualKeys = Object.keys(actual).sort();
	if (JSON.stringify(actualKeys) !== JSON.stringify(expectedKeys)) {
		throw new Error(`${label}.summary.summary keys must summarize run metrics`);
	}
	for (const key of expectedKeys) {
		sameSummaryRecord(
			assertSummaryRecord(actual[key], `${label}.summary.summary.${key}`),
			expected[key],
			`${label}.summary.summary.${key}`,
		);
	}
}

function startupMethod(report, label) {
	const entries = Object.entries(report.summary.startupMethods);
	if (entries.length !== 1 || entries[0][1] !== report.parameters.runs) {
		throw new Error(`${label} must contain exactly one startup method for every run`);
	}
	return entries[0][0];
}

function assertReport(report, label) {
	assertPlainObject(report, `${label} report`);
	if (report.schemaVersion !== 1) throw new Error(`${label}.schemaVersion must be 1`);
	if (report.tool !== "scripts/perf/desktop-baseline.mjs") {
		throw new Error(`${label}.tool must be scripts/perf/desktop-baseline.mjs`);
	}
	if (report.units?.time !== "ms") throw new Error(`${label}.units.time must be ms`);
	if (report.units?.memory !== "bytes") throw new Error(`${label}.units.memory must be bytes`);
	assertPlainObject(report.machine, `${label}.machine`);
	for (const key of ["platform", "osRelease", "arch", "cpuModel"]) {
		nonEmptyString(report.machine[key], `${label}.machine.${key}`);
	}
	positiveInteger(report.machine.logicalCpuCount, `${label}.machine.logicalCpuCount`);
	positiveInteger(report.machine.totalMemoryBytes, `${label}.machine.totalMemoryBytes`);
	const app = assertPlainObject(report.app, `${label}.app`);
	nonEmptyString(app.form, `${label}.app.form`);
	nonEmptyString(app.path, `${label}.app.path`);
	if (app.electronVersion !== null && typeof app.electronVersion !== "string") {
		throw new Error(`${label}.app.electronVersion must be a string or null`);
	}
	assertPlainObject(report.tools, `${label}.tools`);
	nonEmptyString(report.tools.runtime, `${label}.tools.runtime`);
	nonEmptyString(report.tools.processSampler, `${label}.tools.processSampler`);
	const parameters = assertPlainObject(report.parameters, `${label}.parameters`);
	positiveInteger(parameters.runs, `${label}.parameters.runs`);
	nonNegativeInteger(parameters.sessions, `${label}.parameters.sessions`);
	for (const key of ["idleMs", "startupTimeoutMs", "pollIntervalMs", "cooldownMs", "maxRelativeRange"]) {
		nonNegativeBenchmarkNumber(parameters[key], `${label}.parameters.${key}`);
	}
	const isolation = assertPlainObject(report.isolation, `${label}.isolation`);
	assertStringArray(isolation.childEnvOverrides, `${label}.isolation.childEnvOverrides`);
	assertStringArray(isolation.childEnvRemovedPrefixes, `${label}.isolation.childEnvRemovedPrefixes`);
	assertStringArray(isolation.electronSwitches, `${label}.isolation.electronSwitches`);
	if (!Array.isArray(report.runs) || report.runs.length !== parameters.runs) {
		throw new Error(`${label}.runs length must match parameters.runs`);
	}
	report.runs.forEach((run, index) => {
		assertRun(run, `${label}.runs[${index}]`);
	});
	const hasSessionMetrics = report.runs.some((run) =>
		Object.keys(run.metrics).some((key) => key.startsWith("sessions.")),
	);
	if (parameters.sessions === 0 && hasSessionMetrics) {
		throw new Error(`${label} must not contain sessions metrics when parameters.sessions is 0`);
	}
	if (parameters.sessions > 0 && !hasSessionMetrics) {
		throw new Error(`${label} must contain sessions metrics when parameters.sessions is positive`);
	}
	assertConsistentSummary(report, label);
	startupMethod(report, label);
}

function summaryMetric(report, key, label, { required = true } = {}) {
	const metric = report.summary.summary[key];
	if (metric === undefined) {
		if (required) throw new Error(`${label}.summary.summary.${key} is required`);
		return null;
	}
	return assertSummaryRecord(metric, `${label}.summary.summary.${key}`);
}

function stableProcessCounts(report, label) {
	const prefixes = ["idle", ...(report.parameters.sessions > 0 ? ["sessions"] : [])];
	const counts = {};
	for (const prefix of prefixes) {
		counts[prefix] = {};
		for (const type of MEMORY_TYPES) {
			const key = `${prefix}.${type}.count`;
			const metric = summaryMetric(report, key, label);
			if (metric.min !== metric.max || metric.p50 !== metric.min || metric.mean !== metric.min) {
				throw new Error(`${label}.${key} must be stable across runs`);
			}
			counts[prefix][type] = metric.p50;
		}
	}
	return counts;
}

function effectiveFallbackLogGraceMs(report, label) {
	const timeoutMs = report.parameters.startupTimeoutMs;
	const raw = report.parameters.fallbackLogGraceMs;
	if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
		throw new Error(`${label}.parameters.startupTimeoutMs must be a positive finite number`);
	}
	// 旧报告没有该字段时表示不设额外宽限；由于等待始终受 startup timeout 截断，
	// 其有效行为等同于 grace >= startupTimeout。新报告允许写入更长值，也按同一有效值归一。
	if (raw === undefined) return timeoutMs;
	if (!Number.isFinite(raw) || raw < 0) {
		throw new Error(`${label}.parameters.fallbackLogGraceMs must be a non-negative finite number`);
	}
	return Math.min(raw, timeoutMs);
}

function assertSameEnvironment(baseline, current) {
	for (const key of MACHINE_KEYS) assertSameValue(baseline.machine[key], current.machine[key], `machine.${key}`);
	for (const key of ["form", "path", "electronVersion"])
		assertSameValue(baseline.app[key], current.app[key], `app.${key}`);
	for (const key of ["runtime", "processSampler"])
		assertSameValue(baseline.tools[key], current.tools[key], `tools.${key}`);
	for (const key of PARAMETER_KEYS)
		assertSameValue(baseline.parameters[key], current.parameters[key], `parameters.${key}`);
	assertSameValue(
		effectiveFallbackLogGraceMs(baseline, "baseline"),
		effectiveFallbackLogGraceMs(current, "current"),
		"parameters.fallbackLogGraceMs",
	);
	for (const key of ["childEnvOverrides", "childEnvRemovedPrefixes", "electronSwitches"]) {
		assertSameArray(baseline.isolation[key], current.isolation[key], `isolation.${key}`);
	}
	assertSameValue(startupMethod(baseline, "baseline"), startupMethod(current, "current"), "startupMethods");
}

function metricName(prefix, type, unit) {
	return `${prefix}${type[0].toUpperCase()}${type.slice(1)}${unit}`;
}

function compareOptionalMetric(
	metrics,
	statuses,
	baseline,
	current,
	key,
	name,
	tolerance,
	{ bestEffort = false } = {},
) {
	const baselineMetric = summaryMetric(baseline, key, "baseline", { required: false });
	const currentMetric = summaryMetric(current, key, "current", { required: false });
	if (!baselineMetric && !currentMetric) return;
	if (!baselineMetric || !currentMetric) {
		if (bestEffort) return;
		throw new Error(`${key} presence differs between reports`);
	}
	if (baselineMetric.n !== baseline.parameters.runs || currentMetric.n !== current.parameters.runs) {
		if (bestEffort) return;
		throw new Error(`${key} must be present in every run`);
	}
	metrics[name] = evaluateBenchmarkMetric({
		name,
		baseline: baselineMetric.p50,
		current: currentMetric.p50,
		direction: "lower",
		toleranceRatio: tolerance,
		allowZeroCurrent: true,
	});
	statuses.push(metrics[name].status);
}

function compareRequiredMetric(metrics, statuses, baseline, current, key, name, tolerance) {
	const baselineMetric = summaryMetric(baseline, key, "baseline");
	const currentMetric = summaryMetric(current, key, "current");
	if (baselineMetric.n !== baseline.parameters.runs || currentMetric.n !== current.parameters.runs) {
		throw new Error(`${key} must be present in every run`);
	}
	if (baselineMetric.p50 === 0 && currentMetric.p50 === 0) return;
	metrics[name] = evaluateBenchmarkMetric({
		name,
		baseline: baselineMetric.p50,
		current: currentMetric.p50,
		direction: "lower",
		toleranceRatio: tolerance,
		allowZeroCurrent: true,
	});
	statuses.push(metrics[name].status);
}

export function compareDesktopResourceReports(
	baseline,
	current,
	{ toleranceRatio = 0.2, memoryToleranceRatio = 0.5 } = {},
) {
	assertReport(baseline, "baseline");
	assertReport(current, "current");
	assertSameEnvironment(baseline, current);
	const baselineCounts = stableProcessCounts(baseline, "baseline");
	const currentCounts = stableProcessCounts(current, "current");
	for (const [prefix, counts] of Object.entries(baselineCounts)) {
		for (const [type, count] of Object.entries(counts)) {
			assertSameValue(count, currentCounts[prefix]?.[type], `${prefix}.${type}.count`);
		}
	}
	const tolerance = positiveNumber(toleranceRatio, "toleranceRatio");
	const memoryTolerance = positiveNumber(memoryToleranceRatio, "memoryToleranceRatio");
	const method = startupMethod(baseline, "baseline");
	const metrics = {};
	const statuses = [];
	compareRequiredMetric(
		metrics,
		statuses,
		baseline,
		current,
		`startup.${method}.externalMs`,
		"startupExternalP50Ms",
		tolerance,
	);
	compareOptionalMetric(
		metrics,
		statuses,
		baseline,
		current,
		`startup.${method}.internalDurationMs`,
		"startupInternalP50Ms",
		tolerance,
	);
	compareOptionalMetric(
		metrics,
		statuses,
		baseline,
		current,
		"startup.firstRendererObservedMs",
		"firstRendererObservedP50Ms",
		tolerance,
		{ bestEffort: true },
	);
	for (const type of MEMORY_TYPES) {
		compareRequiredMetric(
			metrics,
			statuses,
			baseline,
			current,
			`idle.${type}.workingSetBytes`,
			metricName("idle", type, "WorkingSetP50Bytes"),
			memoryTolerance,
		);
	}
	compareOptionalMetric(
		metrics,
		statuses,
		baseline,
		current,
		"idle.total.privateBytes",
		"idleTotalPrivateP50Bytes",
		memoryTolerance,
	);
	if (baseline.parameters.sessions > 0) {
		for (const type of MEMORY_TYPES) {
			compareRequiredMetric(
				metrics,
				statuses,
				baseline,
				current,
				`sessions.${type}.workingSetBytes`,
				metricName("sessions", type, "WorkingSetP50Bytes"),
				memoryTolerance,
			);
		}
		compareOptionalMetric(
			metrics,
			statuses,
			baseline,
			current,
			"sessions.total.privateBytes",
			"sessionsTotalPrivateP50Bytes",
			memoryTolerance,
		);
	}
	return {
		verdict: verdictFromStatuses(statuses),
		toleranceRatio: tolerance,
		memoryToleranceRatio: memoryTolerance,
		environment: {
			machine: Object.fromEntries(MACHINE_KEYS.map((key) => [key, baseline.machine[key]])),
			runtime: baseline.tools.runtime,
			processSampler: baseline.tools.processSampler,
			app: baseline.app,
			parameters: Object.fromEntries(PARAMETER_KEYS.map((key) => [key, baseline.parameters[key]])),
		},
		invariants: {
			startupMethod: method,
			processCounts: baselineCounts,
		},
		metrics,
	};
}

function usage() {
	return "node scripts/perf/desktop-resource-compare.mjs --baseline base.json --current current.json [--tolerance 0.2] [--memory-tolerance 0.5] [--out compare.json] [--report-only]";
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
		const result = compareDesktopResourceReports(baseline, current, {
			toleranceRatio: options.toleranceRatio,
			memoryToleranceRatio: options.memoryToleranceRatio,
		});
		if (options.out) await writeJsonReport(options.out, result);
		console.log(`METRIC desktop-resource-compare ${JSON.stringify(result)}`);
		if (result.verdict === "regression" && !options.reportOnly) process.exit(1);
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}
