---
id: TASK-0617
type: task
status: in_progress
priority: P2
owner: apps/desktop
requirement: []
source: upstream-sync
related_requirement: []
related_plan: []
related_tasks: [TASK-0616]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0617-command-menu-trigger-count
worktree: 主工作区串行
base_commit: 203febfc1
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/DESIGN.md
  - apps/desktop/docs/user-language-ui.md
  - apps/desktop/docs/composable-ui-components.md
  - docs/dev/agent-rules/testing.md
  - docs/dev/agent-rules/delivery.md
  - apps/desktop/src/renderer/domains/project/components/sidebar/SidebarCommandMenuTrigger.tsx
  - apps/desktop/src/renderer/domains/command-menu/lib/sources.ts
  - apps/desktop/src/renderer/shared/store/attention-sessions-atoms.ts
  - apps/desktop/src/renderer/shared/store/pending-interactions-atoms.ts
  - apps/desktop/src/renderer/shared/store/running-sessions-atoms.ts
write_paths:
  - apps/desktop/src/renderer/domains/command-menu/lib/trigger-indicator.ts
  - apps/desktop/src/renderer/domains/command-menu/lib/trigger-indicator.test.ts
  - apps/desktop/src/renderer/domains/project/components/sidebar/SidebarCommandMenuTrigger.tsx
  - apps/desktop/src/renderer/domains/project/components/sidebar/SidebarCommandMenuTrigger.test.tsx
  - .github/release-notes/fragments/v0.1.6/task-0617-command-menu-trigger-count.md
  - project/tasks/TASK-0617-command-menu-trigger-count.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-02
updated: 2026-12-02
---
<!-- Copyright The Open Forge contributors. -->

# 启动器入口进行中会话数角标

## 合同

- 来源与目标：适配上游 `e1b7a1ea2` 与 `7266b3513` 的最终形态。侧栏启动器入口目前不提示是否有会话在跑、等待处理或刚完成；用户只能打开面板后才知道。给入口增加按路径去重的进行中会话数角标。
- 输入 → 输出：running / waiting / attention 三类会话路径 → 启动器图标右上角显示去重后的数量，超过 9 显示 `9+`；颜色按 等待处理 > 刚完成未看 > 运行中 选择最高优先级。
- 做 / 不做：复用现有 atoms、Command Menu `resolveSessionStatus` 同源的 waiting/running/unread 判定和 i18n 状态文案；不新增通知类型、持久化、设置项、Dock 角标逻辑或快捷键。
- Given / When / Then：Given 两个运行中、一个刚完成未看；When 侧栏渲染；Then 角标显示 3 且为 unread 色调。Given 同一路径同时处于 running/attention/waiting；Then 只计数一次且为 waiting。Given 没有三类活动；Then 不显示角标。
- 保留：启动器按钮原有点击打开面板、快捷键 title、图标尺寸和窄侧栏布局。
- 验证：先红后绿 trigger-indicator 纯函数测试、SidebarCommandMenuTrigger 组件测试，`test:impact`，跨包 `test:changed`，完整 `bun run check`。
- 人工验收：Runtime Canary 或真实 Desktop 中制造完成未读会话，确认入口数字、色调和点击行为，Console/Network 无错误。

## 交付

- 实际修改与验证：待实施。
- 评审与集成：等待 PR CI 与 Review。
- 未运行与风险：待记录。
- 发布：未授权。
