---
id: TASK-0586
type: task
status: done
priority: P1
owner: apps/desktop
requirement: []
source: user-request
related_requirement: []
related_plan: []
related_tasks: []
related_issues: []
related_bugs: [BUG-0220]
execution: serial
branch: task/TASK-0586-desktop-memory-mode-layout
worktree: unassigned（主工作区串行）
base_commit: 9dd869c80
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/DESIGN.md
  - apps/desktop/docs/user-language-ui.md
  - apps/desktop/docs/composable-ui-components.md
  - apps/desktop/docs/ui-review.md
  - apps/desktop/src/renderer/domains/memory
  - apps/desktop/src/renderer/root-layout/RootLayoutView.tsx
  - packages/theme-ui/src/scheduler/MemoryPageView.tsx
  - packages/theme-ui/src/layout/SplitDetailLayout.tsx
  - packages/theme-ui/src/layout/MainContentFrame.tsx
write_paths:
  - packages/theme-ui/src/scheduler/MemoryPageView.tsx
  - packages/theme-ui/src/scheduler/MemoryPageView.test.tsx
  - .github/release-notes/fragments/v0.1.6/
  - project/tasks/TASK-0586-desktop-memory-mode-layout.md
  - project/tasks/README.md
  - project/bugs/BUG-0220-desktop-memory-mode-controls-unclickable.md
  - project/bugs/README.md
exclusive_paths:
  - packages/theme-ui/src/scheduler/MemoryPageView.tsx
  - packages/theme-ui/src/scheduler/MemoryPageView.test.tsx
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# Desktop 记忆模式控件不可点击布局修复

## 合同

- 来源与目标：BUG-0220 / Fresh Desktop 走查发现 `/memory` 的 Memory mode 分段控件可见但点击被内容区遮挡，Playwright 点击超时；根因是 `MemoryPageView` 根节点在 `MainContentFrame` 的行向 flex 内容区中没有占满宽度，计算宽度为 0。
- 输入 → 输出：路由内容区渲染 `MemoryPageView` → 根节点占满可用宽度，模式/范围分段与搜索控件恢复可点击。
- 做 / 不做：只修 `MemoryPageView` 根节点宽度合同并补主题包组件回归；不改记忆策略、IPC、列表/详情数据流，不改其他页面布局。
- Given / When / Then：Fresh Desktop 打开 `/memory` → 点击 Off / Explicit only / Automatic → 对应模式按钮可点击并更新 `aria-pressed`，不再出现 pointer-events 拦截。
- 保留：`SplitDetailLayout` 详情分屏、`SegmentedControl` 动画与 `modeBusy` 行为不变；无详情时保持居中 `max-w-3xl` 列宽。
- 验证：新增 `MemoryPageView` 组件回归（根节点填充内容区）、主题包定向 vitest、`bun run test:impact`、`bun run check:quick`、代码完成后 `bun run check`；沿用已授权 Fresh `verify:ui` 复验 `/memory` 点击。
- 人工验收：工程验证通过；UI 复验确认模式按钮可点且状态切换。

## 交付

- 实际修改与验证：`MemoryPageView` 根节点补 `min-w-0 flex-1`；新增 `MemoryPageView.test.tsx` 断言页面根节点填充内容区。验证：修复前定向 vitest 失败（缺 `flex-1`），修复后 1/1 通过；`bun run test:impact -- packages/theme-ui/src/scheduler/MemoryPageView.tsx packages/theme-ui/src/scheduler/MemoryPageView.test.tsx` direct/related 各 1/1 通过；Fresh `verify:ui` `/memory` 点击 Explicit only/Off 成功，`aria-pressed` 切换，pageErrors/consoleErrors 为空；`bun run check` 通过；`bun run test:unit` 通过（6928 passed / 8 skipped）。
- 评审与集成：已按 ui-review 复核任务路径（模式切换是页头主任务，控件必须可达）；自审通过，CI/Review 以 PR 为准。
- 编号与索引验证：`TASK-0586`/`BUG-0220` 接续 origin/xquan 最高 TASK-0584/BUG-0218（TASK-0585/BUG-0219 已由 PR #83 占用但未合入）；`node scripts/quality/check-project-indexes.mjs` 与 `bun run check:quick -- <本次文件>` 通过。
- 未运行与风险：未跑 packaged/Electron 全量重建；风险低，仅根节点 flex 合同变化。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、impact、完整 `bun run check` 及 Fresh `verify:ui` 复验通过证据已在交付记录中齐备，据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
