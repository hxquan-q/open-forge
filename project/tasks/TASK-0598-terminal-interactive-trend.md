---
id: TASK-0598
type: task
status: done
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
integration_status: integrated
created: 2026-12-01
updated: 2026-12-14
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

- 实际修改与验证：扩展 `terminal-session-compare.mjs` 自动识别交互 shell PTY 报告，校验机器、运行时/PTY 版本与 shell/HOME/行列/参数/token/rounds/holdout 夹具形状与 shell 二进制 SHA-256后比较 `startupTokenMedianMs`、`tailExitMedianMs`、`dataEventCountMedian`；raw 分块、post-tail exit 亚毫秒噪声和 heartbeat 只保留在原始报告，不进入 verdict。新增 26 个定向测试覆盖 interactive 正反向 verdict、shell/args/rounds 不匹配、畸形 fixture、缺失指标、shell digest 缺失、interactive CLI 门禁以及既有 fanout/pty 行为。真实 macOS zsh 双报告 CLI verdict stable（startup 27.02→21.30ms、tail+exit 1.62→1.91ms、events 5→5，均在 25% 容差内）；人工 doubling tail+exit 验证 regression 默认非零退出、`--report-only` 为零。定向 26/26、影响面 995/995、quick gate 与完整 `bun run check` 通过。
- 发布：未授权。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、impact 与完整 `bun run check` 通过证据已在交付记录中齐备，验证边界仅为范围外已知限制（非待人工验收），据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明归入未发布 v0.1.6；未改已发布正文、未升版本。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
