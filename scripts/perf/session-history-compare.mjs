// Copyright The Open Forge contributors.
/**
 * 比较两份 session-history benchmark `--out` 报告，输出机器可读趋势 verdict。
 * 只比较同一夹具形状；跨机器或跨夹具的数字不能直接视为回归。
 */
import { readFile, writeFile } from "node:fs/promises";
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

function finiteNumber(value, label) {
	if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${label} must be a finite number`);
	return value;
}

function positiveNumber(value, label) {
	const number = finiteNumber(value, label);
	if (number <= 0) throw new Error(`${label} must be positive`);
	return number;
}

export function parseArgs(argv) {
	const options = {
		baseline: null,
		current: null,
		toleranceRatio: 0.1,
		out: null,
		reportOnly: false,
		help: false,
	};
	for (let index = 0; index < argv.length; index += 1) {
		const arg = argv[index];
		if (arg === "--help") {
			options.help = true;
			continue;
		}
		if (arg === "--report-only") {
			options.reportOnly = true;
			continue;
		}
		const equalsIndex = arg.indexOf("=");
		const [flag, inline] =
			equalsIndex === -1 ? [arg, undefined] : [arg.slice(0, equalsIndex), arg.slice(equalsIndex + 1)];
		const readValue = () => {
			if (inline !== undefined) return inline;
			index += 1;
			if (index >= argv.length || argv[index].startsWith("--")) throw new Error(`${flag} requires a value`);
			return argv[index];
		};
		if (flag === "--baseline" || flag === "--current" || flag === "--out") {
			options[flag.slice(2)] = readValue();
			continue;
		}
		if (flag === "--tolerance") {
			const value = Number(readValue());
			if (!Number.isFinite(value) || value <= 0) throw new Error("--tolerance must be a positive finite number");
			options.toleranceRatio = value;
			continue;
		}
		throw new Error(`unknown argument: ${arg}`);
	}
	if (!options.help) {
		if (!options.baseline) throw new Error("--baseline is required");
		if (!options.current) throw new Error("--current is required");
	}
	return options;
}

export function evaluateMetric({ name, baseline, current, direction, toleranceRatio }) {
	const base = positiveNumber(baseline, `${name} baseline`);
	const now = positiveNumber(current, `${name} current`);
	const tolerance = positiveNumber(toleranceRatio, "toleranceRatio");
	const ratio = (now - base) / base;
	let status = "stable";
	if (direction === "lower") {
		if (ratio > tolerance) status = "regression";
		else if (ratio < -tolerance) status = "improved";
	} else if (direction === "higher") {
		if (ratio < -tolerance) status = "regression";
		else if (ratio > tolerance) status = "improved";
	} else {
		throw new Error(`${name} direction must be lower or higher`);
	}
	return { name, baseline: base, current: now, direction, delta: now - base, ratio, status };
}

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
	const verdict = statuses.includes("regression")
		? "regression"
		: statuses.includes("improved")
			? "improved"
			: "stable";
	return {
		verdict,
		toleranceRatio: tolerance,
		fixture: Object.fromEntries(FIXTURE_KEYS.map((key) => [key, baseline.fixture[key]])),
		metrics,
	};
}

async function readReport(path, label) {
	try {
		return JSON.parse(await readFile(path, "utf8"));
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error);
		throw new Error(`failed to read ${label} report ${path}: ${detail}`);
	}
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
		const baseline = await readReport(options.baseline, "baseline");
		const current = await readReport(options.current, "current");
		const result = compareSessionHistoryReports(baseline, current, { toleranceRatio: options.toleranceRatio });
		if (options.out) await writeFile(options.out, `${JSON.stringify(result, null, 2)}\n`, "utf8");
		console.log(`METRIC session-history-compare ${JSON.stringify(result)}`);
		if (result.verdict === "regression" && !options.reportOnly) process.exit(1);
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}
