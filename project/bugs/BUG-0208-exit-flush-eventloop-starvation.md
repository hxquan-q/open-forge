---
id: BUG-0208
type: bug
status: done
priority: P1
owner: root
source: ci-failure
related_tasks: [TASK-0556]
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# 高负载事件循环下命令退出输出 flush 仍可能未完成

## 现象

TASK-0555 将 exit flush fallback 调到 1 秒后，PR #35 Ubuntu 全量桌面测试仍在 `model-call-frame-contract.test.ts` 出现 `(no output)`，缺少 `command-capability-ok`。

## 根因判断

高并发测试 worker 可在 `exit` 事件处理后继续阻塞 event loop 超过 1 秒。fallback timer 到期后可能先于同一轮 poll 阶段本可送达的 stdout/stderr `data/end` 执行，导致退出边界输出丢失。与此同时，无显式 timeout 的前台命令会经后台任务 executor 执行；任务结束时本地输出文件 `WriteStream` 只调用 `end()` 就立刻唤醒 waiter，`readFileSync` 可能读到尚未 flush 的空文件。daemon 场景仍需要有界 fallback，输出文件必须在任务完成前闭合。

## 修复与验证

- 修复：exit fallback 到期后让渡一个事件循环检查阶段；后台任务完成前等待输出 stream close 完成，本地/SSH 输出 store 返回 flush Promise。
- 验证：runtime-node 定向 4 files/19 tests；完整 `bun run check` 通过；广域 desktop 影响面仅剩一个与本改动无关的高负载 UI 等待失败，该测试隔离重跑通过。

## 2026-12-14 收尾
- 静态审视：本 Bug 的定向测试、impact 与完整 `bun run check` 通过证据已在修复记录中齐备，验证边界仅为范围外已知限制（非待人工验收），据此收尾。
- 状态：verifying → done，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
