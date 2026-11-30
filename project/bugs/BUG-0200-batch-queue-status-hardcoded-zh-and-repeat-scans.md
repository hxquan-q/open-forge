---
id: BUG-0200
type: bug
status: verifying
priority: P2
owner: apps/desktop
requirement:
plan:
source: user-request; source inspection
related_requirement: []
related_plan: []
related_tasks: [TASK-0548]
related_issues: []
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# 批量队列状态面板硬编码中文且统计重复扫描任务列表

## 用户流程

- Given：用户打开批量项目详情或活动面板的批量进度页签，界面语言为 English。
- When：批量队列状态面板渲染任务状态、操作按钮、确认框与空态文案。
- Then：所有用户可见文案应来自 `batch-tasks` i18n catalog，并随界面语言切换。

## 实际行为

`useBatchQueueStatusModel.ts` 在模块与 hook 内直接硬编码中文状态、按钮、确认框、空态与相对时间文案；英文界面仍显示中文。同一 render 还用多次 `tasks.filter(...)` 分别计算 completed/running/failed/neverExecuted，任务数增长时重复扫描同一数组。

## 期望行为

复用批量任务域已有的 `batch-tasks` i18n 文案与 `batchTaskListData.ts` 状态/时间映射；统计在一次遍历中完成，行为与现有批量任务列表一致。

## 环境与失败证据

- 仓库 `xquan@839b5a6af`（2026-11-30 源码检查）。
- 证据文件：`apps/desktop/src/renderer/domains/project/hooks/useBatchQueueStatusModel.ts` 的 `statusLabel`、`relativeTime`、`labels` 与三处确认对话框均直接包含中文；同文件连续调用 `tasks.filter` 五次统计。
- 可失败回归：在 `en` 语言下渲染/构造模型，状态与操作文案不应出现中文；该断言在旧实现失败。

## 最小复现

1. 将界面语言切到 English。
2. 打开含批量任务的项目详情或批量进度页签。
3. 查看状态、按钮、空态或触发开始/停止/重试确认框。

## 影响

英文界面出现混合语言，用户难以预测批量执行、停止、重置等高风险操作后果；大任务列表下状态面板做重复线性扫描，增加无必要渲染成本。

## 根因证据

批量队列面板是早期独立实现，未接入后续批量任务域已经建立的 `batch-tasks` catalog、`statusLabel` 与 `relativeTime` 共享映射；统计逻辑沿任务数组逐项重复过滤。

## 回归测试

`useBatchQueueStatusModel` 组件/hook 测试：英文与中文标签、确认框文案、状态映射和统计结果；大列表统计逻辑保持同一输出。

## 修复与验证

- 修复：TASK-0548 已接入共享 i18n/状态映射/单遍统计，并收口 destructive/amber 与 aria。
- 测试：hook 定向 4/4、view 定向 2/2；`test:impact` desktop direct 4/4、related 163/163，theme-ui direct/related 各 2/2。
- 检查：`bun run check` 全绿。
- 未运行及原因：未运行实机 `verify:ui:*`，本切片未获明确实机授权；待 PR/CI 与用户验收。
