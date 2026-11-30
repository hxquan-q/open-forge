---
id: TASK-0579
type: task
status: verifying
priority: P2
owner: scripts/perf
source: rust-anything-harness-methodology
related_requirement: [REQ-0002]
execution: serial
branch: task/TASK-0579-markdown-render-trend
worktree: 主工作区串行
base_commit: 9ef3158df
read_paths:
  - apps/desktop/scripts/markdown-render.bench.mjs
  - apps/desktop/scripts/markdown-bench-report.mjs
  - scripts/perf/session-history-compare.mjs
  - scripts/perf/README.md
write_paths:
  - scripts/perf/
  - project/tasks/
  - .github/release-notes/
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Markdown 渲染基准趋势比较

## 合同

延续 rust-anything 的机器可读 verdict 方法：Markdown benchmark 已输出 oracle 通过的生产 profiling 报告，但单独一次报告的 `reactRenderMs` / `p95CommitMs` 仍需要人工判断趋势。新增独立比较 CLI，读取两份报告，在校验 oracle、运行模式、浏览器通道、场景集合与负载尺寸一致后，按方向与容差评估关键指标并输出机器可读 verdict；回归默认非零退出。为避免复制 session-history 比较逻辑，只提取当前两个消费者共同需要的参数解析、报告读写与方向化指标评估 helper；不实现无消费者的通用 benchmark 框架。

## 验收

- Given 两份报告场景、sourceCharacters、updates、mode 或 browserChannel 不一致；When 比较；Then 明确拒绝。
- Given oracle 未通过或 correctness 证据缺失；When 比较；Then 在性能数字前明确拒绝。
- Given prose/table/code 任一 lower-is-better 指标恶化超过容差；When 比较；Then 对应场景和总体 verdict 为 regression。
- Given 指标变化在容差内；When 使用 `--report-only`；Then 输出报告但退出 0。

## 验证记录

- 定向：scripts/perf 相关 5 个测试文件 79/79 通过（markdown compare 先红后绿）。
- 影响面：质量/perf harness 913/913 通过。
- 完整：`bun run check` 通过。
- VM 端到端：真实 Markdown benchmark 在系统 Chrome 158 生产 profiling 模式跑通且 oracle 通过；同一份报告比较为 stable 且退出 0；构造 table reactRenderMs 2x 恶化报告为 regression 且退出 1；`--report-only` 退出 0；同一代码三次真实报告两两比较均为 stable，构造 2x 回归仍可识别。
