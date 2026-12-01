---
id: TASK-0611
type: task
status: in_progress
priority: P1
owner: packages/runtime-node
requirement: []
source: upstream-follow-up
related_requirement: [REQ-0008]
related_plan: []
related_tasks: []
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0611-background-process-adoption
worktree: 主工作区串行
base_commit: ac08a0204
read_paths:
  - AGENTS.md
  - packages/runtime-node/src/coding/host/local-command-host.ts
  - packages/runtime-node/src/coding/shared/background-command-lifecycle.ts
write_paths:
  - apps/desktop/src/renderer/domains/activity-panel/hooks/useBackgroundTasksTabPanelModel.ts
  - apps/desktop/src/renderer/domains/activity-panel/services/background-task-items.ts
  - apps/desktop/src/renderer/domains/activity-panel/services/background-task-items.test.ts
  - apps/desktop/src/renderer/shared/store/background-tasks-atoms.ts
  - apps/desktop/src/shared/i18n/locales/zh/chat.json
  - apps/desktop/src/shared/i18n/locales/en/chat.json
  - docs/adr/0162-adopt-processes-left-running-by-commands.md
  - packages/coding-agent/src/execution/background/background-work-session-extension-contract.ts
  - packages/coding-agent/src/execution/background/notification.ts
  - packages/coding-agent/test/runtime-core/background-command-notification.test.ts
  - packages/runtime-desktop/src/coding-agent-tool-environment.ts
  - packages/runtime-node/src/coding/host/detached-process-group.ts
  - packages/runtime-node/src/coding/host/detached-process-registry.ts
  - packages/runtime-node/src/coding/host/index.ts
  - packages/runtime-node/src/coding/host/local-command-host.ts
  - packages/runtime-node/src/coding/host/session-command-environment.ts
  - packages/runtime-node/src/coding/index.ts
  - packages/runtime-node/src/coding/shared/background-command-executor.ts
  - packages/runtime-node/src/coding/shared/background-command-host.ts
  - packages/runtime-node/src/coding/shared/background-command-lifecycle.ts
  - packages/runtime-node/src/coding/shared/background-command-service.ts
  - packages/runtime-node/test/coding-suite/detached-process-groups.test.ts
  - packages/runtime-tools/src/coding/host/background-command-service.ts
  - packages/runtime-tools/src/coding/host/index.ts
  - packages/theme-ui/src/activity/BackgroundTasksTabPanelView.tsx
  - .github/release-notes/fragments/v0.1.6/task-0611-background-process-adoption.md
  - project/tasks/TASK-0611-background-process-adoption.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# 后台进程收编为后台任务

## 合同

- 来源与目标：评估并适配上游 `4aaa7d4c3`，让命令退出后仍留在后台的进程成为可观察、可终止的后台任务。
- 输入 → 输出：命令宿主发现被收编的 detached process group → 会话后台任务列表出现对应条目，用户可在原会话终止。
- 做 / 不做：优先复用上游 runtime-node/host 与 Desktop 展示设计；不盲目照搬，先核对 Open Forge 当前后台任务、命令执行与 i18n 合同。
- 保留：现有后台命令、取消、进程组和跨平台 Windows/macOS 行为兼容。
- 验证：定向单元/集成测试、影响面、`test:changed`、完整 `bun run check`；必要时做 Desktop 实机验证。

## 交付

- 实际修改与验证：实施中。
- 评审与集成：未开始。
- 未运行与风险：尚未运行验证。
- 发布：未授权。
