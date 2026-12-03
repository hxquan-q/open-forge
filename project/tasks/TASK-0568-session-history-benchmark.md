---
id: TASK-0568
type: task
status: verifying
priority: P1
owner: packages/runtime-node
source: pi-desktop-performance-reference
execution: parallel
branch: task/TASK-0568-session-history-bench
worktree: ../open-forge-wt/task-0568-session-history-bench
base_commit: 587000995
read_paths:
  - packages/runtime-node/src/conversation/file-conversation-session-services.ts
  - packages/runtime-node/test/conversation/file-conversation-session-services.test.ts
  - scripts/perf/README.md
write_paths:
  - scripts/perf/session-history.bench.mjs
  - scripts/perf/session-history-bench.test.mjs
  - scripts/perf/README.md
  - project/tasks/TASK-0568-session-history-benchmark.md
  - project/tasks/README.md
  - .github/release-notes/fragments/v0.1.6/task-0568-session-history-benchmark.md
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391, TASK-0548, TASK-0556, TASK-0557, TASK-0558, TASK-0559, TASK-0560, TASK-0561, TASK-0563, TASK-0564, TASK-0565, TASK-0566, TASK-0567, TASK-0569]
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# 会话历史增量读取性能基准

## 合同

- 目标：借鉴 pi-desktop `bench-sessions` 与 rust-anything verdict/selftest 方法，为 native conversation 列表、整读、缓存命中和增量追加读取建立可复算基准。
- 做/不做：只新增性能 harness、文档和自验测试；不改变生产读取语义，不先把单机阈值变成 CI 硬门禁。
- Given 合成 append-only 会话文件；When 运行 benchmark；Then 输出列表冷/热、整读、缓存命中、增量读取、加速比与 correctness selftest。
- 验证：bench 自验、scripts/perf 定向测试、完整 check。

## 验证记录

- harness 定向：`scripts/perf/session-history-bench.test.mjs` 3/3 通过。
- smoke：4 sessions/20 turns correctness 通过；小夹具 `investigate` 符合增量固定成本预期。
- 默认夹具：24 sessions/240 turns，整读 p50 8.84ms、增量读取 p50 2.30ms、speedup 3.85x、verdict `ship`。
- held-out：24 sessions/277 turns，整读 p50 11.45ms、增量读取 p50 3.02ms、speedup 3.79x、verdict `ship`。
- correctness：unchanged identity 与 incremental deep-equal fresh whole read 均通过。
- 影响面：quality/perf harness 72 个文件 889/889 通过。
- 完整：`bun run check` 通过。
