---
id: TASK-0555
type: task
status: done
priority: P1
owner: root
source: ci-failure
related_bugs: [BUG-0207]
execution: serial
branch: task/TASK-0555-command-exit-flush-grace
worktree: 主工作区串行
base_commit: 5547e891b
read_paths:
  - packages/runtime-node/src/coding/host/local-command-host.ts
  - packages/runtime-node/src/coding/host/bash-executor.ts
write_paths:
  - packages/runtime-node/src/coding/host/local-command-host.ts
  - packages/runtime-node/src/coding/host/bash-executor.ts
  - project/tasks/
  - project/bugs/
  - .github/release-notes/
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# 命令退出 flush 宽限期修正

## 合同

- 目标：修复 BUG-0207；在高负载 CI 下保留退出边界输出，同时 daemon 仍有界返回。
- 做/不做：只调整 exit fallback 宽限与说明/记录；不改协议、超时、取消、退出码或截断语义。
- 验证：runtime-node 定向测试、test:impact、bun run check；Linux CI 复核全量桌面合同。

## 交付

- 实际修改：foreground/background/Bash exit flush fallback 从 100ms 调至 1s，并保留 daemon 有界返回。
- 验证：runtime-node 定向 11/11；`test:impact` 31 files/255 tests；`bun run check` 通过。
- 未运行与风险：Linux 高负载场景由 CI 复核；1s 仍是确定性 bounded fallback，不等待 daemon 无限退出。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、impact 与完整 `bun run check` 通过证据已在交付记录中齐备，验证边界仅为范围外已知限制（非待人工验收），据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
