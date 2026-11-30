---
id: TASK-0554
type: task
status: verifying
priority: P2
owner: root
requirement:
source: ci-failure
related_bugs: [BUG-0206]
execution: serial
branch: task/TASK-0554-remote-command-test-timeout
worktree: 主工作区串行
base_commit: 5547e891b
read_paths:
  - apps/desktop/src/main/plugins/remote-command-runner.test.ts
write_paths:
  - apps/desktop/src/main/plugins/remote-command-runner.test.ts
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

# 远程命令测试超时预算修复

## 合同

- 目标：修复 BUG-0206，避免 macOS CI 高负载下回环 SSH 测试被默认 5 秒超时误伤。
- 做/不做：只调整该测试文件 testTimeout 与记录；不改 SSH、插件命令、产品行为或命令预算。
- 验证：定向测试、test:impact、bun run check。

## 交付

- 实际修改：`remote-command-runner.test.ts` 文件级 testTimeout 调为 20 秒；同步索引与发布说明。
- 验证：定向测试 5/5；`test:impact` desktop direct 5/5；`bun run check` 通过。
- 未运行与风险：真实 Desktop UI 不适用；macOS CI 高负载场景由 CI 复核。
