---
id: BUG-0201
type: bug
status: verifying
priority: P2
owner: apps/desktop
requirement:
plan:
source: user-request; source inspection
related_requirement: []
related_plan: []
related_tasks: [TASK-0549]
related_issues: []
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Bash 终端卡片后台任务与执行状态硬编码中文

## 用户流程

- Given：界面语言为 English，用户在会话中查看 Bash 工具卡片或后台任务尾部状态。
- When：命令处于执行中、后台任务运行/完成/终止/失败。
- Then：状态文案应来自 `chat` catalog 并随语言切换。

## 实际行为

`BashTerminalCard.tsx` 直接硬编码「后台任务」「运行中」「已完成」「已终止」「失败」「正在执行」；英文界面仍显示中文。

## 期望行为

复用 `chat.bashTerminalCard` catalog；不改变状态枚举、exit code 展示、后台任务 tail 或终端卡片结构。

## 最小复现

1. 将界面语言切到 English。
2. 查看执行中的 Bash 工具卡片或带后台任务尾部的卡片。
3. 状态仍出现中文。

## 根因证据

`xquan@839b5a6af` 源码中 `BashTerminalCard.tsx` 第 27、41–42、91 行直接包含中文用户可见文案。

## 回归测试

英文与中文 catalog 下渲染 BashTerminalCard，断言执行中与后台任务各状态文案正确且不混语言。

## 修复与验证

- 修复：TASK-0549 已接入 `chat.bashTerminalCard` catalog，覆盖执行中、后台任务状态和元信息标签。
- 测试：定向组件测试 5/5；`bun run check` 全绿。
- test:impact：6653 项通过；Electron 缺失导致的 2 项修复本地二进制后重跑通过，剩余 1 项为既有 macOS `/var` vs `/private/var` 路径断言，与本改动无关。
- 未运行及原因：未运行实机 `verify:ui:*`，本切片未获明确实机授权。
