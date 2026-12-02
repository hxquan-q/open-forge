---
id: TASK-0615
type: task
status: verifying
priority: P2
owner: apps/desktop
requirement: []
source: user-feedback
related_requirement: []
related_plan: []
related_tasks: []
related_issues: [ISSUE-0020]
related_bugs: [BUG-0094]
execution: serial
branch: task/TASK-0615-browser-view-idle-eviction
worktree: 主工作区串行
base_commit: 436e0b9c7
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - docs/dev/agent-rules/engineering.md
  - docs/dev/agent-rules/testing.md
  - docs/dev/agent-rules/collaboration.md
  - docs/dev/agent-rules/delivery.md
  - project/issues/ISSUE-0020-desktop-memory-usage-baseline.md
  - apps/desktop/src/main/browser-automation/browser-view-host.ts
  - apps/desktop/src/main/browser-automation/browser-view-host.test.ts
  - apps/desktop/src/main/browser-automation/webview-session-controller.ts
write_paths:
  - apps/desktop/src/main/browser-automation/browser-view-host.ts
  - apps/desktop/src/main/browser-automation/browser-view-host.test.ts
  - apps/desktop/src/main/browser-automation/webview-session-controller.ts
  - apps/desktop/src/main/browser-automation/webview-session-controller.test.ts
  - .github/release-notes/fragments/v0.1.6/task-0615-browser-view-idle-eviction.md
  - project/tasks/TASK-0615-browser-view-idle-eviction.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-02
updated: 2026-12-02
---
<!-- Copyright The Open Forge contributors. -->

# 内置浏览器闲置视图自动休眠

## 合同

- 来源与目标：回应用户提供的本地 AI 客户端瘦身思路。Open Forge 已有按数量上限驱逐 detached browser view 的基础，但闲置 view 不到上限时会无限保活；在现有可逆恢复合同上增加时间维度休眠。
- 输入 → 输出：内置浏览器页签切走且 detached 超过闲置阈值 → 主进程销毁对应 WebContentsView 渲染进程；用户重新打开该工作空间浏览器 → renderer 仍用记忆中的 URL 重新 attach/load，浏览地址不丢。
- 做 / 不做：只处理主进程内置浏览器 WebContentsView 的闲置回收；不改变活动页签、attached view、URL 记忆、会话登录 partition、缓存策略或 Canvas HTML 沙箱；不新增设置项和用户可见 UI。
- Given / When / Then：Given 一个工作区浏览器已 attach 后切走；When 闲置时间达到阈值；Then view contents 被 close，`getState` 返回 null。Given 被回收的工作区；When 重新 attach 且 renderer 携带 URL；Then 创建新 view 并加载该 URL。Given detached view 仍有 agent browser_tab 活动；When 到达阈值；Then 不销毁并把闲置计时从本次观察点重新计算。
- 保留：数量上限 3 的 LRU 驱逐、attached 永不驱逐、picker/快捷键/DOM sentinel 接线、window.open 原地导航策略和事件状态投影。
- 验证：browser-view-host 定向测试（闲置销毁、未闲置保留、agent 活动保护、重建恢复）、webview-session-controller 定向测试、`test:impact`、跨包 `test:changed`、完整 `bun run check`。
- 人工验收：非本任务必需；低层 fake 已覆盖生命周期，真实 RAM 对照列入未运行风险。

## 交付

- 实际修改与验证：detached browser view 新增 5 分钟闲置休眠；agent browser_tab 活跃或最近活动会顺延计时；重新 attach 仍按 renderer 携带 URL 重建。先红后绿覆盖闲置销毁、未到期保留、活动中保护、已完成活动顺延、LRU 重建恢复；定向 34/34，`test:impact` 42 files/398 tests，`test:changed` desktop 6974 passed/7 skipped，完整 `bun run check` 通过。
- 评审与集成：等待 PR CI 与 Review。
- 未运行与风险：未等待真实 Desktop 5 分钟做进程/RAM 对照；该行为复用既有 LRU 驱逐的 URL 重建合同，但页内未提交表单/滚动状态仍不保留，与既有数量驱逐一致。
- 发布：未授权。
