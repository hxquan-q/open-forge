// Copyright The Open Forge contributors.

import { release } from "node:os";
import { join } from "node:path";
import { getVettaHomePath } from "@vetta/action-rpc";
import type { ComputerUseRequest, ComputerUseScopeRequest } from "@vetta/coding-agent/function-extensions";
import type { RuntimePromptOptions } from "@vetta/runtime-core";
import { app, BrowserWindow } from "electron";
import type { ComputerUseAvailability, ComputerUseSessionChoice } from "../../shared/computer-use.js";
import { getApplicationCacheService } from "../cache/application-cache-service.js";
import { getAppLogger } from "../logger.js";
import { getTray } from "../tray-manager.js";
import { getMainWindow } from "../window-manager.js";
import { resolveComputerUseBackendRoot } from "./backend-root.js";
import { BundledComputerBackend, verifyBackendResources } from "./bundled-backend.js";
import { ComputerWindowDisplay, captureExclusionSupported } from "./display.js";
import { ComputerUseExecution, computerUseFailure } from "./execution.js";
import { createHiddenWindowLedger, restoreLegacyComputerWindows } from "./hidden-window-ledger.js";
import { ComputerUseSessionAuthority } from "./session-authority.js";
import { createComputerUseSessionPreferences } from "./session-preferences.js";

const supported = process.platform === "win32" && process.arch === "x64";
const authority = new ComputerUseSessionAuthority();
let preferences: ReturnType<typeof createComputerUseSessionPreferences> | undefined;
let backend: BundledComputerBackend | undefined;
let execution: ComputerUseExecution | undefined;
let availability: Promise<ComputerUseAvailability> | undefined;
let recovery: Promise<void> | undefined;
let closing = false;

function computerUseStatePath(file: string): string {
	return join(getVettaHomePath(), "computer-use", file);
}

function sessionPreferences() {
	preferences ??= createComputerUseSessionPreferences(computerUseStatePath("session-preferences.json"));
	return preferences;
}

function backendRoot(): string {
	return resolveComputerUseBackendRoot({
		isPackaged: app.isPackaged,
		resourcesPath: process.resourcesPath,
		cwd: process.cwd(),
	});
}

function getBackend(): BundledComputerBackend {
	if (backend) return backend;
	const cache = getApplicationCacheService().namespace("computer-use");
	const root = backendRoot();
	backend = new BundledComputerBackend({
		root,
		cache: cache.rootDir,
		verify: async () => {
			await cache.ensure();
			await verifyBackendResources(root);
		},
	});
	return backend;
}

function getExecution(): ComputerUseExecution {
	execution ??= new ComputerUseExecution(
		getBackend(),
		new ComputerWindowDisplay({
			main: getMainWindow,
			all: () => BrowserWindow.getAllWindows(),
			canRecallHiddenMain: () => Boolean(getTray()),
			canExclude: () => captureExclusionSupported(release()),
		}),
	);
	return execution;
}

export async function getComputerUseAvailability(): Promise<ComputerUseAvailability> {
	if (!supported) return { available: false, reason: "unsupported_platform" };
	if (closing || execution?.stopUnconfirmed) return { available: false, reason: "stop_failed" };
	availability ??= verifyBackendResources(backendRoot()).then(
		(): ComputerUseAvailability => ({ available: true }),
		(error: unknown): ComputerUseAvailability => ({
			available: false,
			reason:
				error instanceof Error && error.message === "backend_not_bundled"
					? error.message
					: "backend_integrity_failed",
		}),
	);
	return availability;
}

export async function registerComputerUseSession(sessionId: string, path: string, eligible: boolean): Promise<void> {
	if (!supported || !eligible) {
		authority.forget(sessionId);
		return;
	}
	authority.register(sessionId, path, true, await sessionPreferences().isEnabled(path));
}

export function forgetComputerUseSession(sessionId: string): void {
	authority.forget(sessionId);
}

export function readComputerUseSessionChoice(sessionId: string): ComputerUseSessionChoice | undefined {
	const choice = authority.get(sessionId);
	return choice ? { enabled: choice.enabled, generation: choice.generation } : undefined;
}

export async function setComputerUseSessionChoice(
	sessionId: string,
	enabled: boolean,
): Promise<ComputerUseSessionChoice> {
	const choice = authority.get(sessionId);
	if (!choice) throw new Error("unauthorized");
	if (!enabled) authority.setEnabled(sessionId, false);
	else {
		const state = await getComputerUseAvailability();
		if (!state.available) throw new Error(state.reason);
	}
	await sessionPreferences().setEnabled(choice.path, enabled);
	if (authority.get(sessionId)?.path !== choice.path) throw new Error("unauthorized");
	authority.setEnabled(sessionId, enabled);
	return { enabled, generation: authority.get(sessionId)?.generation };
}

export function computerUseComposerPromptOptions(
	sessionId: string,
	generation: string,
): RuntimePromptOptions | undefined {
	const onRequestCreated = authority.captureComposerRequest(sessionId, generation);
	return onRequestCreated ? { onRequestCreated } : undefined;
}

export async function scopeComputerUse(
	request: ComputerUseScopeRequest,
	signal: AbortSignal,
): Promise<string | undefined> {
	if (request.action === "release") {
		authority.release(request.sessionId, request.turnId);
		await execution?.endTurn(request);
		return undefined;
	}
	const scope = authority.admit(request.sessionId, request.turnId, request.requests);
	await execution?.endTurn(request);
	if (!scope) return undefined;
	await recovery;
	const state = await getComputerUseAvailability();
	if (!signal.aborted && state.available && authority.allows(request.sessionId, request.turnId, scope)) return scope;
	authority.release(request.sessionId, request.turnId);
	return undefined;
}

export async function invokeComputerUse(request: ComputerUseRequest, signal: AbortSignal) {
	if (signal.aborted) return computerUseFailure("cancelled");
	if (!supported) return computerUseFailure("unsupported_platform");
	if (!authority.allows(request.sessionId, request.turnId, request.scope)) return computerUseFailure("unauthorized");
	await recovery;
	const state = await getComputerUseAvailability();
	if (!state.available) return computerUseFailure(state.reason);
	if (!authority.allows(request.sessionId, request.turnId, request.scope)) return computerUseFailure("unauthorized");
	return getExecution().execute(request, signal);
}

export function initializeComputerUseRecovery(): void {
	if (!supported || recovery) return;
	const ledger = createHiddenWindowLedger(computerUseStatePath("hidden-windows.json"));
	recovery = restoreLegacyComputerWindows(ledger, {
		invoke: (command, signal) => getBackend().invoke(command, signal),
	})
		.catch((error: unknown) => {
			getAppLogger("computer-use").warn("legacy window recovery incomplete", error);
		})
		.then(async () => {
			try {
				await backend?.dispose();
			} catch (error) {
				getAppLogger("computer-use").warn("legacy recovery backend did not stop cleanly", error);
			}
		});
}

export async function disposeComputerUse(): Promise<void> {
	closing = true;
	await recovery;
	if (execution) await execution.dispose();
	else await backend?.dispose();
}
