---
id: TASK-0598
type: task
status: in_progress
priority: P2
owner: scripts/perf
requirement: []
source: user-request
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0596, TASK-0597]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0598-terminal-interactive-trend
worktree: 主工作区串行
base_commit: 60eb50a63
read_paths:
  - AGENTS.md
  - scripts/perf/benchmark-compare.mjs
  - scripts/perf/terminal-session-compare.mjs
  - scripts/perf/terminal-session-compare.test.mjs
  - scripts/perf/terminal-pty-interactive.bench.mjs
write_paths:
  - scripts/perf/terminal-session-compare.mjs
  - scripts/perf/terminal-session-compare.test.mjs
  - scripts/perf/README.md
  - .github/release-notes/fragments/v0.1.6/task-0598-terminal-interactive-trend.md
  - project/tasks/TASK-0598-terminal-interactive-trend.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# Terminal 交互 PTY 基准趋势比较

## 合同

- 来源与目标：REQ-0002 要求性能变化由同机同夹具基线判定；TASK-0597 已产出真实交互 shell PTY 报告，但 README 明确该报告尚未接入统一趋势比较。
- 输入 → 输出：两份同机、同运行时、同 shell/夹具形状的 interactive benchmark JSON → stable/improved/regression verdict、逐项 delta 与 report-only 门禁模式；报告类型、环境或负载不一致直接拒绝。
- 做 / 不做：只扩展 perf compare harness、测试与文档；不改生产实现、不启动 Electron、不引入依赖。
- Given / When / Then：给定 startupToken、tail+exit 或 session data event count 超过容差恶化 → compare → 输出 regression 且默认非零退出；`--report-only` 只写报告。
- 保留：不把 raw PTY 分块数、post-tail exit 亚毫秒噪声或 heartbeat 偶发值当 verdict 指标；它们只保留在原始报告中。
- 验证：compare 单测覆盖 interactive 正反向 verdict、fixture/环境不匹配、缺失指标和既有 fanout/pty 行为回归；真实 zsh 双报告 CLI、影响面与完整 check。

## 交付

- 实际修改与验证：待实施。
- 发布：未授权。
