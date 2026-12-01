// Modified by The Open Forge contributors.
import type { DesktopMcpTask } from "@preload/api";
import { subagentErrorPresentation, subagentObjective, subagentUsageLabel } from "@shared/lib/subagent-presentation";
import {
	backgroundTasksBySessionAtom,
	getBackgroundTasksForSession,
	getMcpTasksForSession,
	getSubagentsForSession,
	isSubagentActive,
	isWorkflowTask,
	mcpTasksBySessionAtom,
	type SubagentTask,
	subagentsBySessionAtom,
} from "@shared/store/atoms";
import type { BackgroundWorkViewItem } from "@vetta-org/theme-ui/activity";
import type { TFunction } from "i18next";
import { useAtomValue } from "jotai";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useActivityRuntimeIds } from "../registry/context";
import { formatDuration, toBashItem } from "../services/background-task-items";
import { collectRuntimeScoped } from "../services/runtime-scope";

function runtimeActionId(runtimeId: string, itemId: string): string {
	return JSON.stringify([runtimeId, itemId]);
}

interface RuntimeActionTarget {
	readonly runtimeId: string;
	readonly itemId: string;
}

function subagentStatusMeta(
	status: SubagentTask["status"],
	t: TFunction<"chat">,
): { icon: string; label: string; className: string } {
	switch (status) {
		case "queued":
		case "pending":
			return {
				icon: "icon-[solar--clock-circle-linear]",
				label: t("activityPanel.backgroundTasks.subagentStatusPending"),
				className: "text-muted-foreground",
			};
		case "running":
			return {
				icon: "icon-[solar--refresh-linear] animate-spin",
				label: t("activityPanel.backgroundTasks.statusRunning"),
				className: "text-emerald-400",
			};
		case "completed":
			return {
				icon: "icon-[solar--check-circle-linear]",
				label: t("activityPanel.backgroundTasks.statusCompleted"),
				className: "text-emerald-400",
			};
		case "failed":
			return {
				icon: "icon-[solar--danger-circle-linear]",
				label: t("activityPanel.backgroundTasks.statusFailed"),
				className: "text-destructive",
			};
		case "interrupted":
			return {
				icon: "icon-[solar--stop-circle-linear]",
				label: t("activityPanel.backgroundTasks.subagentStatusInterrupted"),
				className: "text-muted-foreground",
			};
	}
}

function mcpTaskStatusMeta(
	status: DesktopMcpTask["status"],
	t: TFunction<"chat">,
): { icon: string; label: string; className: string } {
	switch (status) {
		case "working":
			return {
				icon: "icon-[solar--refresh-linear] animate-spin",
				label: t("activityPanel.mcpTasks.statusWorking"),
				className: "text-emerald-400",
			};
		case "input_required":
			return {
				icon: "icon-[solar--question-circle-linear]",
				label: t("activityPanel.mcpTasks.statusInputRequired"),
				className: "text-amber-400",
			};
		case "completed":
			return {
				icon: "icon-[solar--check-circle-linear]",
				label: t("activityPanel.backgroundTasks.statusCompleted"),
				className: "text-emerald-400",
			};
		case "failed":
			return {
				icon: "icon-[solar--danger-circle-linear]",
				label: t("activityPanel.backgroundTasks.statusFailed"),
				className: "text-destructive",
			};
		case "cancelled":
			return {
				icon: "icon-[solar--stop-circle-linear]",
				label: t("activityPanel.mcpTasks.statusCancelled"),
				className: "text-muted-foreground",
			};
	}
}

function toSubagentItem(agent: SubagentTask, now: number, t: TFunction<"chat">): BackgroundWorkViewItem {
	const meta = subagentStatusMeta(agent.status, t);
	const error = subagentErrorPresentation(agent.errorMessage, t);
	return {
		kind: "subagent",
		id: agent.id,
		agentType: agent.agentType,
		taskName: agent.taskName,
		path: agent.path,
		status: agent.status,
		taskPreview: subagentObjective(agent.task),
		finalText: agent.finalText,
		errorLabel: error?.label,
		errorDetail: error?.detail,
		progressLabel:
			agent.todoProgress && agent.todoProgress.total > 0
				? `${agent.todoProgress.done}/${agent.todoProgress.total}`
				: undefined,
		usageLabel: subagentUsageLabel(agent.usage, t),
		statusIcon: meta.icon,
		statusLabel: meta.label,
		statusClassName: meta.className,
		durationLabel: formatDuration(agent.startedAt, agent.endedAt, now, t),
	};
}

function toMcpTaskItem(task: DesktopMcpTask, now: number, t: TFunction<"chat">): BackgroundWorkViewItem {
	const meta = mcpTaskStatusMeta(task.status, t);
	return {
		kind: "mcp",
		id: task.id,
		serverName: task.serverName,
		toolName: task.toolName,
		status: task.status,
		statusMessage: task.statusMessage,
		statusIcon: meta.icon,
		statusLabel: meta.label,
		statusClassName: meta.className,
		durationLabel: formatDuration(Date.parse(task.createdAt), terminalTimestamp(task), now, t),
	};
}

function terminalTimestamp(task: DesktopMcpTask): number | undefined {
	return task.status === "completed" || task.status === "failed" || task.status === "cancelled"
		? Date.parse(task.lastUpdatedAt)
		: undefined;
}

export interface BackgroundTasksTabPanelModel {
	items: BackgroundWorkViewItem[];
	emptyLabel: string;
	clearFinishedLabel: string | null;
	onClearFinished: () => void;
	stopLabel: string;
	onStop: (id: string, kind: "bash" | "subagent" | "mcp") => void;
}

