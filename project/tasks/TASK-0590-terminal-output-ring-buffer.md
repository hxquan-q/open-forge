---
id: TASK-0590
type: task
status: verifying
priority: P1
owner: apps/desktop
requirement: []
source: pi-desktop-output-flood-harness
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0588]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0589-terminal-output-ring-buffer
worktree: 主工作区串行
base_commit: 5933e24c6
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/src/main/terminal/output-ring-buffer.ts
  - apps/desktop/src/main/terminal/output-ring-buffer.test.ts
  - scripts/perf/session-history.bench.mjs
write_paths:
  - apps/desktop/src/main/terminal/output-ring-buffer.ts
  - apps/desktop/src/main/terminal/output-ring-buffer.test.ts
  - scripts/perf/terminal-output.bench.mjs
  - scripts/perf/terminal-output.bench.test.mjs
  - scripts/perf/README.md
  - .github/release-notes/fragments/v0.1.6/task-0590-terminal-output-ring-buffer.md
  - project/tasks/TASK-0590-terminal-output-ring-buffer.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# Terminal 输出洪水尾部缓冲性能优化

## 合同

- 来源与目标：pi-desktop 的 managed-process flood harness 将高频输出作为独立可靠性风险验证；Open Forge 终端用尾部 ring buffer 补发断连期间输出，但当前溢出逐块 `Array.shift()`，小块洪水下摊销成本偏高。本切片先建立带正确性 oracle 的性能基准，再做最小算法优化。
- 输入 → 输出：大量确定性小块终端输出 → ring buffer 保持尾部窗口、截断标记与不切字符合同，push/replay 性能可机器可读记录。
- 做 / 不做：只优化主进程 terminal ring buffer 与 perf harness；不改终端协议、UI、PTY 后端或快照格式，不引入新依赖。
- Given / When / Then：给定超过 256KiB 窗口的小块输出洪水 → 持续 push 并 replay → 输出必须精确等于预期尾部、Unicode 代理对不被切断；实现改动前后用同一 benchmark 对比。
- 验证：ring buffer 定向单测、perf bench 自测、影响面测试、完整 `bun run check`。

## 交付

`xquan` 并行合入记忆控制面修复后占用 TASK-0589，本任务按下一四位编号顺延为 TASK-0590；分支名保留创建时的 TASK-0589 以维持 PR 引用。

- 实际修改与验证：新增 `terminal-output.bench.mjs` 确定性输出洪水基准；`OutputRingBuffer` 溢出淘汰改为 head 游标加摊销压缩，不再逐次 `Array.shift()`。本地定向 10/10、影响面 desktop 35/35 与 quick gate 通过；默认夹具 flood push 中位数由改动前 1.418ms 降至 0.960ms（约 32%），holdout 夹具 correctness 通过。
- 发布：未授权。
