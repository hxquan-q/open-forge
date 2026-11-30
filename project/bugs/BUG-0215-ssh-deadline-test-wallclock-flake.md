---
id: BUG-0215
type: bug
status: verifying
priority: P2
owner: ssh-transport
source: ci-evidence
related_tasks: [TASK-0566]
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# SSH deadline 测试把同步 wall-clock 递进当成确定性相等

## 实际/期望

- 实际：macOS CI 高负载或时钟粒度下，`linkDeadline()` 记录 `startedAt` 与同步读取 `remainingMs()` 之间可能跨过 1ms，`readyTimeout` 为 239999；测试仍精确要求 240000，导致无关集成 PR 误红。
- 期望：测试确定性地验证预算来自调用方 deadline，不把真实 wall-clock 的 1ms 递进当成产品行为变化。

## 证据

- PR #60 macOS affected unit tests：`packages/ssh-transport/src/ssh2-runner.test.ts` 的 BUG-0057 用例失败，`expected 239999 to be 240000`。
- 该用例覆盖的生产语义仍是“交互提示不被 15 秒 ConnectTimeout 掐断”；1ms 剩余预算递减是 deadline 的正确行为。

## 回归测试

- 同一用例在 `runner.run` 的同步 deadline 计算窗口固定 `Date.now`，继续精确断言 240000；恢复时钟后完成握手。
