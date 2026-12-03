// Modified by The Open Forge contributors.
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Server } from "node:http";
import { startUpdateFeedFixture } from "./e2e/update-feed-fixture.mjs";
import {
	RUNTIME_CANARY_FIRST_WRITE_COMPLETE,
	RUNTIME_CANARY_FIRST_WRITE_PROMPT,
} from "./src/main/app-debug/runtime-canary/contracts.js";
import {
	type RuntimeCanaryProvider,
	startRuntimeCanaryProvider,
} from "./src/main/app-debug/runtime-canary/provider.js";
import {
	resolveElectronE2eServiceOptions,
	resolveElectronE2eSpecRetryOptions,
} from "./scripts/electron-e2e-service-options.mjs";
import {
	clearLinuxUnpackedPackageType,
	resolvePackagedE2eBinaryPath,
	stagePackagedE2eAppImage,
} from "./scripts/packaged-e2e-binary.mjs";

const packageRoot = path.dirname(fileURLToPath(import.meta.url));
const mainEntry = path.join(packageRoot, "dist", "main", "index.js");
const userDataDir = path.join(packageRoot, ".wdio-electron-user-data");
const configDirName = ".openforge-e2e";
const require = createRequire(import.meta.url);
const packageVersion = (JSON.parse(readFileSync(path.join(packageRoot, "package.json"), "utf8")) as {
	version: string;
}).version;

/** Set to `1` to use electron-builder unpacked output (`release/*-unpacked`). */
const usePackaged = process.env.VETTA_E2E_PACKAGED === "1";
const packagedArtifactRoot = process.env.VETTA_E2E_PACKAGED_ROOT?.trim()
	? path.resolve(process.env.VETTA_E2E_PACKAGED_ROOT)
	: packageRoot;
let updateFeedServer: Server | undefined;
let stagedAppImageRoot: string | undefined;
let runtimeCanaryProvider: RuntimeCanaryProvider | undefined;
let runtimeCanaryRoot: string | undefined;

/**
 * Resolve the real electron executable under node_modules/electron.
 * Avoid official `appEntryPoint` mode: @wdio/electron-service points at
 * node_modules/.bin/electron, which is a .CMD shim under bun and cannot be
 * used as Chromedriver's chrome binary.
 */
function resolveElectronBinaryPath(): string {
	// The electron package exports the absolute path to its dist binary when required from Node.
	const electronBinary = require("electron") as string;
	if (!electronBinary || !existsSync(electronBinary)) {
		throw new Error(
			`Electron binary not found (got: ${String(electronBinary)}). Install the electron dependency in apps/desktop.`,
		);
	}
	return electronBinary;
}

function resolveElectronServiceOptions(): {
	appBinaryPath: string;
	appArgs: string[];
} {
	const isolationArgs = [`--user-data-dir=${userDataDir}`];

	if (usePackaged) {
		if (process.platform === "linux") {
			// WDIO drives linux-unpacked/Vetta, but electron-updater only enables its
			// AppImage provider when the runtime supplies APPIMAGE. Stage a copy so
			// the updater replacement flow cannot mutate the release artifact uploaded after E2E.
			const staged = stagePackagedE2eAppImage(packagedArtifactRoot, packageVersion);
			stagedAppImageRoot = staged.stagingRoot;
			process.env.APPIMAGE = staged.appImagePath;
			clearLinuxUnpackedPackageType(packagedArtifactRoot);
		}
		return {
			// Windows release/Vetta.exe is a detached stable launcher. ChromeDriver
			// must drive the versioned Electron executable that it launches.
			appBinaryPath: resolvePackagedE2eBinaryPath(packagedArtifactRoot),
			appArgs: isolationArgs,
		};
	}

	if (!existsSync(mainEntry)) {
		throw new Error(
			`Main-process build artifact missing: ${mainEntry}. Run bun run build in apps/desktop first (or at least build:main + preload + renderer).`,
		);
	}

	return {
		appBinaryPath: resolveElectronBinaryPath(),
		// Equivalent to official appEntryPoint mode: electron --app=<main>
		appArgs: [`--app=${mainEntry}`, ...isolationArgs],
	};
}

