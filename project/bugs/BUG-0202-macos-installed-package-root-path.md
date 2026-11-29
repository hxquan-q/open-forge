---
id: BUG-0202
type: bug
status: verifying
priority: P3
owner: quality
requirement:
plan:
source: user-request; local test:impact failure
related_requirement: []
related_plan: []
related_tasks: [TASK-0550]
related_issues: []
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# macOS 上 installed-package-root 用例因 /var 符号链接误红

## 用户流程

- Given：开发者在 macOS 本机运行质量或影响面测试。
- When：`apps/desktop/scripts/installed-package-root.test.ts` 创建临时 fixture 并比较包根路径。
- Then：测试应比较同一路径的语义，不受 `/var` 到 `/private/var` 的符号链接表示差异影响。

## 实际行为

`os.tmpdir()` 返回 `/var/folders/...`，而模块解析结果会落到已解析的 `/private/var/folders/...`；字符串相等断言误失败。

## 期望行为

与 BUG-0065 的既有口径一致：两侧各取 `realpathSync` 后比较同一路径合同。

## 最小复现

在 macOS 本机运行：`bun scripts/quality/run-vitest.mjs --run apps/desktop/scripts/installed-package-root.test.ts`。

## 根因证据

本地失败输出显示期望 `/var/folders/...`，实际 `/private/var/folders/...`；实现能正确定位 fixture 包根，失败只在路径表示形式。

## 回归测试

原用例在 macOS、Linux、Windows 上均应通过；比较语义仍为同一 package root。

## 修复与验证

- 修复：TASK-0550 将断言改为两侧 `realpathSync` 后比较，与 BUG-0065 的既有路径语义口径一致。
- 测试：定向 1/1；`bun run test:impact -- apps/desktop/scripts/installed-package-root.test.ts` 通过；`bun run check` 全绿。
- 未运行及原因：未运行实机 Desktop/UI 验证，本切片只改测试路径比较且无用户可见行为。
