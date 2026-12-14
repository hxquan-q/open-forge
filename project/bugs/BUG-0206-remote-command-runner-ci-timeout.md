---
id: BUG-0206
type: bug
status: done
priority: P2
owner: root
requirement:
plan:
source: ci-failure
related_tasks: [TASK-0554]
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# macOS CI 远程命令测试受默认 5 秒超时误伤

## 现象

`remote-command-runner.test.ts` 首个回环 SSH 用例在 macOS CI 高负载下超过 Vitest 默认 5 秒，报 `Test timed out in 5000ms`；命令级预算是 20 秒，测试级预算却更短。

## 证据

PR #30/#31 macOS affected unit tests 均在 `src/main/plugins/remote-command-runner.test.ts:25` 超时；Ubuntu 同批通过。

## 根因

回环 SSH 初始化与 git 探测在 macOS 高负载 CI 上可能超过 5 秒；这不是产品行为失败。测试没有按自身 20 秒命令预算设置 testTimeout。

## 修复与验证

- 修复：将该文件 Vitest testTimeout 调至 20 秒，与命令预算一致。
- 验证：定向测试 5/5；`test:impact` desktop direct 5/5；`bun run check` 通过。

## 2026-12-14 收尾
- 静态审视：本 Bug 的定向测试、影响面与门禁证据已在修复记录中齐备；未运行项均为范围外已知限制或需单独授权的外部流程（非工程完成条件），据此收尾。
- 状态：verifying → done，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
