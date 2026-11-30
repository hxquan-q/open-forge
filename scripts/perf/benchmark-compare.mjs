// Copyright The Open Forge contributors.
/** benchmark 趋势比较共享 helper；只承载当前 compare CLI 共同需要的参数、数值与 JSON 报告逻辑。 */
import { statSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { realpathOrSelf } from "./direct-run.mjs";

export function assertPlainObject(value, label) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must be an object`);
	return value;
}

export function nonEmptyString(value, label) {
	if (typeof value !== "string" || value.length === 0) throw new Error(`${label} must be a non-empty string`);
	return value;
}

export function positiveInteger(value, label) {
	if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${label} must be a positive integer`);
	return value;
}

export function nonNegativeInteger(value, label) {
	if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${label} must be a non-negative integer`);
	return value;
}

export function assertSameValue(baseline, current, label) {
	if (baseline !== current) {
		throw new Error(`${label} differs: baseline=${String(baseline)} current=${String(current)}`);
	}
}

export function assertSameArray(baseline, current, label) {
	assertSameValue(JSON.stringify(baseline), JSON.stringify(current), label);
}

export function finiteNumber(value, label) {
	if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${label} must be a finite number`);
	return value;
}

export function positiveNumber(value, label) {
	const number = finiteNumber(value, label);
	if (number <= 0) throw new Error(`${label} must be positive`);
	return number;
}

export function nonNegativeNumber(value, label) {
	const number = finiteNumber(value, label);
	if (number < 0) throw new Error(`${label} must be non-negative`);
	return number;
}

export function parseCompareArgs(argv, { defaultToleranceRatio = 0.1 } = {}) {
	const options = {
		baseline: null,
		current: null,
		toleranceRatio: positiveNumber(defaultToleranceRatio, "defaultToleranceRatio"),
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
			if (inline !== undefined) {
				if (inline.length === 0) throw new Error(`${flag} requires a value`);
				return inline;
			}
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
	if (options.out) {
		const normalize = (path) => {
			const real = realpathOrSelf(resolve(path));
			return process.platform === "win32" ? real.toLowerCase() : real;
		};
		const sameFile = (left, right) => {
			if (normalize(left) === normalize(right)) return true;
			try {
				const leftStat = statSync(left);
				const rightStat = statSync(right);
				return (
					leftStat.ino !== 0 &&
					rightStat.ino !== 0 &&
					leftStat.dev === rightStat.dev &&
					leftStat.ino === rightStat.ino
				);
			} catch {
				return false;
			}
		};
		for (const [flag, input] of [
			["--baseline", options.baseline],
			["--current", options.current],
		]) {
			if (input && sameFile(options.out, input)) throw new Error(`--out must not overwrite ${flag}`);
		}
	}
	return options;
}

export function evaluateMetric({ name, baseline, current, direction, toleranceRatio, allowZeroCurrent = false }) {
	const base = positiveNumber(baseline, `${name} baseline`);
	const now = allowZeroCurrent
		? nonNegativeNumber(current, `${name} current`)
		: positiveNumber(current, `${name} current`);
	const tolerance = nonNegativeNumber(toleranceRatio, "toleranceRatio");
	const ratio = (now - base) / base;
	const effectiveTolerance = tolerance === 0 ? 0 : tolerance + Number.EPSILON * 4;
	let status = "stable";
	if (direction === "lower") {
		if (ratio > effectiveTolerance) status = "regression";
		else if (ratio < -effectiveTolerance) status = "improved";
	} else if (direction === "higher") {
		if (ratio < -effectiveTolerance) status = "regression";
		else if (ratio > effectiveTolerance) status = "improved";
	} else {
		throw new Error(`${name} direction must be lower or higher`);
	}
	return {
		name,
		baseline: base,
		current: now,
		direction,
		toleranceRatio: tolerance,
		delta: now - base,
		ratio,
		status,
	};
}

export function verdictFromStatuses(statuses) {
	if (statuses.includes("regression")) return "regression";
	if (statuses.includes("improved")) return "improved";
	return "stable";
}

export async function readJsonReport(path, label) {
	try {
		return JSON.parse(await readFile(path, "utf8"));
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error);
		throw new Error(`failed to read ${label} report ${path}: ${detail}`);
	}
}

export async function writeJsonReport(path, result) {
	await writeFile(path, `${JSON.stringify(result, null, 2)}\n`, "utf8");
}