export function useBackgroundTasksTabPanelModel(): BackgroundTasksTabPanelModel {
	const { t } = useTranslation("chat");
	const tasksMap = useAtomValue(backgroundTasksBySessionAtom);
	const subagentsMap = useAtomValue(subagentsBySessionAtom);
	const mcpTasksMap = useAtomValue(mcpTasksBySessionAtom);
	const runtimeIds = useActivityRuntimeIds();

	// A workspace can aggregate several runtimes (Team), so each row keeps its owning
	// runtime — stop / clear must reach the member runtime that actually runs the task.
	const scopedBashTasks = useMemo(
		() => collectRuntimeScoped(runtimeIds, (runtimeId) => getBackgroundTasksForSession(tasksMap, runtimeId)),
		[tasksMap, runtimeIds],
	);
	// Workflows have their own tab; this panel keeps bash + non-workflow subagents.
	const scopedSubagents = useMemo(
		() =>
			collectRuntimeScoped(runtimeIds, (runtimeId) =>
				getSubagentsForSession(subagentsMap, runtimeId).filter((a) => !isWorkflowTask(a)),
			),
		[subagentsMap, runtimeIds],
	);
	const scopedMcpTasks = useMemo(
		() => collectRuntimeScoped(runtimeIds, (runtimeId) => getMcpTasksForSession(mcpTasksMap, runtimeId)),
		[mcpTasksMap, runtimeIds],
	);
	const bashTasks = useMemo(() => scopedBashTasks.map((row) => row.item), [scopedBashTasks]);
	const subagents = useMemo(() => scopedSubagents.map((row) => row.item), [scopedSubagents]);
	const mcpTasks = useMemo(() => scopedMcpTasks.map((row) => row.item), [scopedMcpTasks]);
	const actionTargetByActionId = useMemo(() => {
		const map = new Map<string, RuntimeActionTarget>();
		for (const row of scopedBashTasks) {
			map.set(`bash:${runtimeActionId(row.runtimeId, row.item.id)}`, {
				runtimeId: row.runtimeId,
				itemId: row.item.id,
			});
		}
		for (const row of scopedSubagents) {
			map.set(`subagent:${runtimeActionId(row.runtimeId, row.item.id)}`, {
				runtimeId: row.runtimeId,
				itemId: row.item.id,
			});
		}
		return map;
	}, [scopedBashTasks, scopedSubagents]);

	const hasRunning =
		bashTasks.some((task) => task.status === "running") ||
		subagents.some((a) => isSubagentActive(a.status)) ||
		mcpTasks.some((task) => task.status === "working" || task.status === "input_required");
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		if (!hasRunning) return;
		const id = window.setInterval(() => setNow(Date.now()), 1000);
		return () => window.clearInterval(id);
	}, [hasRunning]);

	const finishedBashCount = bashTasks.filter((task) => task.status !== "running").length;
	const finishedSubagentCount = subagents.filter((a) => !isSubagentActive(a.status)).length;
	const finishedCount = finishedBashCount + finishedSubagentCount;
	const finishedMcpCount = mcpTasks.filter(
		(task) => task.status === "completed" || task.status === "failed" || task.status === "cancelled",
	).length;
	const allFinishedCount = finishedCount + finishedMcpCount;

	const handleClearFinished = useCallback(() => {
		// Host clears both bash finished tasks and terminal subagents, then emits
		// Background-task + Subagent extension observations (or empty snapshots).
		for (const runtimeId of runtimeIds) {
			void window.vetta.session.clearFinishedBackgroundTasks(runtimeId);
			void window.vetta.session.clearFinishedMcpTasks(runtimeId);
		}
	}, [runtimeIds]);

	const handleStop = useCallback(
		(id: string, kind: "bash" | "subagent" | "mcp") => {
			if (kind === "mcp") {
				void window.vetta.session.cancelMcpTask(id);
				return;
			}
			const target = actionTargetByActionId.get(`${kind}:${id}`);
			if (!target) return;
			if (kind === "bash") {
				void window.vetta.session.killBackgroundTask(target.runtimeId, target.itemId);
			} else {
				void window.vetta.session.interruptSubagent?.(target.runtimeId, target.itemId);
			}
		},
		[actionTargetByActionId],
	);

	const items = useMemo(() => {
		const bashItems = scopedBashTasks.map((row) => ({
			sortAt: row.item.startedAt,
			item: { ...toBashItem(row.item, now, t), actionId: runtimeActionId(row.runtimeId, row.item.id) },
		}));
		const subItems = scopedSubagents.map((row) => ({
			sortAt: row.item.startedAt,
			item: { ...toSubagentItem(row.item, now, t), actionId: runtimeActionId(row.runtimeId, row.item.id) },
		}));
		const mcpItems = mcpTasks.map((task) => ({
			sortAt: Date.parse(task.createdAt),
			item: toMcpTaskItem(task, now, t),
		}));
		return [...bashItems, ...subItems, ...mcpItems].sort((a, b) => b.sortAt - a.sortAt).map((row) => row.item);
	}, [scopedBashTasks, scopedSubagents, mcpTasks, now, t]);

	return {
		items,
		emptyLabel: t("activityPanel.backgroundTasks.empty"),
		clearFinishedLabel:
			allFinishedCount > 0 ? t("activityPanel.backgroundTasks.clearFinished", { count: allFinishedCount }) : null,
		onClearFinished: handleClearFinished,
		stopLabel: t("activityPanel.backgroundTasks.stop"),
		onStop: handleStop,
	};
}