// Child Electron inherits these: isolated config dir + skip dev DevTools.
process.env.VETTA_E2E = "1";
process.env.VETTA_CONFIG_DIR = process.env.VETTA_CONFIG_DIR ?? configDirName;
// App data roots under VETTA_HOME; user-data-dir only isolates Chromium profile.
process.env.VETTA_HOME = process.env.VETTA_HOME ?? path.join(homedir(), configDirName);

/**
 * Session creation requires a configured model even when the test never prompts it.
 * Seed a deterministic local provider in the isolated E2E home; no network or paid
 * provider is needed because the harness only exercises Host transport/session setup.
 */
function expandE2eHomeDirectory(value: string): string {
	if (value === "~") return homedir();
	if (value.startsWith("~/") || value.startsWith("~\\")) return path.join(homedir(), value.slice(2));
	return value;
}

function readExistingJsonObject(jsonPath: string): Record<string, unknown> {
	try {
		const parsed: unknown = JSON.parse(readFileSync(jsonPath, "utf8"));
		if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
	} catch {
		// 不存在或损坏的 E2E 配置按空配置合并，不在这里阻断启动。
	}
	return {};
}

function resolveE2eAgentDir(): string {
	const configuredAgentDir = process.env.VETTA_CODING_AGENT_DIR;
	return configuredAgentDir
		? expandE2eHomeDirectory(configuredAgentDir)
		: path.join(process.env.VETTA_HOME ?? "", "agent");
}

function seedE2eModelConfig(): void {
	const agentDir = resolveE2eAgentDir();
	const modelsPath = path.join(agentDir, "models.json");
	const existing = readExistingJsonObject(modelsPath);
	const existingProviders =
		existing.providers && typeof existing.providers === "object" && !Array.isArray(existing.providers)
			? (existing.providers as Record<string, unknown>)
			: {};
	mkdirSync(agentDir, { recursive: true });
	writeFileSync(
		modelsPath,
		JSON.stringify(
			{
				...existing,
				defaultModel: typeof existing.defaultModel === "string" ? existing.defaultModel : "e2e-provider/e2e-model",
				providers: {
					...existingProviders,
					"e2e-provider": {
						baseUrl: "http://127.0.0.1:9/v1",
						api: "openai-responses",
						apiKey: "env:VETTA_E2E_MODEL_API_KEY",
						models: [
							{
								id: "e2e-model",
								name: "E2E Transport Model",
								reasoning: false,
								input: ["text"],
								cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
								contextWindow: 8_000,
								maxTokens: 1_000,
							},
						],
					},
				},
			},
			null,
			2,
		),
	);
}

function mergeRuntimeCanaryFixture(fixture: RuntimeCanaryProvider["fixture"]): void {
	const agentDir = resolveE2eAgentDir();
	const modelsPath = path.join(agentDir, "models.json");
	const authPath = path.join(agentDir, "auth.json");
	const sourceModels = readExistingJsonObject(path.join(fixture.agentDir, "models.json"));
	const sourceProviders =
		sourceModels.providers && typeof sourceModels.providers === "object" && !Array.isArray(sourceModels.providers)
			? (sourceModels.providers as Record<string, unknown>)
			: {};
	const targetModels = readExistingJsonObject(modelsPath);
	const targetProviders =
		targetModels.providers && typeof targetModels.providers === "object" && !Array.isArray(targetModels.providers)
			? (targetModels.providers as Record<string, unknown>)
			: {};
	mkdirSync(agentDir, { recursive: true });
	writeFileSync(
		modelsPath,
		JSON.stringify(
			{
				...targetModels,
				providers: { ...targetProviders, ...sourceProviders },
			},
			null,
			2,
		),
	);
	writeFileSync(
		authPath,
		JSON.stringify(
			{
				...readExistingJsonObject(authPath),
				...readExistingJsonObject(path.join(fixture.agentDir, "auth.json")),
			},
			null,
			2,
		),
	);
	process.env.VETTA_E2E_RUNTIME_CANARY_WORKSPACE = fixture.workspace;
	process.env.VETTA_E2E_RUNTIME_CANARY_MODEL_KEY = fixture.modelKey;
	process.env.VETTA_E2E_RUNTIME_CANARY_FIRST_WRITE_PROMPT = RUNTIME_CANARY_FIRST_WRITE_PROMPT;
	process.env.VETTA_E2E_RUNTIME_CANARY_FIRST_WRITE_COMPLETE = RUNTIME_CANARY_FIRST_WRITE_COMPLETE;
}

