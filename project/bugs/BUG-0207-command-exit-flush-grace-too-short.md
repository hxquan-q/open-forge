---
id: BUG-0207
type: bug
status: verifying
priority: P1
owner: root
source: ci-failure
related_tasks: [TASK-0555]
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# 命令退出 flush 宽限期在高负载 CI 下过短

## 现象

合并 TASK-0552 后，PR #33 Ubuntu 全量桌面测试仍在 `model-call-frame-contract.test.ts` 出现 `(no output)`，缺少 `command-capability-ok`。

## 根因判断

`exit` 后给 `close` 的 100ms 宽限期按墙钟计时；高负载 worker 下一轮 event-loop 若超过 100ms，timer 会先于 `close` 处理并销毁 stdio，仍可能丢弃退出边界输出。daemon 场景仍需要有界 fallback。

## 修复与验证

- 修复：foreground/background/Bash exit flush fallback 从 100ms 调至 1s，保留 daemon 有界返回。
- 验证：runtime-node 定向 11/11；`test:impact` 31 files/255 tests；`bun run check` 通过。
