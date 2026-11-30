---
id: TASK-0583
type: task
status: in_progress
priority: P2
owner: scripts/perf
requirement: []
source: rust-anything-harness-methodology
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0448, TASK-0582]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0583-desktop-baseline-hidden-paint
worktree: 主工作区串行
base_commit: 470e2456b
read_paths:
  - AGENTS.md
  - scripts/perf/desktop-baseline.mjs
  - scripts/perf/baseline-stats.mjs
  - apps/desktop/src/main/app-lifecycle.ts
  - apps/desktop/src/main/main.ts
  - apps/desktop/src/renderer/main.tsx
write_paths:
  - scripts/perf/desktop-baseline.mjs
  - scripts/perf/baseline-stats.mjs
  - scripts/perf/baseline-stats.test.mjs
  - scripts/perf/desktop-baseline.test.mjs
  - scripts/perf/desktop-resource-compare.mjs
  - scripts/perf/desktop-resource-compare.test.mjs
  - scripts/perf/README.md
  - project/tasks/TASK-0583-desktop-baseline-hidden-paint.md
  - project/tasks/README.md
  - .github/release-notes/fragments/v0.1.6/task-0583-desktop-baseline-hidden-paint.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Desktop baseline 隐藏窗口绘制信号识别

## 合同

- 来源与目标：真实 macOS baseline 未出现 `renderer content/boot frame visible`，全部退化为 `first-renderer-process`，并且每轮可能等满 startup timeout；本切片恢复日志标记就绪信号，提升启动测量准确性与 harness 速度。
- 输入 → 输出：隔离 Desktop 以隐藏窗口启动时产生的 app-lifecycle 日志 → baseline 能区分真实 painted、hidden-skipped、timeout，并在 hidden-skipped 时用准确的日志方法结束启动等待；日志信号缺失时在 renderer fallback 后最多再等 12 秒，而不是完整 startup timeout。
- 做 / 不做：只修 performance harness 对既有日志信号的识别与文档/测试；不改变 Desktop 用户可见启动行为，不放宽进程清理或环境一致性校验。
- Given / When / Then：renderer 因窗口隐藏报告 boot/content skipped-hidden → baseline 将其作为对应启动方法记录并停止等待；真实 painted 仍优先；缺信号时保留 first-renderer-process fallback 与 timeout 错误。
- 保留：`desktop-resource-compare` 的跨报告启动方法一致性校验继续防止不同测量口径混比。
- 验证：先补失败测试再实现；运行 scripts/perf 定向、影响面、完整 `bun run check`，并用真实 macOS dev-dist Desktop baseline 验证等待耗时与进程清理；若当前 dev-dist renderer 加载本身异常，则只记录为暴露的后续运行时问题。

## 交付

- 实际修改与验证：新增 hidden-skipped content/boot 启动日志识别；renderer fallback 出现后日志标记等待收敛为默认 12 秒并可配置。定向 baseline-stats/desktop-baseline 59/59 通过；影响面 949/949 通过；完整 `bun run check` 通过。真实 macOS dev-dist baseline（3 runs、sessions=0、startup timeout 20s）初版 5s 宽限 41 秒完成；评审后默认 12s 宽限复测 61 秒完成，leftoverProcessCount 全 0；当前 dev-dist 未产生任何 renderer paint/startup 日志，startupMethods 仍为 first-renderer-process，说明另存在 renderer 加载/埋点运行时问题，未在本 harness 切片中掩盖；`fallbackLogGraceMs` 已写入报告参数并参与资源趋势比较的环境一致性校验（旧报告按不设宽限归一比较）。
- 发布：未授权。
