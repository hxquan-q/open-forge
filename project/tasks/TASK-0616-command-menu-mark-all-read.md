---
id: TASK-0616
type: task
status: done
priority: P2
owner: apps/desktop
requirement: []
source: upstream-sync
related_requirement: []
related_plan: []
related_tasks: []
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0616-command-menu-mark-all-read
worktree: 主工作区串行
base_commit: d8a203f41
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/DESIGN.md
  - apps/desktop/docs/user-language-ui.md
  - apps/desktop/docs/composable-ui-components.md
  - docs/dev/agent-rules/testing.md
  - docs/dev/agent-rules/delivery.md
  - apps/desktop/src/main/notifications/dock-attention-badge.ts
  - apps/desktop/src/main/notifications/index.ts
  - apps/desktop/src/main/notifications/notification-service.ts
  - apps/desktop/src/preload/api-types/notification.ts
  - apps/desktop/src/preload/apis/notification.ts
  - apps/desktop/src/renderer/domains/command-menu/hooks/useCommandMenuModel.ts
  - apps/desktop/src/renderer/domains/command-menu/components/CommandMenu.tsx
  - packages/theme-ui/src/overlays/CommandMenuView.tsx
  - packages/theme-ui/src/overlays/command-menu-types.ts
write_paths:
  - apps/desktop/src/main/notifications/dock-attention-badge.ts
  - apps/desktop/src/main/notifications/dock-attention-badge.test.ts
  - apps/desktop/src/main/notifications/index.ts
  - apps/desktop/src/main/notifications/notification-service.ts
  - apps/desktop/src/preload/api-types/notification.ts
  - apps/desktop/src/preload/apis/notification.ts
  - apps/desktop/src/renderer/domains/command-menu/hooks/useCommandMenuModel.ts
  - apps/desktop/src/renderer/domains/command-menu/hooks/useCommandMenuModel.test.tsx
  - apps/desktop/src/renderer/domains/command-menu/components/CommandMenu.tsx
  - apps/desktop/src/renderer/domains/command-menu/components/CommandMenuView.test.tsx
  - apps/desktop/src/shared/i18n/locales/zh/common.json
  - apps/desktop/src/shared/i18n/locales/en/common.json
  - packages/theme-ui/src/overlays/CommandMenuView.tsx
  - packages/theme-ui/src/overlays/command-menu-types.ts
  - .github/release-notes/fragments/v0.1.6/task-0616-command-menu-mark-all-read.md
  - project/tasks/TASK-0616-command-menu-mark-all-read.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-02
updated: 2026-12-02
---
<!-- Copyright The Open Forge contributors. -->

# 启动器全部已读

## 合同

- 来源与目标：适配上游 `058495bb3`。跑完未看的会话会留在启动器并计入 Dock 角标，积压后只能逐个点开清理；提供一次清理完成态未读会话的入口。
- 输入 → 输出：启动器存在状态为 `unread` 的 attention 会话 → 左下角「新会话」同组显示「全部已读」；点击后只把这些 `unread` 会话批量移出 attention，Dock 角标和启动器列表同步减少。运行中或等待用户处理的会话不受影响。
- 做 / 不做：复用现有 DockAttentionTracker、notification IPC、attention atom、CommandMenu ButtonGroup；不新增通知类型、持久化、设置项、云端通知已读逻辑或快捷键。
- Given / When / Then：Given 两个完成未读会话和一个等待处理会话；When 用户打开启动器并点击「全部已读」；Then 仅两个完成未读路径发送到主进程批量清除，等待处理路径仍保留，Dock 角标只更新一次。Given 没有完成未读会话；Then 不显示该按钮。
- 保留：现有 Dock 角标会话去重、重启清零、打开单个会话自动已读、Command Menu 键盘导航/新会话按钮和 i18n 合同。
- 验证：先红后绿的 DockAttentionTracker、notification/model/view 组件定向测试，`test:impact`，跨包 `test:changed`，完整 `bun run check`。
- 人工验收：非必需；真实 Dock 角标依赖 macOS 通知事件链，已由主进程 tracker 测试与组件测试分层覆盖。

## 交付

- 实际修改与验证：主进程 attention tracker 增加批量已读 IPC，渲染端仅在存在 `unread` 会话时显示「全部已读」，点击批量清除完成未读会话；运行中/等待处理会话不进入批量集合。DockAttentionTracker/model/view 定向测试 48/48，`test:impact` desktop 6982 passed/7 skipped 且 theme-ui 5/5，跨包 `test:changed`、完整 `bun run check` 通过。Runtime Canary 真实 Desktop E2E：发送首轮后立刻切到 Settings，完成后启动器显示 `Mark all read`；点击后按钮消失，Console 0 errors，Network 无 requestfailed/4xx/5xx。
- 评审与集成：PR #123 已集成 xquan（merge `c7075c2f2`）。Review 首轮发现启动器底部按钮 Enter 被选中项快捷键拦截，复审进一步指出结果行/背景按钮误触风险；已改为结果行移出 Tab 序、仅底部操作按钮保留原生 Enter 激活。合并时 Windows affected unit tests 因仓库 auto-merge 未等待完成而处于 pending；合并后核对 job `143270073178` 已 completed 且各步骤无失败。
- 未运行与风险：未检查真实 macOS Dock 角标像素；批量清除复用 DockAttentionTracker 的同一 render 通知链，已由主进程单测覆盖。首次 Fresh 桌面会出现产品导览 overlay，E2E 需先完成导览，属于验证环境流程而非本功能缺陷。
- 发布：未授权。