seedE2eModelConfig();

const electronServiceOptions = resolveElectronServiceOptions();
const specRetryOptions = resolveElectronE2eSpecRetryOptions({
	packaged: usePackaged,
});

/** Excluded from the package tsconfig; loaded by @wdio/cli at runtime. */
export const config = {
	runner: "local",
	// Resolve from apps/desktop so monorepo root cwd does not matter.
	rootDir: packageRoot,
	// Optional escape hatch for repairing or isolating WebDriver downloads
	// without mutating the machine-wide temporary cache.
	cacheDir: process.env.WEBDRIVER_CACHE_DIR,
	specs: ["./e2e/**/*.e2e.ts"],
	exclude: [],
	maxInstances: 1,
	capabilities: [
		{
			browserName: "electron",
			"wdio:electronServiceOptions": electronServiceOptions,
		},
	],
	logLevel: "warn" as const,
	bail: 0,
	waitforTimeout: 15_000,
	connectionRetryTimeout: 120_000,
	connectionRetryCount: 2,
	// The upstream CDP bridge can transiently lose its initialization promise in
	// a packaged process. A spec retry creates a fresh Electron session;
	// all assertions remain strict and a second failure still fails the run.
	...specRetryOptions,
	services: [
		[
			"electron",
			resolveElectronE2eServiceOptions(),
		],
	],
	framework: "mocha",
	reporters: ["spec"],
	mochaOpts: {
		ui: "bdd",
		timeout: 120_000,
	},
	onPrepare: async () => {
		if (usePackaged && process.env.VETTA_E2E_RUNTIME_CANARY !== "0") {
			runtimeCanaryRoot = mkdtempSync(path.join(tmpdir(), "vetta-e2e-runtime-canary-"));
			runtimeCanaryProvider = await startRuntimeCanaryProvider(runtimeCanaryRoot);
			mergeRuntimeCanaryFixture(runtimeCanaryProvider.fixture);
			console.log(`[wdio] packaged E2E runtime canary provider: ${runtimeCanaryProvider.fixture.providerBaseUrl}`);
		}
		if (!usePackaged || process.env.VETTA_E2E_UPDATE_FEED === "0") return;
		const fixture = await startUpdateFeedFixture({
			version: packageVersion,
			downloadable: process.platform === "linux",
			// Keep the checking phase observable instead of racing a loopback response.
			metadataDelayMs: 1_000,
		});
		updateFeedServer = fixture.server;
		process.env.VETTA_E2E_UPDATE_URL = fixture.url;
		console.log(`[wdio] packaged E2E update feed: ${fixture.url}`);
	},
	onComplete: async () => {
		updateFeedServer?.close();
		updateFeedServer = undefined;
		try {
			await runtimeCanaryProvider?.close();
		} finally {
			runtimeCanaryProvider = undefined;
			if (runtimeCanaryRoot) rmSync(runtimeCanaryRoot, { recursive: true, force: true });
			runtimeCanaryRoot = undefined;
		}
		if (stagedAppImageRoot) rmSync(stagedAppImageRoot, { recursive: true, force: true });
		stagedAppImageRoot = undefined;
	},
};
