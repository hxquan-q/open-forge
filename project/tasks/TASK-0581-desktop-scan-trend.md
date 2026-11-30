---
id: TASK-0581
type: task
status: verifying
priority: P2
owner: scripts/perf
requirement: []
source: rust-anything-harness-methodology
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0572, TASK-0578, TASK-0579]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0581-desktop-scan-trend
worktree: 主工作区串行
base_commit: d018b6415
read_paths:
  - AGENTS.md
  - scripts/perf/README.md
  - scripts/perf/desktop-baseline.mjs
  - scripts/perf/benchmark-compare.mjs
  - scripts/perf/markdown-render-compare.mjs
  - scripts/perf/session-history-compare.mjs
write_paths:
  - scripts/perf/desktop-scan-compare.mjs
  - scripts/perf/desktop-scan-compare.test.mjs
  - scripts/perf/README.md
  - project/tasks/TASK-0581-desktop-scan-trend.md
  - project/tasks/README.md
  - .github/release-notes/fragments/v0.1.6/task-0581-desktop-scan-trend.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# Desktop 扫描冷热趋势比较

## 合同

- 来源与目标：延续 rust-anything profile-first/机器可读 verdict 方法；desktop-baseline 已拆分首轮 first 与后续 warm 样本，但仍需人工比较两份报告。
- 输入 → 输出：两份 `desktop-baseline.mjs` JSON → 校验机器、扫描根、关键词、样本数、遍历文件/目录数、rg 版本/参数/匹配数一致后，输出 warm p50 趋势 verdict；文档明确文件内容需由固定 scan root 夹具保证。
- 做 / 不做：复用 `benchmark-compare.mjs` 参数、JSON、指标评估；只比较 warm rest summary，首轮 firstMs 因 OS cache 不可控只作为输入形状校验，不参与 verdict；不比较 Electron 启动/内存指标。
- Given / When / Then：同负载 warm p50 超过容差恶化 → regression 且 CLI 默认退出 1；改善超过容差 → improved；否则 stable。
- 验证：定向先红后绿、perf 影响面、`bun run check`；用真实 `measureScan` 小夹具报告验证 stable/构造 regression。
- 发布：未授权。

## 验证记录

- 定向：scripts/perf 相关 5 个测试文件 87/87 通过；评审修补后相关 5 个文件 89/89 通过。
- 影响面：质量/perf harness 926/926 通过。
- 完整：`bun run check` 通过。
- VM 端到端：用真实 `measureScan` 生成两份同负载报告，比较为 stable 且退出 0；构造 warm p50 2x 恶化报告为 regression 且退出 1；`--report-only` 退出 0。
