---
id: TASK-0592
type: task
status: done
priority: P2
owner: apps/desktop
requirement: []
source: user-request
related_requirement: []
related_plan: []
related_tasks: []
related_issues: []
related_bugs: [BUG-0222]
execution: serial
branch: task/TASK-0590-desktop-memory-mode-save-feedback
worktree: unassigned（主工作区串行）
base_commit: b84707a2a
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/src/renderer/domains/memory
  - apps/desktop/src/main/memory
  - apps/desktop/src/shared/i18n/locales/zh/memory.json
  - apps/desktop/src/shared/i18n/locales/en/memory.json
write_paths:
  - apps/desktop/src/renderer/domains/memory/useMemoryPageModel.ts
  - apps/desktop/src/renderer/domains/memory/useMemoryListModel.ts
  - apps/desktop/src/renderer/domains/memory/MemoryPage.tsx
  - apps/desktop/src/renderer/domains/memory/MemoryPage.test.tsx
  - apps/desktop/src/shared/i18n/locales/zh/memory.json
  - apps/desktop/src/shared/i18n/locales/en/memory.json
  - .github/release-notes/fragments/v0.1.6/
  - project/tasks/TASK-0592-desktop-memory-mode-save-feedback.md
  - project/tasks/README.md
  - project/bugs/BUG-0222-desktop-memory-mode-save-feedback.md
  - project/bugs/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# Desktop 记忆模式保存失败反馈修复

## 合同

- 来源与目标：BUG-0222 / Fresh Desktop 走查发现 `/memory` 点击 `Automatic (model required)` 无可见反馈且出现 `INVALID_MEMORY_POLICY` 未处理错误；同时模式切换只发送 `{ mode }`，会丢弃已保存的 `extractionModel`/`dailyRequestLimit`。
- 输入 → 输出：用户在 `/memory` 切换 off/explicit/automatic → 渲染层基于当前 `policy` 合并 mode 后调用 `setMemoryPolicy`；保存成功更新 policy，失败显示可见错误（缺抽取模型显示 `automaticNeedsModel`，其他失败显示 `saveFailed`），不产生未处理 rejection，当前模式保持不变。
- 做 / 不做：改 `useMemoryPageModel`/`useMemoryListModel`/`MemoryPage` 与 zh/en i18n；补 `MemoryPage.test.tsx` 回归；不改 IPC channel、主进程 policy 校验规则、记忆 schema、automatic 预算语义，不新增抽取模型配置 UI（该能力仍缺配置入口，见风险）。
- Given / When / Then：Fresh/默认 `explicit` 无 `extractionModel` 时点击 automatic → 页面显示“自动整理需要先配置抽取模型/Automatic mode requires an extraction model”，无 pageerror；已配置预算时切换 off/explicit → `setMemoryPolicy` 收到保留 `extractionModel`/`dailyRequestLimit` 的完整 state。
- 保留：policy 读取失败仍走 `policyError`；列表 loading/error/empty/retry、scope/search/detail/correct/forget 不变；`modeSaving` 仍阻止布局动画。
- 验证：先补失败用例（automatic 拒绝显示提示、字段保留），再实现；运行定向 vitest、`bun run test:impact`、`bun run check:quick`、`node scripts/quality/check-project-indexes.mjs`、代码完成后 `bun run check`；Fresh `verify:ui` 点击 automatic/explicit/off 复验。
- 人工验收：工程验证通过；`/memory` automatic 缺模型有可见提示，off/explicit 可正常切换。

## 交付

- 修改：`useMemoryPageModel.setMode` 基于当前 `policy` 合并 mode 后保存；`useMemoryListModel.setMode` 捕获保存错误并暴露 `modeError`（`automaticNeedsModel`/`saveFailed`）；`MemoryPage` 在 notices 展示对应 i18n；补 zh/en `mode.saveFailed`。
- 验证：`MemoryPage.test.tsx` 8/8 通过；`bun run test:impact -- <4 files>` desktop direct 8/8、related 86/86；`check:quick` 通过（仅 v0.1.5 release-notes 既有建议）；`check-project-indexes` 通过；Fresh `verify:ui` 点击 automatic 显示 `Automatic mode requires an extraction model`、无 pageerror/console error，随后 explicit/off 切换成功；`bun run check` 通过。
- 未运行及原因：无。
- 风险：automatic 仍缺抽取模型配置 UI；本修复只保证失败可见与预算字段保留，不改变主进程 `automatic` 必须配置模型的校验合同。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、impact、完整 `bun run check` 及 Fresh `verify:ui` 复验通过证据已在交付记录中齐备，据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
