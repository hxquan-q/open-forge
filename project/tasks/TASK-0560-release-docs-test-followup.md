---
id: TASK-0560
type: task
status: verifying
priority: P2
owner: root
source: review-followup
related_bugs: [BUG-0211]
execution: parallel
branch: task/TASK-0560-release-docs-test-followup
worktree: ../open-forge-wt/task-0561-release-review-followup
base_commit: 6dc9095ce6520a4550abf25b6292395a99d23594
read_paths:
  - scripts/quality/desktop-release-workflow.test.mjs
  - docs/desktop/README.md
  - docs/desktop/macos-auto-update.md
  - docs/release/desktop-release-runbook.md
write_paths:
  - scripts/quality/desktop-release-workflow.test.mjs
  - docs/desktop/README.md
  - docs/desktop/macos-auto-update.md
  - docs/release/desktop-release-runbook.md
  - project/tasks/TASK-0560-release-docs-test-followup.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391, TASK-0548, TASK-0556, TASK-0557, TASK-0558, TASK-0559]
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Release 平台范围文档与测试补强

## 合同

- 目标：补齐 TASK-0559 评审遗留：文档不再宣称 tag 固定三平台；matrix 合同测试覆盖缺 macOS 凭据时仅 Windows。
- 做/不做：只改文档与测试，不改变 release 行为。
- 验证：desktop-release workflow 合同测试、完整 check。

## 交付

- 实际修改：desktop README、macOS 更新指南与 release runbook 不再宣称 tag 固定三平台；matrix 合同测试新增缺 macOS 签名凭据时仅 Windows/`latest.yml` 的直接 bash 执行覆盖。
- 验证：`desktop-release-workflow.test.mjs` 35/35 通过；完整 `bun run check` 通过。
- 未运行与风险：未触发真实 release workflow；草稿残留跨模式制品属于独立发布运维边缘，未在本切片处理。
