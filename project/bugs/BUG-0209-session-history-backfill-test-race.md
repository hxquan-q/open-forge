---
id: BUG-0209
type: bug
status: verifying
priority: P2
owner: root
source: ci-failure
related_tasks: [TASK-0557]
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# 会话历史回填测试依赖脆弱的微任务与计时器顺序

## 现象

Ubuntu 高负载全量桌面测试中，`useSessionManager.session-switch.test.ts` 的 runtime fallback 用例偶发断言 `[]`，期望看到 `runtime fallback`。

## 根因判断

测试解析 full-history Promise 后只让出一个 microtask 并等待一个零毫秒 timer。生产回填链路需要两个 Promise then 才调度零毫秒 backfill timer；测试自己的 timer 可能先于 backfill timer 执行，导致断言发生在 canonical 历史落 store 前。该等待不是显式同步点，属于时序脆弱测试。

## 修复与验证

- 修复：测试等待 canonical 历史真实落入 store，而不是假定固定 microtask/timer 顺序。
- 验证：定向 session-switch 测试连续 3 轮 9/9 通过；`test:impact` desktop direct 9/9 通过。
