---
id: TASK-0591
type: task
status: verifying
priority: P2
owner: scripts/perf
requirement: []
source: rust-anything-profile-first
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0590]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0591-terminal-output-trend
worktree: 主工作区串行
base_commit: 043b536ed
read_paths:
  - AGENTS.md
  - scripts/perf/benchmark-compare.mjs
  - scripts/perf/session-history-compare.mjs
  - scripts/perf/terminal-output.bench.mjs
write_paths:
  - scripts/perf/terminal-output.bench.mjs
  - scripts/perf/terminal-output.bench.test.mjs
  - scripts/perf/terminal-output-compare.mjs
  - scripts/perf/terminal-output-compare.test.mjs
  - scripts/perf/README.md
  - .github/release-notes/fragments/v0.1.6/task-0591-terminal-output-trend.md
  - project/tasks/TASK-0591-terminal-output-trend.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# Terminal 输出洪水基准趋势比较

## 合同

- 来源与目标：rust-anything 强调 benchmark 必须能跨实现比较；TASK-0590 已建立 terminal 输出洪水基准，但报告缺少机器/运行时一致性元数据，也没有机器可读 trend verdict，无法安全判断后续优化是否回归。
- 输入 → 输出：两份同夹具、同机器、同运行时的 `terminal-output.bench.mjs` JSON → stable/improved/regression verdict 与逐指标 delta；环境或负载不一致直接拒绝。
- 做 / 不做：只扩展 perf harness 与报告元数据；不改终端生产实现、不启动 Electron/PTY、不引入依赖。
- Given / When / Then：给定 flood push 或 replay median 超过容差恶化 → compare → 输出 regression 且默认非零退出；`--report-only` 只写报告。
- 验证：compare 单测、benchmark 自测、真实 bench 双报告正反向 CLI、影响面与完整 check。

## 交付

- 实际修改与验证：`terminal-output.bench.mjs` 报告新增 machine/runtime 元数据；新增 `terminal-output-compare.mjs`，同机同运行时同夹具才比较 flood push/replay median 并输出 verdict。定向 9/9 通过；真实 benchmark 双报告 CLI 验证 stable 自比较退出 0、人工回归退出 1 且 `--report-only` 退出 0；quick gate 通过。
- 发布：未授权。
