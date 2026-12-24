---
id: BUG-0219
type: bug
status: done
priority: P2
owner: apps/desktop
related_tasks: [TASK-0587]
created: 2026-12-01
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# Desktop 创建智能体空简介被误报配置缺失

## 用户流程

- Given：Fresh Desktop 已配置可用智能体蓝图。
- When：用户在 `/agents` 打开 Create agent，名称/简介留空并点击 Create。
- Then：新卡片应显示默认名称与默认简介；已有空简介档案应显示 blueprint/默认简介兜底，而不是「配置缺失」。

## 实际行为

`createAgentFromDraft` 先用默认简介创建档案，再用空简介覆盖；`AgentCard` 对空简介直接回退 `settings.profileMissing`。Fresh 复验中空白 Create 后新增卡片简介为空并显示「智能体配置缺失」。

## 期望行为

空白创建保留已创建档案默认 name/description；空简介卡片依次回退 blueprint 说明与默认简介，不误报配置缺失。

## 环境与失败证据

- 应用版本、提交、操作系统：Open Forge Desktop 0.1.5 工作树；Linux x86_64；Fresh `verify:ui` 复现时未单独记录 commit。
- Fresh `verify:ui`（workspaceId `5863c82a`）：`/agents` 空白 Create 后新增卡片显示空简介/配置缺失；对应 `agent.json` 的 `description` 为空。
- 定向回归：`useAgentCenterModel` 空白草稿旧实现会把空白 `description` 写入 `updateAgent`。

## 最小复现

1. Fresh Desktop 配置可用模型/蓝图。
2. 打开 `/agents` → Create agent。
3. 名称/简介留空 → Create。
4. 新卡片简介为空并显示「配置缺失」。

## 影响

新建智能体看起来像配置损坏；已有空简介档案也被误报，降低用户对智能体库状态的信任。

## 根因证据

`useAgentCenterModel.createAgentFromDraft` 对 `description` 未做空白回退；`AgentCard` 把空 `description` 等同于 profile missing。

## 回归测试

- `useAgentCenterModel.test.tsx`：空白草稿保留创建默认 name/description。
- `AgentCard.test.tsx`：空简介回退 blueprint/默认简介且不出现 `profileMissing`，并覆盖插件 blueprint 简介语言解析。
- `blueprint-display.test.ts`：覆盖 `agentBlueprintDescription` 的内置 key、插件 locales 与插件缺失降级。

## 修复与验证

- 修复：`createAgentFromDraft` 空白 `description` 回退 `created.description`；`AgentCard` 空简介回退 blueprint description/default description。
- 测试：定向 vitest 3 文件 8/8 通过；`test:impact` related 141/141；`check:quick`、完整 `bun run check`、Fresh `verify:ui` 复验通过。
- 未运行及原因：未做 packaged 产物验证。

## 2026-12-14 收尾
- 静态审视：本 Bug 的定向测试、impact、完整 `bun run check` 及 Fresh `verify:ui` 复验通过证据已在修复记录中齐备，据此收尾。
- 状态：verifying → done，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
