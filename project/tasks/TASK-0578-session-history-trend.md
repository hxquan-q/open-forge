---
id: TASK-0578
type: task
status: verifying
priority: P2
owner: scripts/perf
source: rust-anything-harness-methodology
related_requirement: [REQ-0002]
execution: serial
branch: task/TASK-0578-session-history-trend
worktree: 主工作区串行
base_commit: 0298f7969
read_paths:
  - scripts/perf/session-history.bench.mjs
  - scripts/perf/session-history-bench.test.mjs
  - scripts/perf/README.md
write_paths:
  - scripts/perf/
  - project/tasks/
  - .github/release-notes/
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# 会话历史基准趋势比较

## 合同

借鉴 rust-anything 的 held-out 与机器可读 verdict 方法：单次 `session-history` benchmark 已能输出指标，但无法判断相对上一基线是改进、稳定还是回归。新增独立比较 CLI，读取两份 `--out` JSON，在校验夹具形状一致后按方向与容差评估关键指标，输出机器可读 verdict；回归默认非零退出，便于 CI/harness 使用。本切片不改 runtime 性能实现，不泛化到尚无消费者的统一框架。

## 验收

- Given 夹具 sessions/turns/holdout/fileSize 不一致；When 比较；Then 明确拒绝，避免 apples-to-oranges。
- Given lower-is-better 指标恶化超过容差；When 比较；Then 该指标与总体 verdict 为 regression。
- Given higher-is-better 的 speedup 提升超过容差且无回归；When 比较；Then verdict 为 improved。
- Given 非法参数或缺失指标；When 解析/比较；Then 在昂贵运行前明确抛错。

## 验证记录

- 定向：session-history compare/bench 与 desktop baseline 共 27/27 通过（先红后绿）。
- 影响面：质量/perf harness 901/901 通过。
- 完整：`bun run check` 通过。
- CLI 端到端：真实 benchmark 输出可读取；同一份报告比较为 stable 且退出 0；构造 incrementalRead 2x 恶化报告为 regression 且退出 1；URL 特殊字符路径、含 `=` 内联路径和 `--report-only` 退出码均有自动化覆盖。
