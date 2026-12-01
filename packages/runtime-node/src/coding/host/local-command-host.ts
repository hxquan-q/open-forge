// Modified by The Open Forge contributors.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, createWriteStream, existsSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ForegroundCommandOperations } from "@vetta/runtime-tools";
import type {
	BackgroundCommandHost,
	BackgroundCommandOutputStore,
	BackgroundCommandProcessOperations,
	DetachedProcessRegistry,
} from "../shared/background-command-host.js";
import type { ForegroundCommandExecutorOptions } from "../shared/foreground-command-executor.js";
import { StreamingCommandOutputDecoder } from "../shared/text-decoding.js";
import { isProcessGroupAlive, isSameProcessGroup, watchDetachedProcessGroup } from "./detached-process-group.js";
import { scheduleProcessExitFlushFallback } from "./process-exit-flush.js";
import { killNodeProcessTree } from "./process-tree.js";

export interface NodeShellCommand {
	readonly executable: string;
	readonly args: readonly string[];
	readonly commandPrefix?: string;
}

export interface NodeForegroundCommandHostOptions {
	readonly resolveShell: () => NodeShellCommand;
	readonly environment?: () => NodeJS.ProcessEnv;
	readonly protectedDirectories?: readonly string[];
}

export interface NodeBackgroundCommandHostOptions {
	readonly resolveShell: () => NodeShellCommand;
	readonly normalizeOutput?: (value: string) => string;
	/**
	 * Where adopted process groups are remembered so a later host process can show them again.
	 * Without it they are still adopted, but forgotten when the session ends.
	 */
	readonly detachedProcessRegistry?: DetachedProcessRegistry;
	/** How long leftover processes must outlive the shell before they are adopted. */
	readonly detachedGraceMs?: number;
	readonly detachedPollMs?: number;
}

const DEFAULT_DETACHED_GRACE_MS = 500;

export function createNodeForegroundCommandHost(
	options: NodeForegroundCommandHostOptions,
): ForegroundCommandExecutorOptions {
	return {
		operations: createForegroundOperations(options.resolveShell, options.environment),
		environment: options.environment,
		protectedDirectories: options.protectedDirectories,
		commandPrefix: options.resolveShell().commandPrefix,
	};
}

export function createNodeBackgroundCommandHost(options: NodeBackgroundCommandHostOptions): BackgroundCommandHost {
	return {
		processOperations: createBackgroundProcessOperations(options),
		outputStore: localBackgroundCommandOutputStore,
		...(options.detachedProcessRegistry ? { detachedProcessRegistry: options.detachedProcessRegistry } : {}),
	};
}

