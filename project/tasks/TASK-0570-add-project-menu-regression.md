---
id: TASK-0570
type: task
status: verifying
priority: P3
owner: apps/desktop
source: PR-63-review-followup
execution: serial
branch: task/TASK-0570-add-project-menu-regression
worktree: 主工作区串行
base_commit: 9ef467f28
read_paths:
  - apps/desktop/src/renderer/domains/project/components/sidebar/add-project/AddProjectMenuPopover.tsx
  - apps/desktop/src/renderer/domains/project/components/sidebar/add-project/useAddProjectMenuModel.ts
write_paths:
  - apps/desktop/src/renderer/domains/project/components/sidebar/add-project/AddProjectMenuPopover.test.tsx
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

# 添加项目菜单项文案回归覆盖

## 合同

PR63 评审指出：入口按钮改为“添加项目”后，打开菜单内的“新建项目”不能丢失。补真实 i18n 渲染回归，防止后续只覆盖触发器文案。

## 验收

- Given 菜单打开；When 渲染中文界面；Then 菜单内显示“新建项目”。
- Given 英文界面；When 菜单打开；Then 菜单内显示“New Project”。

## 验证记录

- 定向：AddProjectMenuPopover/Trigger 2 个文件 4/4 通过。
- 影响面：desktop 相关 13 个文件 80/80 通过。
- 完整：`bun run check` 通过。
