---
id: TASK-0612
type: task
status: done
priority: P2
owner: apps/desktop
requirement: []
source: upstream-follow-up
related_requirement: [REQ-0008]
related_plan: []
related_tasks: [TASK-0607, TASK-0610]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0612-command-menu-selection-feedback
worktree: 主工作区串行
base_commit: fa02b87a5
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/docs/composable-ui-components.md
  - apps/desktop/DESIGN.md
  - apps/desktop/docs/user-language-ui.md
  - packages/theme-ui/src/overlays/CommandMenuRow.tsx
  - packages/theme-ui/src/overlays/CommandMenuView.tsx
  - apps/desktop/src/renderer/domains/command-menu/hooks/useCommandMenuModel.ts
write_paths:
  - packages/theme-ui/src/overlays/CommandMenuRow.tsx
  - packages/theme-ui/src/overlays/CommandMenuView.tsx
  - packages/theme-ui/src/settings/LauncherSettingsView.tsx
  - apps/desktop/src/renderer/domains/command-menu/components/CommandMenu.tsx
  - apps/desktop/src/renderer/domains/command-menu/components/CommandMenuView.test.tsx
  - apps/desktop/src/renderer/domains/command-menu/hooks/useCommandMenuModel.ts
  - apps/desktop/src/renderer/domains/command-menu/hooks/useCommandMenuModel.test.tsx
  - .github/release-notes/fragments/v0.1.6/task-0612-command-menu-selection-feedback.md
  - project/tasks/TASK-0612-command-menu-selection-feedback.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# 启动器选中底色即时切换

## 合同

- 来源与目标：适配上游 `0ac0ea7b4`；快速连续方向键导航时，启动器选中底色应立即落在当前行，不做行间滑动。
- 输入 → 输出：键盘或鼠标改变 Command Menu 选中项 → 当前行直接绘制选中底；结果重算、悬停与键盘导航均不播放旧指示条位移。
- 做 / 不做：删除只为滑动动画服务的 `suppressSelectionAnimation` 合同和 motion layout 指示条；不改变检索、排序、键盘边界、滚动跟随、可访问语义或启动器其他视觉。
- Given / When / Then：启动器有多行结果；用户连续按方向键或移动指针；选中背景始终只在当前行出现，无滞后回跳，且测试不再依赖动画抑制状态。
- 保留：`aria-selected`、行滚动跟随、键盘到顶/到底停住、快捷键与 settings 预览结构；不新增结构 prop 或 ReactNode region。
- 验证：theme-ui/Desktop 定向测试、影响面、跨包 `test:changed`、完整 `bun run check`；必要时实机检查快速方向键反馈。
- 人工验收：打开启动器快速连续上下移动，选中底色跟随当前行无滑动滞后。

## 交付

- 实际修改与验证：Command Menu 选中底改为当前行直接绘制，删除 `suppressSelectionAnimation` 及 motion layout 指示条；Launcher settings 预览同步移除已无用途的 LayoutGroup。测试补 active marker 唯一性、换行后归属及 motion 滑动回归探针断言。定向 Desktop 37/37、theme-ui 3/3；`test:impact` desktop 101/101 + theme-ui 5/5；`test:changed` 全量通过（desktop 6969 passed、7 skipped）；完整 `bun run check` 通过。macOS 真实 Desktop 验证通过：⌘T 打开启动器，快速方向键/边界/鼠标扫行均即时跟随，aria/marker/active descendant 一致，无 motion layout 残留；查询、Enter 打开选中项、Esc、Launcher 预览正常；Console 0 errors、Network 2040 条请求无失败响应。
- 评审与集成：PR #119 已通过 Ubuntu/macOS/Windows affected tests、quality gate 与 Devin Review；Review 发现已修复后合并进 `xquan`（merge commit `7c99ba540`）。
- 未运行与风险：未做 Windows/Linux 实机验证；变更是纯渲染结构且无平台分支，风险低。
- 发布：未授权。
