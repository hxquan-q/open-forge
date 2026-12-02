---
id: TASK-0613
type: task
status: done
priority: P3
owner: packages/ui
requirement: []
source: upstream-follow-up
related_requirement: [REQ-0008]
related_plan: []
related_tasks: [TASK-0612]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0613-button-group-visual-feedback
worktree: 主工作区串行
base_commit: d306bc76e
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/DESIGN.md
  - apps/desktop/docs/composable-ui-components.md
  - packages/ui/README.md
  - packages/ui/src/button-group.tsx
  - packages/ui/src/button-group.test.tsx
write_paths:
  - packages/ui/src/button-group.tsx
  - packages/ui/src/button-group.test.tsx
  - .github/release-notes/fragments/v0.1.6/task-0613-button-group-visual-feedback.md
  - project/tasks/TASK-0613-button-group-visual-feedback.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-02
updated: 2026-12-02
---
<!-- Copyright The Open Forge contributors. -->

# 按钮组悬停分隔线与玻璃高光反馈

## 合同

- 来源与目标：适配上游 `c965e901a` 与 `a470f2aa2`；深色玻璃按钮组边缘高光更柔和，按钮悬停时其两侧分隔线随悬停底色隐藏。
- 输入 → 输出：渲染 `ButtonGroup` 并悬停任一按钮 → 深色玻璃高光使用更低透明度；该按钮左线与右邻按钮左线隐藏，视觉边界不再与底色粘连。
- 做 / 不做：只调整既有视觉 token 与交互态类名，并补结构类断言；不改变组件 API、布局尺寸、键盘/焦点、active 语义、badge、blur/shape/variant 或其他调用方。
- Given / When / Then：按钮组至少两项；鼠标悬停其中一项；该项自身 `:hover` 与相邻兄弟选择器对应的分隔线隐藏类存在，深色玻璃阴影 token 与上游一致。
- 保留：ButtonGroup 作为上游移植原语的公开合同、DOM 结构、可访问语义和设计例外登记；不新增结构 prop、ReactNode region 或依赖。
- 验证：packages/ui 定向测试、影响面、跨包 `test:changed`、完整 `bun run check`；必要时用类名合同确认深浅色 token。
- 人工验收：深色主题下查看悬浮工具条，玻璃边缘更柔和；鼠标扫过按钮时两侧细线随悬停消失。

## 交付

- 实际修改与验证：ButtonGroup 深色 glass 高光调整为上游 `0.12/0.05/0.03`；悬停项自身及右邻分隔线新增 opacity 隐藏类。测试补 hover 分隔线结构断言。packages/ui 定向 6/6；`test:impact` desktop/theme-ui 等受影响包全通过；跨包 `test:changed` 通过；完整 `bun run check` 通过。macOS 真实 Desktop 验收通过：⌘T Command Menu 底部 Open/Close ButtonGroup 正常渲染，rest `Close::before` 为 `display:block;opacity:1`，真实 hover Open 时自身与右邻 opacity 为 0、hover Close 时自身可见分隔线 opacity 为 0，移开恢复 1；computed box-shadow 确认为目标三层高光；Console 0 errors（7 warnings），Network 1544 条请求无非 200/304。
- 评审与集成：PR #120 已通过 Ubuntu/macOS/Windows affected tests、quality gate、packaging contract 与 Devin Review；Review 触屏介质问题已修复后合并进 `xquan`（merge commit `a8ac36985`）。
- 未运行与风险：未做 Windows/Linux 实机验证；变更仅共享 CSS 类与阴影 token，无平台分支。
- 发布：未授权。
