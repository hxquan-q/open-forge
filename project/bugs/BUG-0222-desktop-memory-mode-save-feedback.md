---
id: BUG-0222
type: bug
status: done
priority: P2
owner: apps/desktop
requirement:
plan:
source: user-request
related_requirement: []
related_plan: []
related_tasks: [TASK-0592]
related_issues: []
created: 2026-12-01
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# Desktop 记忆模式保存失败无反馈且 automatic 缺抽取模型不可用

## 用户流程

- Given：Desktop `/memory` 页已读取当前记忆策略（Fresh 默认 `explicit`，无 `extractionModel`）。
- When：用户点击 `Automatic (model required)` / `自动整理（需配置模型）`。
- Then：应显示可理解的配置提示或保存失败反馈；实际渲染进程抛出未处理 `pageerror`（`INVALID_MEMORY_POLICY：automatic 模式必须配置抽取模型`），页面无 toast/inline 错误，模式保持原值。

## 实际行为

Fresh `verify:ui` 点击 `Automatic (model required)` 后，Playwright 采集到 `pageerror: Error invoking remote method 'vetta:memory:policy': Error: INVALID_MEMORY_POLICY：automatic 模式必须配置抽取模型`；模式按钮仍为 `Explicit only`，页面无可见错误文案。

## 期望行为

模式保存失败必须有可见反馈；`automatic` 缺 `extractionModel` 时应提示 `automaticNeedsModel`（已有 i18n key 但未被使用），并保持当前模式不变。切换 off/explicit/automatic 时应保留已保存的 `extractionModel`/`dailyRequestLimit`，避免无故丢失预算配置。

## 环境与失败证据

- 应用版本、提交、操作系统：Open Forge Desktop 0.1.5 工作树 `xquan` @ `b84707a2a`；Linux x86_64；Fresh `verify:ui`（workspaceId `5863c82a`，runId `b25ac3ca-cf91-41cd-a403-19577f0ea7af`）。
- 失败测试/CI 用例与命令（若适用）：`bun run verify:ui:pw run-code --filename=/tmp/ui-memory-modes.js`；返回 `errors` 含 `vetta:memory:policy` `INVALID_MEMORY_POLICY`，`steps` 中 `Automatic (model required)` 无 toast/inline 错误。
- CI run URL 与脱敏后的关键输出（若适用）：无 CI；本地 Fresh UI 证据。
- 基线对照或重跑结果：点击 `Explicit only`/`Off` 成功切换；仅 `Automatic` 缺模型失败，说明是策略校验反馈缺失，不是列表/存储问题。

## 最小复现

1. 启动 Fresh `verify:ui` Desktop，完成/跳过首启向导与产品导览（driver popover 需点完 Next 才能点击页面）。
2. 打开 `/#/memory`。
3. 点击 `Automatic (model required)`。
4. 观察：无可见错误提示，控制台/页面错误包含 `INVALID_MEMORY_POLICY：automatic 模式必须配置抽取模型`。

## 影响

用户无法从 UI 得知 automatic 为什么不能开启；开发者控制台出现未处理 rejection。若策略文件中已有 `extractionModel`，当前实现切换模式仍会丢弃预算字段，重新选择 automatic 需要重新配置。

## 根因证据

`useMemoryPageModel.setMode` 只发送 `{ mode }`，不保留 `listModel.policy` 中的 `extractionModel`/`dailyRequestLimit`；`useMemoryListModel.setMode` 用 `try/finally` 但没有 `catch`，IPC 拒绝成为未处理 promise rejection，页面也没有 mode 保存错误状态。i18n 已有 `mode.automaticNeedsModel`/`mode.saved` 文案但未接入。

## 回归测试

`apps/desktop/src/renderer/domains/memory/MemoryPage.test.tsx` 增加：automatic 保存被拒时显示 `automaticNeedsModel` 且不产生未处理错误；已配置 `extractionModel`/`dailyRequestLimit` 时切换 off/explicit 保留字段。

## 修复与验证

- 修复：`useMemoryPageModel.setMode` 基于当前 `policy` 合并 mode；`useMemoryListModel.setMode` 捕获保存错误并暴露 `modeError`；`MemoryPage` 在 notices 展示 `mode.automaticNeedsModel`/`mode.saveFailed`；补 zh/en i18n。
- 测试：`MemoryPage.test.tsx` 8/8 通过；`bun run test:impact -- <4 files>` desktop direct 8/8、related 86/86；`check:quick`、`check-project-indexes`、`bun run check` 均通过。
- Fresh `verify:ui`：`/#/memory` 点击 `Automatic (model required)` 后显示 `Automatic mode requires an extraction model`，`errors: []`；随后 `Explicit only`/`Off` 点击成功，最终 `Off` pressed。
- 未运行及原因：无。

## 2026-12-14 收尾
- 静态审视：本 Bug 的定向测试、impact、完整 `bun run check` 及 Fresh `verify:ui` 复验通过证据已在修复记录中齐备，据此收尾。
- 状态：verifying → done，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
