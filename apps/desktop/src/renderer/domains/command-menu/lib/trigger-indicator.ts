// Modified by The Open Forge contributors.
import { type CommandMenuSessionActivity, type CommandMenuSessionStatus, resolveSessionStatus } from "./sources";

export interface CommandMenuTriggerIndicator {
	/** 决定角标颜色：需要用户动手的（等回答、跑完未看）压过只是在跑的。 */
	readonly status: CommandMenuSessionStatus;
	/** 「进行中」组里的会话数，按路径去重。 */
	readonly count: number;
}

/**
 * 侧栏启动器入口的角标：把「进行中」组里所有会话折成一个数字和一种颜色。
 *
 * 与面板分组使用同一个 `resolveSessionStatus` 判定，避免入口和列表状态分叉；颜色取舍不同：
 * 角标要回答「现在要不要点开看」，所以等回答 > 跑完未看 > 在跑。
 */
export function resolveCommandMenuTriggerIndicator(
	activity: CommandMenuSessionActivity,
): CommandMenuTriggerIndicator | undefined {
	const paths = new Set<string>(activity.runningPaths);
	for (const path of activity.attentionPaths) paths.add(path);
	for (const [path, count] of activity.waitingPaths) {
		if (count > 0) paths.add(path);
	}
	if (paths.size === 0) return undefined;

	let waiting = false;
	let unread = false;
	for (const path of paths) {
		const status = resolveSessionStatus(path, activity);
		if (status === "waiting") waiting = true;
		else if (status === "unread") unread = true;
	}
	return { status: waiting ? "waiting" : unread ? "unread" : "running", count: paths.size };
}

/** 角标只有一个字宽的位置：两位数以上折成「9+」。 */
export function formatTriggerIndicatorCount(count: number): string {
	return count > 9 ? "9+" : String(count);
}
