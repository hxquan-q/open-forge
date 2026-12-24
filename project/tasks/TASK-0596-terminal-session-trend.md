---
id: TASK-0596
type: task
status: done
priority: P2
owner: scripts/perf
requirement: []
source: rust-anything-profile-first
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0591, TASK-0594, TASK-0595]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0596-terminal-fanout-trend
worktree: 主工作区串行
base_commit: 29796329b
read_paths:
  - AGENTS.md
  - scripts/perf/benchmark-compare.mjs
  - scripts/perf/terminal-output-compare.mjs
  - scripts/perf/terminal-session-fanout.bench.mjs
  - scripts/perf/terminal-pty-flood.bench.mjs
write_paths:
  - scripts/perf/terminal-session-compare.mjs
  - scripts/perf/terminal-session-compare.test.mjs
  - scripts/perf/README.md
  - .github/release-notes/fragments/v0.1.6/task-0596-terminal-session-trend.md
  - project/tasks/TASK-0596-terminal-session-trend.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# Terminal fanout/真实 PTY 基准趋势比较

## 合同

- 来源与目标：rust-anything 要求性能优化由可比较基线驱动；TASK-0594/0595 已分别建立 TerminalSession fanout 与真实 PTY 输出洪水报告，但二者仍只能人工阅读单次裸指标，无法机器可读地判断同机同夹具趋势。
- 输入 → 输出：两份同机、同运行时、同夹具的 fanout 或真实 PTY benchmark JSON → stable/improved/regression verdict、逐项 delta 与 report-only 门禁模式；混合报告类型、环境或负载不一致直接拒绝。
- 做 / 不做：只新增 perf compare harness、测试与文档；不改生产实现、不启动 Electron、不引入依赖。
- Given / When / Then：给定 fanout emit/drain/event count 或真实 PTY drain/session event count 超过容差恶化 → compare → 输出 regression 且默认非零退出；`--report-only` 只写报告。
- 保留：不把 raw PTY 分块数当生产实现好坏指标；不把单次亚毫秒噪声当精确回归；环境、运行时与 fixture shape 不同则拒绝比较。
- 验证：compare 单测覆盖参数、正反向 verdict、类型/环境/夹具不匹配、CLI 特殊路径与 report-only；真实 fanout/PTY 双报告 CLI、影响面与完整 check。

## 交付

- 实际修改与验证：新增 `terminal-session-compare.mjs`，自动识别 fanout/真实 PTY 报告类型，校验机器、运行时/PTY 依赖版本与 fixture shape 后比较 fanout emit/drain/event count 或真实 PTY drain/session event count；新增 11 个定向测试覆盖参数、正反向 verdict、raw PTY 分块噪声、类型/环境/工具版本/夹具不匹配、非法报告和 CLI report-only。真实 macOS CLI 验证：fanout 双报告 stable（emit 6.47→5.33ms、drain 9.92→8.82ms、events 13→13）；真实 PTY 4,096-chunk 双报告 stable（verdict 指标 drain 33.91→40.11ms、session events 6→7，均在 25% 容差内；write/session compression 仅作报告上下文）；定向 16/16、影响面 980/980、quick gate 与完整 `bun run check` 通过。
- 发布：未授权。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、impact 与完整 `bun run check` 通过证据已在交付记录中齐备，验证边界仅为范围外已知限制（非待人工验收），据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明归入未发布 v0.1.6；未改已发布正文、未升版本。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
