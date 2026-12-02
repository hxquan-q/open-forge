---
id: TASK-0617
type: task
status: done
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
  - apps/desktop/src/shared/i18n/locales/zh/common.json
  - apps/desktop/src/shared/i18n/locales/en/common.json
  - .github/release-notes/fragments/v0.1.6/task-0617-command-menu-trigger-count.md
  - project/tasks/TASK-0617-command-menu-trigger-count.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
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

- 实际修改与验证：新增 `trigger-indicator.ts` 同源状态聚合与 `9+` 格式化；侧栏启动器按钮读取 running/waiting/attention atoms，在图标右上角渲染去重数量角标并扩展 title/aria 状态提示。先红后绿：纯函数 8/8、组件 3/3；定向共 11/11 通过。`test:impact`：direct 11/11、related 91/91 通过。`test:changed` 首轮 desktop 全量仅既有 `cloud-boundary` 5 秒超时（其余 6994/6994 通过），该用例单独重跑通过，随后 desktop 全量 6995/6995、7 skipped 通过；其他受影响包首轮均通过。完整 `bun run check` 通过。
- Runtime Canary Desktop E2E：Fresh 隔离实例选择 Runtime Canary 项目与 deterministic provider，真实 UI 发送 `Call ask_user_question for the Desktop process canary.`；侧栏入口出现 unread 角标 `1`，title/aria 为 `Search (⌘ T) · Just finished`。点击入口成功打开启动器并显示同一会话/状态；点击 `Mark all read` 后角标消失。操作期间 Console 0 errors、无 pageerror、无 requestfailed、无 4xx/5xx；临时实例已停止。
- 评审与集成：PR #125 已集成 xquan（merge `7376eeeb3`）。Review 发现角标数量位于 `aria-hidden` 视觉层、读屏无法得知具体会话数；已补充本地化数量摘要与组件断言，最终 CI 全绿、Review 无阻断。
- 未运行与风险：未做长时间多场内存/性能测量；本次仅同源读取既有 atoms 并按数量渲染，无新增持久化或后台工作。`test:changed` 首轮存在并发下 `cloud-boundary` 超时噪声，已通过单测与 desktop 全量重跑确认非本切片回归。
- 发布：未授权。
