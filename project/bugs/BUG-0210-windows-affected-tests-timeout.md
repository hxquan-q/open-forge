---
id: BUG-0210
type: bug
status: verifying
priority: P1
owner: root
source: ci-failure
related_tasks: [TASK-0558]
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Windows affected tests 被 45 分钟 job timeout 误杀

## 现象

PR #30/#39 的 Windows affected unit tests 在执行完整桌面影响面时运行到 45 分钟被 `The operation was canceled` 终止；Ubuntu/macOS 同批可以通过。该取消被检查汇总结论掩盖为 skipped/neutral，阻断需要 Windows 覆盖的 PR。

## 根因判断

`quality.yml` 对三平台统一使用 45 分钟 `timeout-minutes`。Windows runner 上完整 desktop `test:changed` 明显慢于 Ubuntu/macOS，超过该固定预算；这不是产品测试失败，也不能通过重跑稳定消除。

## 修复与验证

- 修复：Windows matrix job 使用 90 分钟独立超时，Unix 平台保持 45 分钟；同时修复首次完整运行暴露的 macOS 质量测试可移植性问题。
- 验证：质量合同测试 113/113；完整 `bun run check` 通过。`test:impact` 的 9 个本机 macOS 路径断言失败已在 xquan 基线复现，与本改动无关。
