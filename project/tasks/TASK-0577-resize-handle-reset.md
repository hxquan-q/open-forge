---
id: TASK-0577
type: task
status: done
priority: P3
owner: apps/desktop
source: pi-desktop-uiux-reference
related_requirement: [REQ-0002]
execution: serial
branch: task/TASK-0577-resize-handle-reset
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
integration_status: integrated
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# 侧栏拖拽手柄双击恢复默认宽度

## 合同

借鉴 pi-desktop 的面板宽度操作体验：用户拖乱侧栏后需要一个低学习成本恢复路径。现有 ResizeHandle 保持正常拖拽增量合同不变，新增可选 `onReset`；提供 reset 的手柄为避免覆盖层抢走 click/dblclick 目标，小于 4px 的位移只视为点击抖动，超过阈值才进入覆盖层拖拽，并在激活时补齐起点以来的净位移。侧栏双击手柄恢复默认宽度并持久化。未传 `onReset` 的其他面板保持按下即拖拽与小幅微调能力。

## 验收

- Given 侧栏手柄有 `onReset`；When 双击；Then 调用 reset 且不触发拖拽 resize。
- Given 模型当前宽度被改宽；When reset；Then committed/localStorage/DOM 宽度恢复默认值。
- Given 未传 `onReset`；When 双击；Then 不产生额外行为。

## 验证记录

- 定向：SidebarPanel/useSidebarModel/ActivityPanel resize 12/12 通过。
- 影响面：desktop 6924/6924 通过，theme-ui 298/298 与其余相关包套件通过。
- 完整：合入最新 `xquan` 后 `bun run check` 通过。
- macOS Desktop 实机：拖拽 220px→380px、真实双击恢复 220px，panel/dock/localStorage 同步，reload 后保持默认，拖拽后输入框焦点保持，renderer console 0 error。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、影响面与门禁证据已在交付记录中齐备；未运行项均为范围外已知限制或需单独授权的外部流程（非工程完成条件），据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
