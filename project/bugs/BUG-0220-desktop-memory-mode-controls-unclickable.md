---
id: BUG-0220
type: bug
status: done
priority: P1
owner: apps/desktop
requirement:
plan:
source: user-request
related_requirement: []
related_plan: []
related_tasks: [TASK-0586]
related_issues: []
created: 2026-12-01
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# Desktop 记忆模式控件因根节点零宽不可点击

## 用户流程

- Given：Fresh Desktop 已进入 `/memory`，Memory mode 显示 Off / Explicit only / Automatic。
- When：用户点击任一模式按钮。
- Then：对应模式应切换并更新选中态；实际按钮被页面内容区遮挡，点击无法生效。

## 实际行为

`/memory` 的 Memory mode 按钮可见、enabled，但 Playwright 点击 `Explicit only` / `Off` 超时；命中测试显示按钮矩形部分位于视口外，`document.elementsFromPoint` 命中的是页面内容容器而不是按钮。

## 期望行为

模式分段控件位于可点击区域，点击后 `aria-pressed` 切换并触发 `setMode`。

## 环境与失败证据

- 应用版本、提交、操作系统：Open Forge Desktop 0.1.5 工作树；Linux x86_64；Fresh `verify:ui`（workspaceId `5863c82a`）复现，未单独记录 commit。
- 失败测试/CI 用例与命令（若适用）：`bun run verify:ui:pw run-code --filename=/tmp/ui-memory-click.js`；`getByRole('button', { name: 'Explicit only' }).click()` 5s 超时，日志提示 `div.relative.z-[1]...` 与 `app.frameContent` 拦截 pointer events。
- CI run URL 与脱敏后的关键输出（若适用）：无 CI；本地 Fresh UI 证据。
- 基线对照或重跑结果：在页面内给 `MemoryPageView` 根节点临时添加 `flex-1 min-w-0` 后，根节点宽度从 0 变为 1264px，点击成功，`Explicit only` 变为 `aria-pressed="true"`。

## 最小复现

1. 启动 Fresh `verify:ui` Desktop 并打开 `/#/memory`。
2. 等待页面渲染完成。
3. 点击 Memory mode 的 `Explicit only` 或 `Off`。
4. 点击被视口外/零宽布局遮挡，无法触发模式切换。

## 影响

用户无法在 `/memory` 切换记忆模式；搜索框同处 header 列也受影响。详情：`MemoryPageView` 根节点在 `MainContentFrame` 的行向 flex 内容区中缺少 `flex-1`/`min-w-0`，导致宽度计算为 0，子控件溢出到视口外并被内容容器命中。

## 根因证据

祖先链计算样式：`MemoryPageView` 根节点 `flex h-full min-h-0 flex-col` 的 `width: 0px`；其父 `MainContentFrame` 内容区宽度 1264px。浏览器内临时补 `flex-1 min-w-0` 后宽度恢复 1264px 且点击成功。

## 回归测试

`packages/theme-ui/src/scheduler/MemoryPageView.test.tsx` 断言页面根节点具备填充内容区的 flex 合同（`flex-1`/`min-w-0`）；旧实现缺少这些类会失败。

## 修复与验证

- 修复：`packages/theme-ui/src/scheduler/MemoryPageView.tsx` 根节点由 `flex h-full min-h-0 flex-col` 改为 `flex h-full min-h-0 min-w-0 flex-1 flex-col`，让页面在 `MainContentFrame` 行向内容区占满宽度。
- 测试：新增 `MemoryPageView.test.tsx`；旧实现缺少 `flex-1` 时失败，修复后通过。
- 检查：`bun run test:impact -- packages/theme-ui/src/scheduler/MemoryPageView.tsx packages/theme-ui/src/scheduler/MemoryPageView.test.tsx` 通过；Fresh `verify:ui:pw run-code --filename=/tmp/ui-memory-verify.js` 通过（Explicit only/Off 可点，`aria-pressed` 切换，无 page/console errors）；`bun run check` 与 `bun run test:unit`（6928 passed / 8 skipped）通过。
- 未运行及原因：未运行 packaged 产物实机验证；本次为 Renderer 布局类名修复，已由 dev Fresh UI 与组件合同覆盖。

## 2026-12-14 收尾
- 静态审视：本 Bug 的定向测试、impact、完整 `bun run check` 及 Fresh `verify:ui` 复验通过证据已在修复记录中齐备，据此收尾。
- 状态：verifying → done，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
