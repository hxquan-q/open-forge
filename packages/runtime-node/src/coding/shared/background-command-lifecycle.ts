// Modified by The Open Forge contributors.
import type {
	BackgroundCommandHost,
	BackgroundCommandOutput,
	BackgroundCommandProcess,
	DetachedProcessGroup,
	DetachedProcessRecord,
} from "./background-command-host.js";
import type {
	BackgroundCommandEvent,
	BackgroundCommandService,
	BackgroundCommandSnapshot,
	BackgroundCommandStatus,
	BackgroundCommandStopReason,
	ReadBackgroundCommandOutputOptions,
	SpawnBackgroundCommandOptions,
} from "./background-command-service.js";

interface BackgroundCommandTask {
	snapshot: BackgroundCommandSnapshot;
	process: BackgroundCommandProcess;
	output: BackgroundCommandOutput;
	readOffset: number;
	writtenBytes: number;
	ended: boolean;
	finalized: boolean;
	notified: boolean;
	promoted: boolean;
	notifyOnlyIfPromoted: boolean;
	waiters: Array<() => void>;
	outputTimer?: ReturnType<typeof setTimeout>;
	stopReason?: BackgroundCommandStopReason;
	/** Present on `detached-process` tasks: dispose releases it instead of stopping it. */
	detachedGroup?: DetachedProcessGroup;
}

const TAIL_MAX_CHARS = 2048;
const OUTPUT_EVENT_THROTTLE_MS = 200;

