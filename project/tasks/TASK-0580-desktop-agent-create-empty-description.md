---
id: TASK-0580
type: task
status: in_progress
priority: P1
owner: apps/desktop
requirement: []
source: user-request
related_requirement: []
related_plan: []
related_tasks: [TASK-0575]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0580-desktop-agent-create-empty-description
worktree: unassigned（主工作区串行）
base_commit:
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/docs/user-language-ui.md
  - apps/desktop/DESIGN.md
  - apps/desktop/docs/composable-ui-components.md
  - apps/desktop/src/renderer/domains/agent-teams
write_paths:
  - apps/desktop/src/renderer/domains/agent-teams/hooks/useAgentCenterModel.ts
  - apps/desktop/src/renderer/domains/agent-teams/hooks/useAgentCenterModel.test.tsx
  - apps/desktop/src/renderer/domains/agent-teams/components/AgentCard.tsx
  - apps/desktop/src/renderer/domains/agent-teams/components/AgentCard.test.tsx
  - .github/release-notes/fragments/v0.1.6/
  - project/tasks/TASK-0580-desktop-agent-create-empty-description.md
  - project/tasks/README.md
exclusive_paths:
  - apps/desktop/src/renderer/domains/agent-teams/hooks/useAgentCenterModel.ts
  - apps/desktop/src/renderer/domains/agent-teams/hooks/useAgentCenterModel.test.tsx
  - apps/desktop/src/renderer/domains/agent-teams/components/AgentCard.tsx
  - apps/desktop/src/renderer/domains/agent-teams/components/AgentCard.test.tsx
  - .github/release-notes/fragments/v0.1.6/
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# Desktop 创建智能体空简介回归修复

## 合同

- 来源与目标：Fresh Desktop 走查发现 `/agents` 的 Create agent 在名称/简介留空时仍可创建；`createAgentFromDraft` 先用默认简介创建档案，再用空简介覆盖，卡片最终显示「智能体配置缺失」。本轮只修这个已复现缺陷及其直接 UI 误报。
- 输入 → 输出：`AgentProfileEditInput.name/description` 为空白 → 保存创建 → `updateAgent` 回退使用已创建档案的默认 name/description；已有空简介档案在卡片上显示中性简介兜底，而不是配置缺失。
- 做 / 不做：做创建草稿空白回退、AgentCard 空简介兜底、定向 hook/component 测试与 release fragment；不做 schema/权限/团队编排变化，不改真实 Provider，不发布。
- Given / When / Then：Fresh Desktop 已配置可用蓝图 → 打开 Create agent → 名称/简介留空 → 点击 Create → 智能体库新增卡片显示默认名称与默认简介，不再出现 `profileMissing`；编辑清空简介的既有档案 → 卡片显示 blueprint 简介或默认简介兜底。
- 保留：`name` 仍由 schema 保证非空；`description` 允许为空但不再被误报为配置缺失；插件不可用态仍显示 `pluginDisabled`。
- 验证：定向 vitest（`useAgentCenterModel` / `AgentCard`）、`bun run test:impact`、`bun run check:quick`、代码完成后 `bun run check`；必要时沿用已授权 Fresh `verify:ui` 复验 `/agents`。
- 人工验收：工程验证通过；UI 复验仅在确有 Renderer 变化时沿用已授权 Fresh 实例确认空白创建结果。

## 交付

- 实际修改与验证：`createAgentFromDraft` 空白 name/description 回退已创建档案默认值；`AgentCard` 空简介依次回退 blueprint 说明与默认简介，不再误用 `profileMissing`。新增 hook/component 回归测试与 v0.1.6 release fragment。
- 验证结果：定向 vitest 5/5 通过；`bun run test:impact -- useAgentCenterModel.ts AgentCard.tsx` related 141/141 通过；`bun run check:quick` 通过；`bun run --cwd apps/desktop typecheck:incremental` 通过。完整 `bun run check` 首轮仅在 desktop typecheck 暴露 `TFunction` 传参类型问题，已按 `AgentProfileSheet` 既有 `(key) => t(key as never)` 模式修复并复跑 desktop typecheck/check:quick 通过。
- 评审与集成：待补。
- 编号与索引验证：`node scripts/quality/check-project-indexes.mjs` 与 `check:quick` 已覆盖 task/README/release fragment；待最终提交核对。
- 未运行与风险：未重跑完整 `bun run check` 与 Fresh UI 复验；风险低，改动仅限创建回退与卡片兜底文案。
- 发布：未授权。
