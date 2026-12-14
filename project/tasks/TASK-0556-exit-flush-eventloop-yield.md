---
id: TASK-0556
type: task
status: done
priority: P1
owner: root
source: ci-failure
related_bugs: [BUG-0208]
execution: parallel
branch: task/TASK-0556-exit-flush-eventloop-yield
worktree: ../open-forge-wt/task-0556-exit-flush-eventloop-yield
base_commit: 981d40ef422586be6d139d0464f374946126d084
read_paths:
  - packages/runtime-node/src/coding/host/local-command-host.ts
  - packages/runtime-node/src/coding/host/bash-executor.ts
  - packages/runtime-node/src/coding/shared/background-command-host.ts
  - packages/runtime-node/src/coding/shared/background-command-lifecycle.ts
  - packages/runtime-ssh/src/ssh-background-command-host.ts
write_paths:
  - packages/runtime-node/src/coding/host/local-command-host.ts
  - packages/runtime-node/src/coding/host/bash-executor.ts
  - packages/runtime-node/src/coding/host/process-exit-flush.ts
  - packages/runtime-node/src/coding/host/process-exit-flush.test.ts
  - packages/runtime-node/src/coding/shared/background-command-host.ts
  - packages/runtime-node/src/coding/shared/background-command-lifecycle.ts
  - packages/runtime-ssh/src/ssh-background-command-host.ts
  - packages/runtime-node/test/coding-suite/local-command-host.test.ts
  - packages/runtime-node/test/coding-suite/command/background-command-lifecycle.test.ts
  - project/tasks/TASK-0556-exit-flush-eventloop-yield.md
  - project/tasks/README.md
  - project/bugs/BUG-0208-exit-flush-eventloop-starvation.md
  - project/bugs/README.md
  - .github/release-notes/fragments/v0.1.5/task-0556-exit-flush-eventloop-yield.md
  - .github/release-notes/v0.1.5.md
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391, TASK-0557, TASK-0558]
integration_status: integrated
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# 命令退出 flush 事件循环让渡修复

## 合同

- 目标：修复 BUG-0208；高负载 worker 下保留进程退出边界 stdout/stderr，并在后台任务完成前等待输出文件 stream flush 闭合。
- 做/不做：只调整进程退出收口调度、后台输出 close 完成时序与回归测试；不改协议、超时、取消、退出码、截断或 daemon 有界返回语义。
- 验证：先补失败回归；runtime-node 定向测试、test:impact、bun run check。

## 交付

- 实际修改：exit flush fallback 到期后通过 check-phase 让渡，给已就绪 stdout/stderr 与 close 优先收口机会；后台任务输出 `close()` 允许异步完成，任务状态、waiter、terminal event 与通知在输出 stream 真正闭合后才发布；本地与 SSH 后台输出 store 等待 `WriteStream` flush。
- 验证：runtime-node 定向 4 files/19 tests；`test:impact` 中 coding-agent 269/269、runtime-node 96/96、runtime-desktop 16/16、cli-host 52/52 通过；完整 desktop 影响面 6883/6884，唯一 `TextPreviewRenderer` 高负载并发等待失败在单测隔离重跑 3/3 通过；`bun run check` 通过；`bun run check:quick` 通过。
- 未运行与风险：未运行真实 Desktop/UI；输出 close 异常时仍按原任务终态收口，避免 waiter 永久悬挂。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试与 impact 证据已在交付记录中齐备，但原记录未记载完整 `bun run check`；该缺口由 2026-12-14 用户手跑的全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan`（全包通过）覆盖。验证边界仅为范围外已知限制，据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