function createForegroundOperations(
	resolveShell: () => NodeShellCommand,
	readEnvironment: (() => NodeJS.ProcessEnv) | undefined,
): ForegroundCommandOperations {
	return {
		exec(command, cwd, { onData, signal, timeout, env }) {
			return new Promise((resolveExecution, rejectExecution) => {
				if (!existsSync(cwd)) {
					rejectExecution(new Error(`Working directory does not exist: ${cwd}\nCannot execute bash commands.`));
					return;
				}
				const shell = resolveShell();
				const child = spawn(shell.executable, [...shell.args, command], {
					cwd,
					detached: process.platform !== "win32",
					env: { ...(env ?? readEnvironment?.() ?? process.env) },
					stdio: ["ignore", "pipe", "pipe"],
					windowsHide: true,
				});
				let timedOut = false;
				let settled = false;
				let timeoutHandle: NodeJS.Timeout | undefined;
				let exitFlushHandle: NodeJS.Timeout | undefined;
				const cleanup = () => {
					if (timeoutHandle) clearTimeout(timeoutHandle);
					if (exitFlushHandle) clearTimeout(exitFlushHandle);
					signal?.removeEventListener("abort", onAbort);
					child.stdout?.destroy();
					child.stderr?.destroy();
				};
				const resolveOnce = (exitCode: number | null) => {
					if (settled) return;
					settled = true;
					cleanup();
					resolveExecution({ exitCode });
				};
				const rejectOnce = (error: Error) => {
					if (settled) return;
					settled = true;
					cleanup();
					rejectExecution(error);
				};
				const stop = () => {
					if (child.pid) killNodeProcessTree(child.pid);
					else child.kill();
				};
				const onAbort = () => {
					stop();
					rejectOnce(new Error("aborted"));
				};

				if (timeout !== undefined && timeout > 0) {
					timeoutHandle = setTimeout(() => {
						timedOut = true;
						stop();
						rejectOnce(new Error(`timeout:${timeout}`));
					}, timeout * 1_000);
				}
				child.stdout?.on("data", onData);
				child.stderr?.on("data", onData);
				child.once("error", rejectOnce);
				if (signal?.aborted) onAbort();
				else signal?.addEventListener("abort", onAbort, { once: true });
				child.once("exit", (exitCode) => {
					if (signal?.aborted || timedOut) return;
					if (timeoutHandle) clearTimeout(timeoutHandle);
					// Give `close` a short chance to win so stdout/stderr data emitted around
					// process exit is not lost; daemon descendants can keep those pipes open,
					// so fall back to the shell exit after a bounded grace period. The
					// budget must survive heavily scheduled CI workers, where the next
					// loop iteration can otherwise exceed a small millisecond timeout.
					exitFlushHandle = scheduleProcessExitFlushFallback(() => resolveOnce(exitCode));
				});
				child.once("close", (exitCode) => {
					if (signal?.aborted) rejectOnce(new Error("aborted"));
					else if (timedOut) rejectOnce(new Error(`timeout:${timeout}`));
					else resolveOnce(exitCode);
				});
			});
		},
	};
}

