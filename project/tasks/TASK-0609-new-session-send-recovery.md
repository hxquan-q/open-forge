---
id: TASK-0609
type: task
status: done
priority: P1
owner: apps/desktop
requirement: []
source: upstream-follow-up
related_requirement: [REQ-0008]
related_plan: []
related_tasks: []
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0609-new-session-send-recovery
worktree: 主工作区串行
base_commit: 2636ade
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/src/renderer/domains/conversation/components/new-session/useNewSessionSend.ts
  - apps/desktop/src/renderer/domains/conversation/components/new-session/useNewSessionSend.test.tsx
  - apps/desktop/src/renderer/domains/conversation/services/staged-new-session-send.ts
  - apps/desktop/src/renderer/domains/conversation/services/staged-new-session-send.test.ts
  - apps/desktop/src/renderer/domains/conversation/hooks/useSessionOpener.ts
  - apps/desktop/src/renderer/domains/conversation/hooks/useSessionManager.session-switch.test.ts
write_paths:
  - apps/desktop/src/renderer/domains/conversation/hooks/useSessionOpener.ts
  - apps/desktop/src/renderer/domains/conversation/components/new-session/useNewSessionSend.ts
  - apps/desktop/src/renderer/domains/conversation/components/new-session/useNewSessionSend.test.tsx
  - apps/desktop/src/renderer/domains/conversation/services/staged-new-session-send.ts
  - apps/desktop/src/renderer/domains/conversation/services/staged-new-session-send.test.ts
  - apps/desktop/src/renderer/domains/conversation/hooks/useSessionManager.session-switch.test.ts
  - .github/release-notes/fragments/v0.1.6/task-0609-new-session-send-recovery.md
  - project/tasks/TASK-0609-new-session-send-recovery.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# 新会话首发切走恢复

## 合同

- 来源与目标：适配上游 `60075a4fb` 的会话切换修复；新会话首条消息在 `session.create` 未完成时用户切走，全局 `pendingSessionSendAtom` 可能无人释放，导致所有会话持续显示忙碌。
- 输入 → 输出：新会话首发途中打开被取代 / 创建失败 / prompt 尚未派发 → 释放本次消息对应的全局忙碌态，并把未派发消息恢复到原新会话草稿作用域；prompt 已开始派发 → 不重复恢复或清空其他消息。
- 做 / 不做：只改新会话首发收尾、草稿恢复边界与回归测试；不改会话 newest-wins 切换令牌、prompt 队列语义、消息渲染或视觉样式。
- Given / When / Then：给定新会话首发仍在创建 Runtime，When 用户切到已有会话且创建稍后完成，Then `pendingSessionSendAtom` 清空、prompt 不发送到被取代 Runtime、原新会话草稿 key 保留输入。
- 保留：创建失败且本次打开仍有效时回到新会话页并恢复输入；打开已过期时只恢复草稿、不清当前会话且不导航。已开始发送的首条消息仍由发送链路收尾；显式 override 发送不回写普通草稿。
- 验证：会话切换定向测试、影响面、`test:changed` 与完整 `bun run check`。

## 交付

- 实际修改与验证：新会话首发由发起方按 messageId 释放全局忙碌态；打开被取代且 prompt 未派发时恢复原输入，prompt 已派发后交给发送链路收尾。草稿恢复增加作用域保护：切走后不清当前会话消息、不覆盖当前输入，而是写回原新会话草稿 key；创建等待期间继续输入并切换保存了较新草稿时，旧首发不覆盖较新内容。创建失败发生在打开令牌过期后时，只回调发起方恢复草稿，不再清空当前会话或导航回新会话页。定向 3 文件 31/31 通过；session-switch 集成测试覆盖创建途中切走、创建成功/失败、prompt 未派发、忙碌态清空、较新草稿优先与失败不导航。`test:impact` 49/49 文件、263/263 测试通过；`test:changed` 通过（desktop 1187/1189 文件、6952/6959 测试，2 文件/7 测试按既有 skip）；完整 `bun run check` 通过。
- 评审与集成：PR #116 已合并进 xquan，任务按集成结果收口。
- 未运行与风险：未做真实 Desktop GUI 复现；该竞态依赖 Runtime 创建途中的人工切换，真实环境无法用无费本地接口稳定控制时序，已用 newest-wins 集成测试覆盖关键状态迁移。
- 人工验收：用户在会话级明确授权全自主开发、自测与全绿合并；本任务按已记录的自动化验证、CI 与 Review 结果收口。
- 发布：未授权。
