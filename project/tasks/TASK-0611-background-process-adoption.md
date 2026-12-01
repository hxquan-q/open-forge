---
id: TASK-0611
type: task
status: done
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
  - apps/desktop/src/renderer/domains/activity-panel/components/SubagentActivityViews.test.tsx
  - packages/runtime-ssh/src/ssh-background-command-host.test.ts
  - packages/runtime-node/test/support/local-command-host.ts
  - packages/runtime-node/src/coding/shared/text-decoding.ts
  - apps/ssh-helper/internal/server/proc_test.go
  - apps/ssh-helper/internal/server/proc.go
  - apps/desktop/src/renderer/domains/activity-panel/hooks/useBackgroundTasksTabPanelModel.test.tsx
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
  - packages/runtime-node/src/coding/node-tool-environment.ts
  - packages/runtime-node/src/coding/shared/background-command-executor.ts
  - packages/runtime-node/src/coding/shared/background-command-host.ts
  - packages/runtime-node/src/coding/shared/background-command-lifecycle.ts
  - packages/runtime-node/src/coding/shared/background-command-service.ts
  - packages/runtime-node/test/coding-suite/command/background-command-lifecycle.test.ts
  - packages/runtime-node/test/coding-suite/command/background-command-runtime-contract.test.ts
  - packages/runtime-node/test/coding-suite/detached-process-groups.test.ts
  - packages/runtime-ssh/src/ssh-background-command-host.ts
  - packages/runtime-ssh/src/ssh-tool-environment.ts
  - packages/runtime-tools/src/coding/host/background-command-service.ts
  - packages/runtime-tools/src/coding/host/index.ts
  - packages/theme-ui/src/activity/BackgroundTasksTabPanelView.tsx
  - .github/release-notes/fragments/v0.1.6/task-0611-background-process-adoption.md
  - project/tasks/TASK-0611-background-process-adoption.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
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

- 实际修改与验证：适配上游进程组收编方案：本地 POSIX 命令退出后仍存活的进程组会登记为 `detached-process` 后台任务，支持输出跟踪、停止、持久化恢复和重启后重接管；Desktop 活动面板显示「后台进程」徽标，模型通知避免虚构退出码。保留本分支输出冲刷语义，detached 探测从 shell `exit` 即时启动，短生命周期后台进程不会被 1 秒 flush fallback 吞掉；shutdown/dispose 释放观察时关闭输出流，避免泄漏。评审加固已并入：恢复任务保留稳定编号和既有输出；收编 watcher 等待继承输出管道闭合后才结束；本地/SSH 日志和注册表以 0600 创建；Team 聚合面板按运行时路由同名任务操作；显式 timeout 在统一后台执行链内硬停止，不再绕过收编；用户与模型文案不再夸大进程存续保证。第二轮评审加固已并入：shell 退出与收编等待分离，避免按时退出的命令被误杀或误报超时；SSH helper 在登录初始化后重新进入项目目录，未拿到任务号前的停止请求会补发 kill/remove；spawn 失败不再被当作成功；后台输出按流式 UTF-8/GB18030 回退解码；恢复日志只读取尾部；继承管道收尾有界。第三轮评审加固已并入：shell 先切 cwd 再执行命令避免 `cmd &` 优先级绕过；shutdown/quiesce 不再删除仍可读取的命令日志，仅 dispose/clearFinished 清理；输出编码按有界样本整体判定；SSH kill 等待生效后再 remove，并有确定性竞态测试。第四轮评审加固已并入：收编边界先冲刷已读编码样本，避免 UTF-8 输出归入错误任务或丢失；dispose 清理已终结日志但 shutdown/quiesce 保留可读历史。最终 runtime-node 668/668、定向 detached/lifecycle/contract 测试、Go helper 测试、`test:impact` 6971/6971、`test:changed` 与完整 `bun run check` 均通过。
- 评审与集成：PR #118 已通过 Ubuntu/macOS/Windows affected tests、quality gate 与 Devin Review，合并进 `xquan`（merge commit `69d201d14`）。
- 未运行与风险：未做真实 Desktop GUI 验证；Windows 无进程组语义、SSH/沙箱路径按 ADR 不收编，`setsid`/二次 fork 换组进程仍是已知缺口。
- 发布：未授权。
