// Modified by The Open Forge contributors.
import type { BatchProject } from "@shared/store/atoms";
import { batchQueuedTaskIdsAtom, confirmDialogAtom, openSessionFnRef } from "@shared/store/atoms";
import type { BatchQueueStatusViewProps, BatchQueueTaskItemView } from "@vetta-org/theme-ui/project";
import { useAtomValue, useSetAtom } from "jotai";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useBatchTasks } from "../../batch-tasks/hooks/useBatchTasks";
import { computeCounts, relativeTime, statusLabel } from "../../batch-tasks/utils/batchTaskListData";

function truncateError(error: string, maxLength: number = 60): string {
	if (error.length <= maxLength) return error;
	return `${error.slice(0, maxLength)}...`;
}

export function useBatchQueueStatusModel(project: BatchProject): BatchQueueStatusViewProps {
	const { t } = useTranslation("batch-tasks");
	const setConfirm = useSetAtom(confirmDialogAtom);
	const { runTask, retryTask, stopTask, batchStart, batchStop, batchReset } = useBatchTasks();
	const [searchQuery, setSearchQuery] = useState("");
	const normalizedQuery = searchQuery.trim().toLowerCase();
	const queuedTaskIds = useAtomValue(batchQueuedTaskIdsAtom);
	const tasks = project.tasks;

	const filteredTasks = useMemo(
		() =>
			(normalizedQuery ? tasks.filter((task) => task.name.toLowerCase().includes(normalizedQuery)) : tasks).map(
				(task): BatchQueueTaskItemView => {
					const isQueued = queuedTaskIds.has(task.id);
					const hasSession = Boolean(task.sessionId);
					return {
						id: task.id,
						name: task.name,
						status: task.status,
						statusLabel: isQueued ? t("status.waiting") : statusLabel(task.status, hasSession, t),
						timeLabel: task.sessionId ? relativeTime(task.updatedAt, t) : null,
						error: task.error ?? null,
						truncatedError: task.error ? truncateError(task.error) : null,
						hasSessionPath: Boolean(task.sessionPath),
						isQueued,
					};
				},
			),
		[normalizedQuery, queuedTaskIds, tasks, t],
	);

	const counts = useMemo(() => computeCounts(tasks), [tasks]);
	const { total, completed, running, failed, paused, neverExecuted } = counts;
	const nonCompleted = total - completed;
	const progress = total > 0 ? Math.round((completed / total) * 100) : 0;
	const hasQueued = useMemo(() => tasks.some((task) => queuedTaskIds.has(task.id)), [tasks, queuedTaskIds]);
	const isBatchActive = running > 0 || hasQueued;

	const taskById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);

	return {
		completed,
		failed,
		filteredTasks,
		isBatchActive,
		labels: {
			progressTitle: t("queue.progressTitle"),
			progressFraction: t("list.completedOf", { completed, total }),
			running: t("status.running"),
			completed: t("status.completed"),
			failed: t("status.failed"),
			neverExecuted: t("status.notRun"),
			stop: t("actions.stop"),
			start: `${t("actions.start")} (${neverExecuted + paused})`,
			reset: t("actions.reset"),
			queueTitle: t("queue.title"),
			matchCount: t("list.matchCount", { filtered: filteredTasks.length, total }),
			searchPlaceholder: t("list.searchPlaceholder"),
			clearSearch: t("list.clear"),
			noMatch: t("list.noMatch", { query: searchQuery }),
			noTasks: t("list.noTasks"),
			goToSession: t("actions.goToSession"),
			cancelQueued: t("actions.cancelWait"),
			run: t("actions.run"),
			retry: t("actions.retry"),
			rerun: t("actions.rerun"),
		},
		neverExecuted,
		paused,
		progress,
		running,
		searchQuery,
		total,
		onBatchStart: () => {
			if (neverExecuted === 0 && paused === 0) return;
			const parts: string[] = [];
			if (neverExecuted > 0) parts.push(t("confirm.partNeverExecuted", { n: neverExecuted }));
			if (paused > 0) parts.push(t("confirm.partPaused", { n: paused }));
			setConfirm({
				title: t("confirm.startTitle"),
				message: t("confirm.startMsg", { parts: parts.join(t("confirm.partJoin")) }),
				confirmLabel: t("confirm.start"),
				cancelLabel: t("confirm.cancel"),
				onConfirm: async () => {
					await batchStart(project.id);
				},
			});
		},
		onBatchStop: () => {
			if (nonCompleted === 0) return;
			setConfirm({
				title: t("confirm.stopTitle"),
				message: t("confirm.stopMsg", { running, target: nonCompleted }),
				confirmLabel: t("confirm.stop"),
				cancelLabel: t("confirm.cancel"),
				variant: "danger",
				onConfirm: async () => {
					await batchStop(project.id);
				},
			});
		},
		onBatchReset: () => {
			setConfirm({
				title: t("confirm.resetTitle"),
				message: t("confirm.resetMsg", { n: total }),
				confirmLabel: t("confirm.reset"),
				cancelLabel: t("confirm.cancel"),
				variant: "danger",
				onConfirm: async () => {
					await batchReset(project.id);
				},
			});
		},
		onCancelQueued: (taskId) => {
			void stopTask(project.id, taskId);
		},
		onClearSearch: () => setSearchQuery(""),
		onGoToSession: (taskId) => {
			const task = taskById.get(taskId);
			if (task?.sessionPath && openSessionFnRef.current) {
				void openSessionFnRef.current(task.cwd, task.sessionPath, task.executionMode);
			}
		},
		onRetry: (taskId) => {
			const task = taskById.get(taskId);
			if (!task) return;
			const isCompleted = task.status === "completed";
			setConfirm({
				title: t(isCompleted ? "confirm.rerunTitle" : "confirm.retryTitle", { name: task.name }),
				message: t(isCompleted ? "confirm.rerunMsg" : "confirm.retryMsg"),
				confirmLabel: t(isCompleted ? "confirm.rerun" : "confirm.retry"),
				cancelLabel: t("confirm.cancel"),
				variant: isCompleted ? undefined : "danger",
				onConfirm: async () => {
					await retryTask(project.id, task.id);
				},
			});
		},
		onRun: (taskId) => {
			void runTask(project.id, taskId);
		},
		onSearchChange: setSearchQuery,
	};
}
