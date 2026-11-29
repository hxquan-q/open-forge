---
id: TASK-0552
type: task
status: verifying
priority: P1
owner: root
requirement:
source: ci-failure
related_requirement: []
related_plan: []
related_tasks: []
related_issues: []
related_bugs: [BUG-0204]
execution: serial
branch: task/TASK-0552-command-output-flush
worktree: 主工作区串行
base_commit: 839b5a6af
read_paths: []
write_paths:
  - packages/runtime-node/src/coding/host/local-command-host.ts
  - packages/runtime-node/src/coding/host/bash-executor.ts
  - packages/runtime-node/test/coding-suite/local-command-host.test.ts
  - packages/runtime-node/test/host/project-trust-store.test.ts
  - packages/runtime-desktop/src/code-project-ai-workspace.test.ts
  - project/tasks/
  - project/bugs/
  - .github/release-notes/
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# 命令工具退出边界输出保留修复

## 合同

- 来源与目标：修复 BUG-0204；命令退出瞬间 stdout/stderr 不因 `exit`/`close` 竞态丢失。
- 输入 → 输出：短命令退出前输出 → 工具结果保留输出；daemon 继承管道仍按有界兜底返回。
- 做 / 不做：调整 runtime-node 前台、后台和 Bash executor 的退出 settle 窗口；补退出边界回归。不改变命令协议、超时、取消、输出截断或 daemon 语义。
- Given / When / Then：命令退出前写短输出；进程退出；工具结果包含输出且不等待 daemon 管道永久关闭。
- 保留：退出码、取消、超时、输出标准化和后台任务生命周期。
- 验证：定向 runtime-node 测试、`test:impact`、`bun run check`。
- 人工验收：不适用（主进程可靠性修复，测试与 CI 锁定）。

## 交付

- 实际修改与验证：`exit` 后给 `close` 100ms 优先窗口以消费退出边界输出，超时兜底；新增连续短输出回归；顺手修正 runtime-node/runtime-desktop 测试中 Windows 路径在 Linux runner 上不可达的平台假设，确保 CI 能真实覆盖本修复。已运行 runtime-node 定向 2 文件 11/11、两个平台路径定向测试 8/8。
- 评审与集成：已自审 diff；待 PR/CI。
- 未运行与风险：Linux 实机未本地运行，依赖 CI 复核。
- 发布：未授权发布；发布说明 fragment 已更新。
