---
id: TASK-0587
type: task
status: done
priority: P1
owner: apps/desktop
requirement: []
source: user-request
related_requirement: []
related_plan: []
related_tasks: [TASK-0575]
related_issues: []
related_bugs: [BUG-0219]
execution: serial
branch: task/TASK-0581-desktop-agent-create-empty-description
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
  - project/tasks/TASK-0587-desktop-agent-create-empty-description.md
  - project/tasks/README.md
exclusive_paths:
  - apps/desktop/src/renderer/domains/agent-teams/hooks/useAgentCenterModel.ts
  - apps/desktop/src/renderer/domains/agent-teams/hooks/useAgentCenterModel.test.tsx
  - apps/desktop/src/renderer/domains/agent-teams/components/AgentCard.tsx
  - apps/desktop/src/renderer/domains/agent-teams/components/AgentCard.test.tsx
  - .github/release-notes/fragments/v0.1.6/
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# Desktop 创建智能体空简介回归修复

## 合同

- 来源与目标：BUG-0219 / Fresh Desktop 走查发现 `/agents` 的 Create agent 在名称/简介留空时仍可创建；`createAgentFromDraft` 先用默认简介创建档案，再用空简介覆盖，卡片最终显示「智能体配置缺失」。本轮只修这个已复现缺陷及其直接 UI 误报。
- 输入 → 输出：`AgentProfileEditInput.name/description` 为空白 → 保存创建 → `updateAgent` 回退使用已创建档案的默认 name/description；已有空简介档案在卡片上显示中性简介兜底，而不是配置缺失。
- 做 / 不做：做创建草稿空白回退、AgentCard 空简介兜底、定向 hook/component 测试与 release fragment；不做 schema/权限/团队编排变化，不改真实 Provider，不发布。
- Given / When / Then：Fresh Desktop 已配置可用蓝图 → 打开 Create agent → 名称/简介留空 → 点击 Create → 智能体库新增卡片显示默认名称与默认简介，不再出现 `profileMissing`；编辑清空简介的既有档案 → 卡片显示 blueprint 简介或默认简介兜底。
- 保留：`name` 仍由 schema 保证非空；`description` 允许为空但不再被误报为配置缺失；插件不可用态仍显示 `pluginDisabled`。
- 验证：定向 vitest（`useAgentCenterModel` / `AgentCard`）、`bun run test:impact`、`bun run check:quick`、代码完成后 `bun run check`；必要时沿用已授权 Fresh `verify:ui` 复验 `/agents`。
- 人工验收：工程验证通过；UI 复验仅在确有 Renderer 变化时沿用已授权 Fresh 实例确认空白创建结果。

## 交付

- 实际修改与验证：`createAgentFromDraft` 空白 name/description 回退已创建档案默认值；`AgentCard` 空简介依次回退 blueprint 说明与默认简介，不再误用 `profileMissing`。新增 hook/component/lib 回归测试、BUG-0219 来源记录与 v0.1.6 release fragment。
- 验证结果：定向 vitest 3 文件 8/8 通过；`bun run test:impact -- useAgentCenterModel.ts AgentCard.tsx` related 141/141 通过；`bun run check:quick` 通过；完整 `bun run check` 通过；Fresh `verify:ui` 复验 `/agents`：空白 Create 后新增卡片显示默认简介，`profileMissing` 不再出现，已有空简介卡片显示 blueprint 说明兜底。
- 评审与集成：待补。
- 编号与索引验证：`node scripts/quality/check-project-indexes.mjs`、`check:quick` 与 pre-commit guards 通过。TASK-0585 已被 `xquan` 的 packaged-host-port-e2e 占用，TASK-0586 由在途记忆布局修复占用；按下一四位编号，本智能体修复顺延为 TASK-0587，缺陷记录保持 BUG-0219。PR #81 已关闭（`xquan` 已自行将记忆打包任务顺延为 TASK-0580）。
- 未运行与风险：未做 packaged 产物验证；风险低，改动仅限创建回退与卡片兜底文案。
- 发布：未授权。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、impact、完整 `bun run check` 及 Fresh `verify:ui` 复验通过证据已在交付记录中齐备，据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
