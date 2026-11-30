---
id: TASK-0582
type: task
status: verifying
priority: P2
owner: scripts/perf
requirement: []
source: rust-anything-harness-methodology
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0572, TASK-0578, TASK-0579, TASK-0581]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0582-desktop-resource-trend
worktree: 主工作区串行
base_commit: 9050de819
read_paths:
  - AGENTS.md
  - scripts/perf/README.md
  - scripts/perf/desktop-baseline.mjs
  - scripts/perf/baseline-stats.mjs
  - scripts/perf/benchmark-compare.mjs
  - scripts/perf/desktop-scan-compare.mjs
write_paths:
  - scripts/perf/desktop-resource-compare.mjs
  - scripts/perf/desktop-resource-compare.test.mjs
  - scripts/perf/README.md
  - project/tasks/TASK-0582-desktop-resource-trend.md
  - project/tasks/README.md
  - .github/release-notes/fragments/v0.1.6/task-0582-desktop-resource-trend.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# Desktop 启动与内存趋势比较

## 合同

- 来源与目标：延续 rust-anything profile-first/机器可读 verdict 方法；desktop-baseline 已采集启动、idle 与会话内存，但跨提交仍缺机器可读趋势判定。
- 输入 → 输出：两份 `desktop-baseline.mjs` JSON → 校验机器、运行时、应用形态、启动参数、启动测量方法与进程计数一致后，输出启动耗时和内存 p50 趋势 verdict。
- 做 / 不做：复用 `benchmark-compare.mjs` 参数、JSON、指标评估；比较低值更好的启动/内存 p50，内存因 POSIX working-set 噪声使用独立更宽容差；进程计数作为负载不变量精确校验；不比较扫描指标（由 TASK-0581 负责）、不要求 commit 相同。
- Given / When / Then：同机同负载启动 external p50 或内存 p50 超过容差恶化 → regression 且 CLI 默认退出 1；改善超过容差 → improved；否则 stable。
- 验证：定向先红后绿、perf 影响面、`bun run check`；用合成报告验证 stable/regression/report-only 与环境不一致拒绝。
- 发布：未授权。

## 验证记录

- 定向：scripts/perf 相关 6 个测试文件 102/102 通过。
- 影响面：质量/perf harness 939/939 通过；评审修补后 942/942 通过。
- 完整：`bun run check` 通过。
- VM 端到端：macOS dev-dist 真实 Desktop 连续采集 3 份 baseline（每份 3 次启动、sessions=0、固定扫描夹具），清理残留进程均为 0；同报告 self compare 为 stable 且退出 0。首份独立同构建对比在内存 20% 容差下出现 +29.1% working-set 假回归，据此拆出内存独立容差；调整后的 base→current、base→third 均为 stable 且退出 0（启动 p50 偏差约 ±0.6%）。合成内存 1.8x regression CLI 退出 1，`--report-only` 退出 0。评审修补补充硬链接输出保护、波动阈值可比性、部分轮次缺测 best-effort 与跨报告启动方法覆盖。
