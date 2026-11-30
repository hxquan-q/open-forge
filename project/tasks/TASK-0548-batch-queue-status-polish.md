---
id: TASK-0548
type: task
status: verifying
priority: P2
owner: apps/desktop + packages/theme-ui
requirement:
source: user-request; BUG-0200
related_requirement: []
related_plan: []
related_tasks: []
related_issues: []
related_bugs: [BUG-0200]
execution: parallel
branch: task/TASK-0548-batch-queue-review-followup-2
worktree: ../open-forge-pr30
base_commit: 839b5a6af
read_paths:
  - apps/desktop/src/renderer/domains/project/hooks/useBatchQueueStatusModel.ts
  - apps/desktop/src/renderer/shared/lib/batch-task-list.ts
  - apps/desktop/src/shared/i18n/locales/zh/batch-tasks.json
  - apps/desktop/src/shared/i18n/locales/en/batch-tasks.json
  - packages/theme-ui/src/project/BatchQueueStatusView.tsx
write_paths:
  - apps/desktop/src/renderer/domains/project/hooks/useBatchQueueStatusModel.ts
  - apps/desktop/src/renderer/domains/project/hooks/useBatchQueueStatusModel.test.tsx
  - apps/desktop/src/renderer/domains/project/components/BatchQueueStatus.tsx
  - apps/desktop/src/renderer/domains/batch-tasks/hooks/
  - apps/desktop/src/renderer/shared/lib/batch-task-list.ts
  - apps/desktop/src/shared/i18n/locales/zh/batch-tasks.json
  - apps/desktop/src/shared/i18n/locales/en/batch-tasks.json
  - packages/theme-ui/src/project/BatchQueueStatusView.tsx
  - packages/theme-ui/src/project/BatchQueueStatusView.test.tsx
  - project/bugs/BUG-0200-batch-queue-status-hardcoded-zh-and-repeat-scans.md
  - project/tasks/TASK-0548-batch-queue-status-polish.md
  - project/bugs/README.md
  - project/tasks/README.md
  - .github/release-notes/fragments/v0.1.5/
  - .github/release-notes/v0.1.5.md
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391, TASK-0556, TASK-0557, TASK-0558]
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# 批量队列状态面板本地化、单遍统计与视觉 token 收口

## 合同

- 来源与目标：用户要求继续优化前后端 UI/UX、功能与性能；本切片修复 BUG-0200。批量项目详情/活动面板中的队列状态面板在英文界面混出中文，且每次渲染重复过滤同一任务数组。
- 输入 → 输出：现有 `useBatchQueueStatusModel` 与 `BatchQueueStatusView` → 所有用户可见文案走 `batch-tasks` catalog；状态/时间映射复用批量任务域共享工具；计数一次遍历完成；失败/等待状态视觉改用 `destructive`/`amber` 语义 token。
- 做 / 不做：
  - 做：连接组件订阅 `batch-tasks` catalog 并传入模型；`statusLabel`/`relativeTime`/`computeCounts` 映射沉入 shared；补充缺失 queue 文案 key；任务计数单遍聚合；视图语义色与清除搜索按钮 aria 收口；补组件/hook 测试。
  - 不做：不重写批量任务业务编排，不改变开始/停止/重置/重试语义，不把该面板迁到新布局，不做实机 `verify:ui:*`。
- Given / When / Then：
  - Given 界面语言为 English；When 打开批量队列状态面板；Then 状态、按钮、空态、确认框不显示硬编码中文。
  - Given 任务列表含 running/completed/failed/pending/paused；When 面板渲染；Then 计数、进度和状态文案与现有批量任务映射一致。
  - Given 大任务列表；When 统计渲染；Then 计数逻辑只遍历任务数组一次，不再按状态分别 filter。
- 保留：批量执行、暂停、重试、停止、重置与跳转会话的既有语义；`batch-tasks` 现有公共 catalog 结构；旧数据格式不变。
- 验证：新增 hook/view 定向测试；`bun run test:impact -- <changed files>`；完成后 `bun run check`。
- 人工验收：英文界面打开批量项目详情/活动面板批量进度，文案不混中文；失败为 destructive token、等待为 amber token。实机验证未获明确授权，不作为工程完成条件。

## 交付

- 实际修改与验证：队列连接组件订阅 `batch-tasks` catalog 并传入模型；`statusLabel`/`relativeTime`/`computeCounts` 迁入 shared，状态文案按分支惰性查译；新增 `queue.title`/`queue.progressTitle`；失败/等待视觉改用 `destructive`/`amber` token，清除搜索补 `aria-label`；`paused` 视图输入保持可选兼容；新增 hook/view、语言切换和仅暂停启动确认测试。已运行：hook 定向 7/7、view 定向 3/3、`bun run test:impact -- <changed files>`（desktop direct 6/6、related 165/165；theme-ui related 2/2）、`bun run test:changed --base origin/xquan`（presets/git 109/109、externals/kanban 102/102、theme-ui 298/298、themes/xianxia 1/1、desktop 6899/6899）、`bun run check` 全绿。
- 评审与集成：初版已合并；Devin Review 6 项发现已在本后续分支修复并完成 triage。已自审 diff，未发现越权写入、密钥、语义回归或未走 i18n 的新增文案；待后续 PR 与 CI 复核。
- 未运行与风险：未运行实机 `verify:ui:*`（本切片未获明确实机授权）；文案以 catalog/组件测试验证，视觉 token 以静态组件测试验证。
- 发布：未授权发布；发布说明 fragment 已随本切片更新并重新汇编。
