---
id: TASK-0641
type: task
status: verifying
priority: P2
owner: Desktop
requirement: REQ-0033
source: user-request
related_requirement: [REQ-0033]
related_plan: [PLAN-0031]
related_tasks: [TASK-0637, TASK-0639]
related_issues: []
related_bugs: []
execution: serial
branch: main
worktree: unassigned（主工作区串行）
base_commit: e98b1136201168bdadf1fb7f43b9792bc30f5d2f
read_paths: [apps/desktop, packages/coding-agent, packages/runtime-core]
write_paths: [apps/desktop, project/tasks, .github/release-notes]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-16
updated: 2026-12-16
---
<!-- Copyright The Open Forge contributors. -->

# Windows 电脑操作：悬浮状态与停止接管

Windows 让位后显示当前回合的执行/等待/中断状态；停止点击先封锁输入并取消会话，后端回执决定是否归还。普通完成也明确归还。窗口不激活，不接受 Agent 操作；不改变既有让位、恢复和焦点判断规则，不做暂停和详细日志。归属 Open-Forge-only，串行实施。

`main` 是串行任务的集成目标；候选在用户现有主工作区分支 `chenxvhua` 上修改，未切换分支。

验证：定向执行器、窗口与 IPC 合同覆盖正常完成、中断、停止等待/成功/失败及旧事件隔离；另提供记事本搜索手动验收，不自行操作桌面。

交付证据：Desktop 配置下定向 7 个文件、91 项通过；`bun run check` 通过；本地审查执行器所有权、浮条 IPC、确认门槛和恢复行为。未运行影响测试、全量行为测试、真实 Electron/桌面验证或发布。真实 Windows 上出现/更新/消失时的焦点行为及点击接管，按[手动步骤](../../apps/desktop/docs/computer-use.md#悬浮状态与接管)待验收。发布条目暂存于 [v0.1.6 碎片](../../.github/release-notes/fragments/v0.1.6/TASK-0641.md)。
