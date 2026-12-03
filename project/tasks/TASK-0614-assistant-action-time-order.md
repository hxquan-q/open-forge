---
id: TASK-0614
type: task
status: done
priority: P3
owner: apps/desktop
requirement: []
source: upstream-follow-up
related_requirement: [REQ-0008]
related_plan: []
related_tasks: [TASK-0613]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0614-assistant-action-time-order
worktree: 主工作区串行
base_commit: 396799e83
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/DESIGN.md
  - apps/desktop/docs/composable-ui-components.md
  - apps/desktop/src/renderer/domains/conversation/components/message-list/AssistantMessage.tsx
write_paths:
  - apps/desktop/src/renderer/domains/conversation/components/message-list/AssistantMessage.tsx
  - apps/desktop/src/renderer/domains/conversation/components/message-list/AssistantMessage.waiting.test.tsx
  - apps/desktop/src/renderer/domains/conversation/components/message-list/AssistantMessage.action-order.test.tsx
  - .github/release-notes/fragments/v0.1.6/task-0614-assistant-action-time-order.md
  - project/tasks/TASK-0614-assistant-action-time-order.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-02
updated: 2026-12-02
---
<!-- Copyright The Open Forge contributors. -->

# 回复操作行时间位置修正

## 合同

- 来源与目标：适配上游 `0a85f4a8d`；回复底部操作行先放复制、用量，再放相对时间，避免时间夹在两个按钮之间被误读为按钮组的一部分。
- 输入 → 输出：已完成 Assistant 消息同时有结论、用量和时间 → DOM 顺序为 copy、usage、time；无用量时 copy 后仍可跟 time。
- 做 / 不做：只调整现有三个节点的顺序并补顺序回归测试；不改变文本、样式、token、可访问标签、用量面板或复制行为。
- Given / When / Then：消息有 `conclusionText`、time 与 usages；渲染完成态；测试能观察到 usage 在 time 前。
- 保留：流式/pending/导出模式、fold、预测状态与 MessageLayout 合同；不新增 prop、依赖或 i18n。
- 验证：定向测试、影响面、`test:changed`、完整 `bun run check`；必要时实机查看完成回复底部顺序。
- 人工验收：回复底部依次看到复制、Token 用量、「N 分钟前」。

## 交付

- 实际修改与验证：完成态 Assistant footer 顺序调整为 copy、usage、time；测试补真实控件 DOM 顺序回归。定向 3/3；`test:impact` 通过；完整 `bun run check` 第二次运行通过（首次仅 `spawnSync git ETIMEDOUT` 基础设施超时）。macOS 真实 Desktop 验收通过：真实会话 fixture 中完成回复底部为 Copy → View token usage → RelativeTimeLabel，Console 0 errors（13 warnings），Network 2065 条请求无非 200/304。
- 评审与集成：PR #121 已通过 Ubuntu/macOS/Windows affected tests、quality gate、packaging contract 与 Devin Review；两轮 Review 测试 harness 问题已修复后合并进 `xquan`（merge commit `cdaca5aea`）。
- 未运行与风险：未做 Windows/Linux 实机验证；变更仅 React 子节点顺序，无平台分支。
- 发布：未授权。
- 未运行与风险：未做 Windows/Linux 实机验证；纯 DOM 顺序调整，无平台分支。
- 发布：未授权。