export function createBackgroundCommandService(host: BackgroundCommandHost): BackgroundCommandService {
	const tasks = new Map<string, BackgroundCommandTask>();
	const listeners: Array<(event: BackgroundCommandEvent) => void> = [];
	const notificationListeners: Array<(task: BackgroundCommandSnapshot) => void> = [];
	const registry = host.detachedProcessRegistry;
	let counter = 0;
	let disposed = false;
	const reservedTaskIds = new Set<string>();
	const readDetachedRecords = (): readonly DetachedProcessRecord[] => {
		if (!registry) return [];
		try {
			return registry.list();
		} catch (error) {
			console.warn("Failed to read detached process groups.", error);
			return [];
		}
	};
	const initialDetachedRecords = readDetachedRecords();
	for (const record of initialDetachedRecords) reservedTaskIds.add(record.taskId);
	const nextTaskId = (): string => {
		let id: string;
		do {
			id = `b${++counter}`;
		} while (tasks.has(id) || reservedTaskIds.has(id));
		return id;
	};

	const notifyObservers = <T>(observers: Array<(value: T) => void>, value: T): void => {
		for (const observer of observers) {
			try {
				observer(value);
			} catch (error) {
				console.warn("Background command observer failed.", error);
			}
		}
	};

	const emit = (event: BackgroundCommandEvent): void => {
		notifyObservers(listeners, event);
	};

	const scheduleOutputEvent = (task: BackgroundCommandTask): void => {
		if (task.outputTimer || task.ended) return;
		task.outputTimer = setTimeout(() => {
			task.outputTimer = undefined;
			if (!task.ended) emit({ type: "task_output", task: { ...task.snapshot } });
		}, OUTPUT_EVENT_THROTTLE_MS);
	};

	const finish = (
		task: BackgroundCommandTask,
		status: BackgroundCommandStatus,
		exitCode: number | undefined,
	): void => {
		if (task.ended) return;
		task.ended = true;
		if (task.outputTimer) {
			clearTimeout(task.outputTimer);
			task.outputTimer = undefined;
		}
		const finalize = (): void => {
			if (task.finalized) return;
			task.finalized = true;
			if (task.detachedGroup) forgetDetachedGroup(task.detachedGroup.processGroupId);
			task.snapshot = {
				...task.snapshot,
				status: task.stopReason ? "killed" : status,
				exitCode,
				endedAt: Date.now(),
				...(task.stopReason ? { endedBy: task.stopReason } : {}),
			};

			const waiters = task.waiters.splice(0, task.waiters.length);
			for (const waiter of waiters) {
				try {
					waiter();
				} catch {
					// A waiter must not interrupt task finalization.
				}
			}

			emit({ type: "task_ended", task: { ...task.snapshot } });
			const shouldNotify = !task.notifyOnlyIfPromoted || task.promoted;
			if (shouldNotify && !task.notified) {
				task.notified = true;
				notifyObservers(notificationListeners, { ...task.snapshot });
			}
			if (disposed) discardOutput(task);
		};
		try {
			const closing = task.output.close();
			if (closing === undefined) finalize();
			else void closing.then(finalize, finalize);
		} catch {
			finalize();
		}
	};

	const appendOutput = (task: BackgroundCommandTask, text: string): void => {
		if (!text || task.ended) return;
		task.output.append(text);
		task.writtenBytes += Buffer.byteLength(text, "utf-8");
		task.snapshot = {
			...task.snapshot,
			tail: (task.snapshot.tail + text).slice(-TAIL_MAX_CHARS),
		};
		scheduleOutputEvent(task);
	};

	const closeReleasedDetachedOutput = (task: BackgroundCommandTask): Promise<void> => {
		try {
			return Promise.resolve(task.output.close()).catch((error) => {
				console.warn("Failed to close detached process output.", error);
			});
		} catch (error) {
			console.warn("Failed to close detached process output.", error);
			return Promise.resolve();
		}
	};

	const releaseDetachedTask = (task: BackgroundCommandTask): Promise<void> => {
		task.detachedGroup?.release();
		return closeReleasedDetachedOutput(task);
	};

	const forgetDetachedGroup = (processGroupId: number): void => {
		try {
			registry?.remove(processGroupId);
		} catch (error) {
			console.warn("Failed to forget detached process group.", error);
		}
	};

	/** Registers an adopted process group as a running `detached-process` task. */
	const trackDetachedGroup = (
		id: string,
		group: DetachedProcessGroup,
		source: Pick<DetachedProcessRecord, "command" | "cwd" | "toolCallId">,
		options: {
			readonly output: BackgroundCommandOutput;
			readonly notify: boolean;
			readonly initialOutput?: string;
			readonly initialBytes?: number;
		},
	): BackgroundCommandTask => {
		const task: BackgroundCommandTask = {
			snapshot: {
				id,
				command: source.command,
				cwd: source.cwd,
				status: "running",
				outputFile: options.output.path,
				exitCode: undefined,
				startedAt: group.adoptedAt,
				toolCallId: source.toolCallId,
				tail: (options.initialOutput ?? "").slice(-TAIL_MAX_CHARS),
				kind: "detached-process",
				processGroupId: group.processGroupId,
			},
			process: group,
			output: options.output,
			readOffset: 0,
			writtenBytes: options.initialBytes ?? Buffer.byteLength(options.initialOutput ?? "", "utf-8"),
			ended: false,
			notified: false,
			// Groups resumed after a restart end without telling a model that never saw them start.
			promoted: false,
			notifyOnlyIfPromoted: !options.notify,
			waiters: [],
			finalized: false,
			detachedGroup: group,
		};
		tasks.set(id, task);
		emit({ type: "task_started", task: { ...task.snapshot } });
		group.attach({
			onOutput: (text) => appendOutput(task, text),
			onExit: () => finish(task, "completed", undefined),
		});
		return task;
	};

	const adoptDetachedGroup = (origin: BackgroundCommandTask, group: DetachedProcessGroup): void => {
		if (disposed) {
			group.release();
			return;
		}
		const id = nextTaskId();
		const output = host.outputStore.create(id);
		const adopted = trackDetachedGroup(id, group, origin.snapshot, { output, notify: true });
		origin.snapshot = { ...origin.snapshot, detachedTaskId: adopted.snapshot.id };
		try {
			registry?.record({
				taskId: adopted.snapshot.id,
				processGroupId: group.processGroupId,
				adoptedAt: group.adoptedAt,
				command: origin.snapshot.command,
				cwd: origin.snapshot.cwd,
				outputFile: output.path,
				...(origin.snapshot.toolCallId ? { toolCallId: origin.snapshot.toolCallId } : {}),
			});
		} catch (error) {
			console.warn("Failed to record detached process group.", error);
		}
	};

	const resumeDetachedGroups = async (records: readonly DetachedProcessRecord[]): Promise<void> => {
		const reattach = host.processOperations.reattach;
		if (!registry || !reattach) return;
		await Promise.all(
			records.map(async (record) => {
				let group: DetachedProcessGroup | undefined;
				try {
					group = await reattach.call(host.processOperations, record);
				} catch (error) {
					console.warn("Failed to reattach detached process group.", error);
				}
				if (!group) {
					forgetDetachedGroup(record.processGroupId);
					return;
				}
				if (disposed || tasks.has(record.taskId)) {
					group.release();
					return;
				}
				const openedOutput = host.outputStore.open?.(record.outputFile);
				const output = openedOutput ?? host.outputStore.create(record.taskId);
				let initialOutput = "";
				let initialBytes: number | undefined;
				if (openedOutput) {
					try {
						const byteCount = output.size?.();
						const offset = byteCount === undefined ? 0 : Math.max(0, byteCount - TAIL_MAX_CHARS * 4);
						initialOutput = output.read(offset).slice(-TAIL_MAX_CHARS);
						initialBytes = byteCount;
					} catch {
						initialOutput = "";
					}
				}
				trackDetachedGroup(record.taskId, group, record, {
					output,
					notify: false,
					initialOutput,
					...(initialBytes === undefined ? {} : { initialBytes }),
				});
			}),
		);
	};

	const discardOutput = (task: BackgroundCommandTask): void => {
		try {
			void task.output.remove?.()?.catch((error: unknown) => {
				console.warn("Failed to remove background command output.", error);
			});
		} catch (error) {
			console.warn("Failed to remove background command output.", error);
		}
	};

	const stop = (taskId: string, reason?: BackgroundCommandStopReason): boolean => {
		const task = tasks.get(taskId);
		if (!task || task.ended) return false;
		if (reason) task.stopReason = reason;
		task.process.stop();
		return true;
	};

	void resumeDetachedGroups(initialDetachedRecords);

	return {
		spawn(options: SpawnBackgroundCommandOptions): BackgroundCommandSnapshot {
			const id = nextTaskId();
			const output = host.outputStore.create(id);
			const initialSnapshot: BackgroundCommandSnapshot = {
				id,
				command: options.command,
				cwd: options.cwd,
				status: "running",
				outputFile: output.path,
				exitCode: undefined,
				startedAt: Date.now(),
				toolCallId: options.toolCallId,
				tail: "",
			};
			let task: BackgroundCommandTask | undefined;
			const process = host.processOperations.spawn({
				command: options.command,
				cwd: options.cwd,
				env: options.env,
				onOutput: (text) => {
					if (task) appendOutput(task, text);
				},
				onExit: (exitCode) => {
					if (!task) return;
					finish(task, exitCode === undefined ? "killed" : exitCode === 0 ? "completed" : "failed", exitCode);
				},
				onError: (error) => {
					if (!task) return;
					appendOutput(task, `\nFailed to spawn command: ${error.message}\n`);
					finish(task, "failed", undefined);
				},
				onShellExit: () => {
					if (!task) return;
					emit({ type: "task_shell_exited", task: { ...task.snapshot } });
				},
				onDetached: (group) => {
					if (task && !task.stopReason) adoptDetachedGroup(task, group);
					else group.release();
				},
			});
			task = {
				snapshot: initialSnapshot,
				process,
				output,
				readOffset: 0,
				writtenBytes: 0,
				ended: false,
				finalized: false,
				notified: false,
				promoted: false,
				notifyOnlyIfPromoted: options.notifyOnlyIfPromoted ?? false,
				waiters: [],
			};
			tasks.set(id, task);
			emit({ type: "task_started", task: { ...initialSnapshot } });
			return { ...initialSnapshot };
		},
		subscribe(listener) {
			listeners.push(listener);
			return () => {
				const index = listeners.indexOf(listener);
				if (index >= 0) listeners.splice(index, 1);
			};
		},
		subscribeNotifications(listener) {
			notificationListeners.push(listener);
			return () => {
				const index = notificationListeners.indexOf(listener);
				if (index >= 0) notificationListeners.splice(index, 1);
			};
		},
		async wait(taskId, options) {
			const task = tasks.get(taskId);
			if (!task) throw new Error(`Background task "${taskId}" not found.`);
			if (task.finalized) return { stillRunning: false, snapshot: { ...task.snapshot } };
			if (options.signal?.aborted) {
				stop(taskId);
				throw new Error("aborted");
			}

			return new Promise((resolve, reject) => {
				let settled = false;
				let timer: ReturnType<typeof setTimeout> | undefined;
				const cleanup = (): void => {
					options.signal?.removeEventListener("abort", onAbort);
					if (timer) clearTimeout(timer);
					const index = task.waiters.indexOf(onEnd);
					if (index >= 0) task.waiters.splice(index, 1);
				};
				const settle = (stillRunning: boolean): void => {
					if (settled) return;
					settled = true;
					cleanup();
					if (stillRunning) task.promoted = true;
					resolve({ stillRunning, snapshot: { ...task.snapshot } });
				};
				const onEnd = (): void => settle(false);
				const onAbort = (): void => {
					if (settled) return;
					settled = true;
					cleanup();
					stop(taskId);
					reject(new Error("aborted"));
				};

				if (options.maxMs !== undefined) timer = setTimeout(() => settle(true), Math.max(0, options.maxMs));
				task.waiters.push(onEnd);
				options.signal?.addEventListener("abort", onAbort, { once: true });
				if (task.finalized) settle(false);
			});
		},
		get(taskId) {
			const task = tasks.get(taskId);
			return task ? { ...task.snapshot } : undefined;
		},
		list() {
			return [...tasks.values()].map((task) => ({ ...task.snapshot }));
		},
		clearFinished() {
			let cleared = 0;
			for (const [taskId, task] of tasks) {
				if (!task.finalized) continue;
				tasks.delete(taskId);
				discardOutput(task);
				cleared += 1;
			}
			if (cleared > 0) emit({ type: "tasks_cleared" });
			return cleared;
		},
		readOutput(taskId: string, options: ReadBackgroundCommandOutputOptions): string {
			const task = tasks.get(taskId);
			if (!task) return "";
			const start = options.fromStart ? 0 : task.readOffset;
			if (options.advanceCursor) task.readOffset = task.writtenBytes;
			try {
				return task.output.read(start);
			} catch {
				return "";
			}
		},
		stop,
		dispose() {
			disposed = true;
			for (const [id, task] of tasks) {
				if (task.ended) continue;
				if (task.detachedGroup) void releaseDetachedTask(task);
				else stop(id, "dispose");
			}
		},
		async shutdown() {
			disposed = true;
			const completions: Promise<void>[] = [];
			for (const [id, task] of tasks) {
				if (task.finalized) continue;
				if (task.detachedGroup) {
					if (task.ended) {
						completions.push(
							new Promise((resolve) => {
								task.waiters.push(resolve);
							}),
						);
					} else {
						completions.push(releaseDetachedTask(task));
					}
					continue;
				}
				completions.push(
					new Promise((resolve) => {
						task.waiters.push(resolve);
					}),
				);
				if (!task.ended) stop(id, "dispose");
			}
			await Promise.all(completions);
			for (const task of tasks.values()) {
				// Live detached groups keep their file for the next host; finalized output is never read again.
				if (task.finalized) discardOutput(task);
			}
		},
	};
}
