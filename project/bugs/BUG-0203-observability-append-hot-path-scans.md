---
id: BUG-0203
type: bug
status: verifying
priority: P2
owner: apps/desktop
requirement:
plan:
source: user-request; local performance inspection
related_requirement: [REQ-0004]
related_plan: []
related_tasks: [TASK-0551]
related_issues: []
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# 本地观测 trace append 热路径每条重复扫描与排序

## 用户流程

- Given：用户运行长时间 Agent 会话，runtime 持续产生本地诊断 trace。
- When：每条 trace 追加到 `LocalAgentObservationRepository`。
- Then：append 热路径应保持近常数/对数级开销，容量与保留语义不变。

## 实际行为

`append()` 每次调用 `prune()`：先线性扫描全部记录做 retention，再无论是否超容量都复制并按 `newestFirst` 排序全部记录。容量为 5000 且持续追加时，稳态每条 append 都执行 O(n log n) 排序与 O(n) 扫描。

## 期望行为

retention 在 checkpoint/query 边界保持完整语义；append 只维护容量索引。容量淘汰顺序仍按 `startedAt` 升序、同时间按 `id` 升序驱逐最旧项，重复 id 更新不产生错误淘汰。

## 最小复现

本地微基准：5000 条容量填满后再 append 2000 条，旧实现 steady append 约 130ms（Mac 本机，2026-11-30）。该数字只作性能基线，不作为稳定性测试阈值。

## 根因证据

`apps/desktop/src/main/agent-observability/local-observation-repository.ts` 的 `append()` 每次调用 `prune()`；`prune()` 内 retention 线性扫描并执行 `[...records].sort(newestFirst)`，没有容量未满短路或索引结构。

## 回归测试

容量淘汰顺序、同 timestamp tie、重复 id 更新、retention 查询边界、既有持久化/恢复/字节上限行为保持不变；性能以同机前后微基准记录。

## 修复与验证

- 修复：TASK-0551 以最旧记录懒堆索引替代 append 稳态全量扫描/排序；retention 仍在 checkpoint/query 边界完整执行，容量淘汰顺序保持不变。
- 测试：定向 12/12；`test:impact` direct 12/12、related 369/369；`bun run check` 全绿。
- 性能：同机微基准容量 5000 满载后再 append 2000 条，从约 130ms 降至约 2.1ms。
- 未运行及原因：未运行实机 Desktop/UI 验证，本切片无界面变化。
