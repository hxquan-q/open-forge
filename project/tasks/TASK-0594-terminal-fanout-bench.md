---
id: TASK-0594
type: task
status: done
priority: P2
owner: scripts/perf
requirement: []
source: rust-anything-profile-first
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0590, TASK-0591, TASK-0593]
related_issues: []
related_bugs: []
execution: serial
branch: unassigned
worktree: unassigned（主工作区串行）
base_commit: 3491cee63
read_paths:
  - AGENTS.md
  - scripts/perf/terminal-output.bench.mjs
  - apps/desktop/src/main/terminal/terminal-session.ts
write_paths:
  - scripts/perf/terminal-session-fanout.bench.mjs
  - scripts/perf/terminal-session-fanout.bench.test.mjs
  - scripts/perf/README.md
  - .github/release-notes/fragments/v0.1.6/task-0594-terminal-fanout-bench.md
  - project/tasks/TASK-0594-terminal-fanout-bench.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# Terminal 输出事件合批 fanout 基准

## 合同

- 来源与目标：rust-anything 要求优化前有机器可读行为/性能基线；TASK-0593 已把终端高频输出合批，但当前只有单测与一次性实测，没有可重复 benchmark 来防止事件数回退成逐块风暴。
- 输入 → 输出：确定性小块输出洪水 → TerminalSession data 事件数、字节 hash、emit/drain 耗时、replay 尾部 oracle 与退出前 flush 正确性报告。
- 做 / 不做：只新增 perf harness 与测试；不改生产实现、不启动 Electron/PTY、不引入依赖。
- Given / When / Then：给定同步小块洪水 → benchmark → data 事件数必须显著低于 chunk 数且事件拼接 hash 与输入完全一致；进程退出前不得丢 pending tail。
- 验证：benchmark 单测、小夹具 oracle、真实 CLI、影响面与完整 check。

## 交付

- 实际修改与验证：新增 `terminal-session-fanout.bench.mjs`，用确定性同步洪水量化 `TerminalSession` data 事件压缩、字节 hash、replay 尾部 oracle 与退出前 flush；README 补使用口径，明确它不替代真实 PTY/Electron 集成压测。
- 验证结果：benchmark 定向 3/3 通过；真实 CLI 默认夹具 12,288 chunks/786,432 字符退出 0，data 事件 median 13、压缩约 945x、最大聚合事件 65,536；quick gate 与完整 `bun run check` 通过；`test:impact` 质量套件 964/964 通过。
- 发布：未授权。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、impact 与完整 `bun run check` 通过证据已在交付记录中齐备，验证边界仅为范围外已知限制（非待人工验收），据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