function createBackgroundProcessOperations(
	options: NodeBackgroundCommandHostOptions,
): BackgroundCommandProcessOperations {
	return {
		spawn(request) {
			const shell = options.resolveShell();
			const child = spawn(shell.executable, [...shell.args, request.command], {
				cwd: request.cwd,
				detached: process.platform !== "win32",
				env: request.env,
				stdio: ["ignore", "pipe", "pipe"],
				windowsHide: true,
			});
			const decoder = new StreamingCommandOutputDecoder();
			// Output goes to the command task, then to the adopted group once the shell is gone.
			let deliverOutput = request.onOutput;
			const onData = (data: Buffer): void => {
				const decoded = decoder.decode(data);
				const text = (options.normalizeOutput?.(decoded) ?? decoded).replaceAll("\r", "");
				if (text) deliverOutput(text);
			};
			let settled = false;
			let exitFlushHandle: NodeJS.Timeout | undefined;
			let detachedProbe: NodeJS.Timeout | undefined;
			let stopping = false;
			let shellExitCode: number | null | undefined;
			let closeSeen = false;
			let detachedState: "pending" | "none" | "adopted" | undefined;
			let activeDetachedGroup: ReturnType<typeof watchDetachedProcessGroup> | undefined;
			const cleanup = (): void => {
				if (exitFlushHandle) clearTimeout(exitFlushHandle);
				if (detachedProbe) clearTimeout(detachedProbe);
				child.stdout?.destroy();
				child.stderr?.destroy();
			};
			let boundaryFlushed = false;
			let finalFlushed = false;
			const flushDecoder = (boundary = false): void => {
				if (boundary ? boundaryFlushed : finalFlushed) return;
				if (boundary) boundaryFlushed = true;
				else finalFlushed = true;
				const decoded = boundary ? decoder.flushUndecidedForBoundary() : decoder.end();
				const text = (options.normalizeOutput?.(decoded) ?? decoded).replaceAll("\r", "");
				if (text) deliverOutput(text);
			};
			const finishExit = (keepPipesOpen = false): void => {
				if (settled) return;
				settled = true;
				if (!keepPipesOpen) {
					flushDecoder();
					cleanup();
				}
				request.onExit(shellExitCode ?? undefined);
			};
			const finishDetachedProbe = (adopt: boolean): void => {
				if (detachedState !== "pending") return;
				const processGroupId = child.pid;
				if (adopt && request.onDetached && processGroupId !== undefined) {
					const group = watchDetachedProcessGroup(processGroupId, Date.now(), {
						pollMs: options.detachedPollMs,
						outputOpen: !closeSeen,
						// Keep draining inherited pipes: closing them would SIGPIPE a group that still prints.
						onRelease: () => {
							deliverOutput = () => {};
						},
					});
					activeDetachedGroup = group;
					flushDecoder(true);
					deliverOutput = (text) => group.push(text);
					detachedState = "adopted";
					request.onDetached(group);
					finishExit(true);
					return;
				}
				detachedState = "none";
				if (closeSeen) finishExit();
			};
			const beginDetachedProbe = (): void => {
				const processGroupId = child.pid;
				if (
					stopping ||
					!request.onDetached ||
					processGroupId === undefined ||
					!isProcessGroupAlive(processGroupId)
				) {
					detachedState = "none";
					return;
				}
				detachedState = "pending";
				// Stragglers that exit right after the shell are not worth a task of their own. Probe
				// starts at `exit` rather than the bounded flush fallback: short-lived daemons must
				// still be adopted, while shell output emitted during the grace window stays ordered.
				detachedProbe = setTimeout(() => {
					finishDetachedProbe(isProcessGroupAlive(processGroupId));
				}, options.detachedGraceMs ?? DEFAULT_DETACHED_GRACE_MS);
				detachedProbe.unref?.();
			};
			const settleError = (error: Error): void => {
				if (settled) return;
				settled = true;
				cleanup();
				request.onError(error);
			};
			child.stdout?.on("data", onData);
			child.stderr?.on("data", onData);
			child.once("exit", (exitCode) => {
				shellExitCode = exitCode;
				request.onShellExit?.();
				beginDetachedProbe();
				exitFlushHandle = scheduleProcessExitFlushFallback(() => {
					if (detachedState === "pending" && child.pid !== undefined)
						finishDetachedProbe(isProcessGroupAlive(child.pid));
					if (detachedState !== "adopted") finishExit();
				});
			});
			child.once("close", (exitCode) => {
				closeSeen = true;
				if (detachedState === "adopted") flushDecoder();
				activeDetachedGroup?.notifyOutputClosed();
				if (shellExitCode === undefined) shellExitCode = exitCode;
				if (detachedState !== "pending" && detachedState !== "adopted") finishExit();
			});
			child.once("error", settleError);
			return {
				stop() {
					stopping = true;
					if (child.pid) killNodeProcessTree(child.pid);
					else child.kill();
				},
			};
		},
		async reattach(record) {
			if (process.platform === "win32") return undefined;
			if (!(await isSameProcessGroup(record.processGroupId, record.adoptedAt))) return undefined;
			return watchDetachedProcessGroup(record.processGroupId, record.adoptedAt, { pollMs: options.detachedPollMs });
		},
	};
}

const localBackgroundCommandOutputStore: BackgroundCommandOutputStore = {
	create(taskId) {
		const path = join(tmpdir(), `vetta-task-${taskId}-${randomBytes(4).toString("hex")}.log`);
		const stream = createWriteStream(path, { mode: 0o600 });
		return {
			path,
			append: (text) => stream.write(text),
			read: (offset) => readFileSync(path).subarray(offset).toString("utf-8"),
			size: () => statSync(path).size,
			close: () =>
				new Promise<void>((resolve) => {
					if (stream.closed) {
						resolve();
						return;
					}
					stream.once("error", () => resolve());
					stream.once("close", () => resolve());
					stream.end();
				}),
			remove: () => {
				rmSync(path, { force: true });
			},
		};
	},
	open(path) {
		return {
			path,
			append: (text) => {
				try {
					appendFileSync(path, text);
				} catch {
					// The earlier output may have been cleaned from the temp directory.
				}
			},
			read: (offset) => readFileSync(path).subarray(offset).toString("utf-8"),
			size: () => statSync(path).size,
			close: () => {},
			remove: () => {
				rmSync(path, { force: true });
			},
		};
	},
};
