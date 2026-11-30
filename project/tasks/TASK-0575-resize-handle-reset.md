---
id: TASK-0575
type: task
status: in_progress
priority: P3
owner: apps/desktop
source: pi-desktop-uiux-reference
related_requirement: [REQ-0002]
execution: serial
branch: task/TASK-0575-resize-handle-reset
worktree: 主工作区串行
base_commit: 0d83465a29a19e61a01615a6f1b02b3bb13c98dd
read_paths:
  - packages/theme-ui/src/layout/ResizeHandle.tsx
  - packages/theme-ui/src/sidebar/SidebarPanel.tsx
  - packages/theme-ui/src/sidebar/DefaultSidebar.tsx
  - packages/theme-sdk/src/sidebar/types.ts
  - apps/desktop/src/renderer/domains/project/components/sidebar/useSidebarModel.ts
write_paths:
  - packages/theme-ui/src/layout/ResizeHandle.tsx
  - packages/theme-ui/src/sidebar/SidebarPanel.tsx
  - packages/theme-ui/src/sidebar/DefaultSidebar.tsx
  - packages/theme-sdk/src/sidebar/types.ts
  - apps/desktop/src/renderer/domains/project/components/sidebar/useSidebarModel.ts
  - apps/desktop/src/renderer/domains/project/components/sidebar/SidebarPanelWidth.test.tsx
  - apps/desktop/src/renderer/domains/project/components/sidebar/useSidebarModel.workspace-view.test.tsx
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

# 侧栏拖拽手柄双击恢复默认宽度

## 合同

借鉴 pi-desktop 的面板宽度操作体验：用户拖乱侧栏后需要一个低学习成本恢复路径。现有 ResizeHandle 保持拖拽增量合同不变，新增可选 `onReset`；侧栏双击手柄恢复默认宽度并持久化。未传 `onReset` 的其他面板行为不变。

## 验收

- Given 侧栏手柄有 `onReset`；When 双击；Then 调用 reset 且不触发拖拽 resize。
- Given 模型当前宽度被改宽；When reset；Then committed/localStorage/DOM 宽度恢复默认值。
- Given 未传 `onReset`；When 双击；Then 不产生额外行为。
