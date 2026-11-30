// Copyright The Open Forge contributors.
/**
 * 比较两份 Markdown render benchmark 报告，输出机器可读趋势 verdict。
 * 浏览器、运行模式和场景负载都是测量环境的一部分；不一致时拒绝比较。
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
	["reactRenderMs", "lower"],
	["p95CommitMs", "lower"],
	["parseRuns", "lower"],
	["parsedCharacters", "lower"],
]);
const ENVIRONMENT_KEYS = Object.freeze(["browser", "browserChannel", "mode"]);
const SCENARIO_INVARIANTS = Object.freeze(["sourceCharacters", "updates"]);

export function parseArgs(argv) {
	return parseCompareArgs(argv, { defaultToleranceRatio: 0.25 });
}

function positiveInteger(value, label) {
	if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${label} must be a positive integer`);
	return value;
}

function nonEmptyString(value, label) {
	if (typeof value !== "string" || value.length === 0) throw new Error(`${label} must be a non-empty string`);
	return value;
}

function assertScenario(scenario, label) {
	if (!scenario || typeof scenario !== "object" || Array.isArray(scenario))
		throw new Error(`${label} must be an object`);
	nonEmptyString(scenario.name, `${label}.name`);
	for (const key of SCENARIO_INVARIANTS) positiveInteger(scenario[key], `${label}.${key}`);
	if (scenario.correctness?.matchesPlainRender !== true || scenario.correctness?.textContentMatches !== true) {
		throw new Error(`${label}.correctness must prove both HTML and visible-text oracle equality`);
	}
}

function assertReport(report, label) {
	if (!report || typeof report !== "object" || Array.isArray(report))
		throw new Error(`${label} report must be an object`);
	for (const key of ENVIRONMENT_KEYS) nonEmptyString(report[key], `${label}.${key}`);
	if (!Array.isArray(report.results) || report.results.length === 0) {
		throw new Error(`${label}.results must be a non-empty array`);
	}
	if (report.oracle?.oracle !== "pass" || report.oracle?.scenarioCount !== report.results.length) {
		throw new Error(`${label}.oracle must pass for every result`);
	}
	report.results.forEach((scenario, index) => {
		assertScenario(scenario, `${label}.results[${index}]`);
	});
}

function scenarioMap(report, label) {
	const scenarios = new Map();
	for (const scenario of report.results) {
		if (scenarios.has(scenario.name)) throw new Error(`${label} has duplicate scenario ${scenario.name}`);
		scenarios.set(scenario.name, scenario);
	}
	return scenarios;
}

function assertSameEnvironment(baseline, current) {
	for (const key of ENVIRONMENT_KEYS) {
		if (baseline[key] !== current[key]) {
			throw new Error(`${key} differs: baseline=${String(baseline[key])} current=${String(current[key])}`);
		}
	}
}

function assertSameScenarioShape(baseline, current) {
	for (const key of SCENARIO_INVARIANTS) {
		if (baseline[key] !== current[key]) {
			throw new Error(
				`scenario ${baseline.name} ${key} differs: baseline=${String(baseline[key])} current=${String(current[key])}`,
			);
		}
	}
}

export function compareMarkdownRenderReports(baseline, current, { toleranceRatio = 0.25 } = {}) {
	assertReport(baseline, "baseline");
	assertReport(current, "current");
	assertSameEnvironment(baseline, current);
	const tolerance = positiveNumber(toleranceRatio, "toleranceRatio");
	const currentScenarios = scenarioMap(current, "current");
	const baselineScenarios = scenarioMap(baseline, "baseline");
	const scenarios = Object.create(null);
	const statuses = [];
	for (const baselineScenario of baseline.results) {
		const currentScenario = currentScenarios.get(baselineScenario.name);
		if (!currentScenario) throw new Error(`current report is missing scenario ${baselineScenario.name}`);
		assertSameScenarioShape(baselineScenario, currentScenario);
		const metrics = {};
		const scenarioStatuses = [];
		for (const [name, direction] of COMPARED_METRICS) {
			if (!(name in baselineScenario) || !(name in currentScenario)) {
				throw new Error(`missing required metric ${name} in scenario ${baselineScenario.name}`);
			}
			metrics[name] = evaluateBenchmarkMetric({
				name,
				baseline: baselineScenario[name],
				current: currentScenario[name],
				direction,
				toleranceRatio: tolerance,
				allowZeroCurrent: true,
			});
			statuses.push(metrics[name].status);
			scenarioStatuses.push(metrics[name].status);
		}
		scenarios[baselineScenario.name] = {
			verdict: verdictFromStatuses(scenarioStatuses),
			sourceCharacters: baselineScenario.sourceCharacters,
			updates: baselineScenario.updates,
			metrics,
		};
	}
	if (currentScenarios.size !== baselineScenarios.size) {
		const extra = current.results.find((scenario) => !baselineScenarios.has(scenario.name))?.name ?? "<unknown>";
		throw new Error(`current report has unexpected scenario ${extra}`);
	}
	return {
		verdict: verdictFromStatuses(statuses),
		toleranceRatio: tolerance,
		environment: Object.fromEntries(ENVIRONMENT_KEYS.map((key) => [key, baseline[key]])),
		scenarios,
	};
}

function usage() {
	return "node scripts/perf/markdown-render-compare.mjs --baseline base.json --current current.json [--tolerance 0.1] [--out compare.json] [--report-only]";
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
		const result = compareMarkdownRenderReports(baseline, current, { toleranceRatio: options.toleranceRatio });
		if (options.out) await writeJsonReport(options.out, result);
		console.log(`METRIC markdown-render-compare ${JSON.stringify(result)}`);
		if (result.verdict === "regression" && !options.reportOnly) process.exit(1);
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}
