// Modified by The Open Forge contributors.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import {
	DESKTOP_BUILD_OUTPUTS,
	DESKTOP_LEGAL_FILES,
	DESKTOP_LEGAL_RESOURCE,
	DESKTOP_REQUIRED_SOURCE_FILES,
} from "./desktop-packaging-layout.mjs";
import { resolveMainBundleExternals, resolvePackagedNativeDependencies } from "./packaged-native-dependencies.mjs";

const desktopRoot = join(import.meta.dirname, "..");
const repoRoot = join(desktopRoot, "..", "..");
const desktopBundleSourceDirectories = ["src/main", "src/preload"];
const sourceFilePattern = /\.(?:[cm]?[jt]sx?)$/;
const unsupportedBundleAliasPattern =
	/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\brequire\s*\(\s*)["']@\/[^"']+["']/;

export function usesUnsupportedDesktopBundleAlias(source) {
	return unsupportedBundleAliasPattern.test(source);
}

function* walkSourceFiles(directory) {
	for (const entry of readdirSync(directory, { withFileTypes: true })) {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) yield* walkSourceFiles(path);
		else if (entry.isFile() && sourceFilePattern.test(entry.name)) yield path;
	}
}

export function findDesktopPackagingContractViolations(rootDirectory = repoRoot) {
	const violations = [];
	const packageRoot = join(rootDirectory, "apps", "desktop");

	for (const relativePath of DESKTOP_REQUIRED_SOURCE_FILES) {
		if (!existsSync(join(packageRoot, relativePath))) {
			violations.push(`missing Desktop source entry: ${relativePath}`);
		}
	}
	for (const filename of DESKTOP_LEGAL_FILES) {
		if (!existsSync(join(rootDirectory, filename))) violations.push(`missing repository legal source: ${filename}`);
	}
	if (DESKTOP_LEGAL_RESOURCE.from !== DESKTOP_LEGAL_RESOURCE.to || DESKTOP_LEGAL_RESOURCE.filter !== DESKTOP_LEGAL_FILES) {
		violations.push("Desktop legal resources must preserve the shared staging directory and file list");
	}

	for (const relativeDirectory of desktopBundleSourceDirectories) {
		const sourceDirectory = join(packageRoot, relativeDirectory);
		for (const sourcePath of walkSourceFiles(sourceDirectory)) {
			if (!usesUnsupportedDesktopBundleAlias(readFileSync(sourcePath, "utf8"))) continue;
			const relativePath = relative(packageRoot, sourcePath).replaceAll("\\", "/");
			violations.push(`Desktop bundle source must not use the TypeScript-only @/ alias: ${relativePath}`);
		}
	}

	const targets = new Set();
	for (const { source, target } of DESKTOP_BUILD_OUTPUTS) {
		if (targets.has(target)) violations.push(`duplicate Desktop staging target: ${target}`);
		targets.add(target);
		if (!source.startsWith("dist/")) violations.push(`Desktop build output must come from dist/: ${source}`);
	}

	const preparePack = readFileSync(join(packageRoot, "scripts", "prepare-pack.js"), "utf8");
	if (!preparePack.includes('from "./desktop-packaging-layout.mjs"')) {
		violations.push("prepare-pack.js does not consume the shared Desktop packaging layout");
	}
	if (!preparePack.includes('from "./staged-deps-cleanlist.mjs"')) {
		violations.push("prepare-pack.js does not consume the staged dependency cleanlist");
	}
	if (!preparePack.includes('from "./sandbox-staging-guard.mjs"')) {
		violations.push("prepare-pack.js does not consume the sandbox staging guard");
	}
	if (!preparePack.includes("collectMissingSandboxBinaries(")) {
		violations.push("prepare-pack.js does not warn about declared platforms without sandbox binaries");
	}
	if (!preparePack.includes('from "./windows-sandbox-artifacts.mjs"')) {
		violations.push("prepare-pack.js does not consume the pinned Windows sandbox artifact manifest");
	}
	if (!preparePack.includes("assessWindowsSandboxArtifacts(")) {
		violations.push("prepare-pack.js does not verify the pinned Windows sandbox artifacts before packaging");
	}

	const windowsSandboxActionPath = join(rootDirectory, ".github", "actions", "prepare-windows-sandbox", "action.yml");
	if (!existsSync(windowsSandboxActionPath)) {
		violations.push("missing pinned Windows sandbox preparation action");
	} else {
		const action = readFileSync(windowsSandboxActionPath, "utf8");
		for (const required of [
			"SANDBOX_REPOSITORY: openvetta/codex",
			"SANDBOX_TAG: vetta-sandbox-v1.0.0",
			"SANDBOX_COMMIT: 0110b9f41e1c841210dc7019e6da4050f029436c",
			"SANDBOX_ARCHIVE_SHA256: 67eb456349b56ccda979d650b10745d555ff0bd677e999ce1313c4a357328af5",
			"--capabilities --json",
		]) {
			if (!action.includes(required)) violations.push(`Windows sandbox preparation action is missing ${required}`);
		}
	}
	for (const workflowPath of [".github/workflows/desktop-packaged.yml", ".github/workflows/desktop-release.yml"]) {
		const workflow = readFileSync(join(rootDirectory, ...workflowPath.split("/")), "utf8");
		if (!workflow.includes("uses: ./.github/actions/prepare-windows-sandbox")) {
			violations.push(`${workflowPath} does not stage pinned Windows sandbox artifacts`);
		}
	}

	if (
		!preparePack.includes("assertStagedDependencyPlan(") ||
		!preparePack.includes("findStagedNodeModulesBlacklistHits(")
	) {
		violations.push("prepare-pack.js does not assert the staged dependency cleanlist");
	}
	if (!preparePack.includes("createStagedDepPlanFilter(")) {
		violations.push("prepare-pack.js does not apply the staged dependency cleanlist while copying dependencies");
	}
	if (!preparePack.includes("stageDesktopLegalResources(") || !preparePack.includes("DESKTOP_LEGAL_RESOURCE")) {
		violations.push("prepare-pack.js does not stage the required Desktop LICENSE and NOTICE resources");
	}

	if (!preparePack.includes('from "./prepare-computer-use.mjs"') || !preparePack.includes("verifyComputerUseBundle(")) {
		violations.push("Windows packaging must verify and stage the bundled computer-use backend");
	}

	const remoteHost = readFileSync(
		join(packageRoot, "src", "main", "remote-control", "desktop-remote-desktop-host.ts"),
		"utf8",
	);
	if (/options\.appRoot[^\n]*["']dist\/(?:preload|renderer)/.test(remoteHost)) {
		violations.push("packaged remote desktop host resolves a resource through appRoot/dist");
	}

	const desktopPackage = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8"));
	const declaredDependencies = new Set([
		...Object.keys(desktopPackage.dependencies ?? {}),
		...Object.keys(desktopPackage.optionalDependencies ?? {}),
		...Object.keys(desktopPackage.devDependencies ?? {}),
	]);
	for (const dependency of resolveMainBundleExternals()) {
		if (!declaredDependencies.has(dependency)) {
			violations.push(`main external dependency is not declared by apps/desktop: ${dependency}`);
		}
	}

	const stagedDependencies = new Set();
	for (const platform of ["darwin", "win32", "linux"]) {
		const result = resolvePackagedNativeDependencies(new Set([platform]));
		for (const dependency of [...result.required, ...result.optional]) stagedDependencies.add(dependency);
	}
	for (const dependency of resolveMainBundleExternals()) {
		if (!stagedDependencies.has(dependency)) {
			violations.push(`main external dependency is never staged: ${dependency}`);
		}
	}

	return violations;
}

export function main() {
	const violations = findDesktopPackagingContractViolations();
	if (violations.length > 0) {
		console.error(`[desktop-packaging-contract] ${violations.length} violation(s)`);
		for (const violation of violations) console.error(`- ${violation}`);
		process.exitCode = 1;
	} else {
		console.log("[desktop-packaging-contract] ok");
	}
	return violations;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
