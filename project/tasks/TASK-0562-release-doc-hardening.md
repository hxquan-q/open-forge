---
id: TASK-0562
type: task
status: verifying
priority: P2
owner: root
source: review-followup
related_bugs: [BUG-0211]
execution: parallel
branch: task/TASK-0562-release-doc-hardening
worktree: ../open-forge-wt/task-0561-release-review-followup
base_commit: 9a58aeaaa09eae0f03697c73cbd6da0e587dbc1d
read_paths: [docs/release/desktop-release-runbook.md, docs/desktop/macos-auto-update.md, project/tasks/TASK-0560-release-docs-test-followup.md]
write_paths: [docs/release/desktop-release-runbook.md, docs/desktop/macos-auto-update.md, project/tasks/TASK-0560-release-docs-test-followup.md, project/tasks/TASK-0562-release-doc-hardening.md, project/tasks/README.md, .github/release-notes/fragments/v0.1.5/task-0562-release-doc-hardening.md, .github/release-notes/v0.1.5.md]
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391, TASK-0548, TASK-0556, TASK-0557, TASK-0558, TASK-0559, TASK-0560, TASK-0561]
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Release 文档硬化

## 合同

修正评审指出的登记冲突、发布凭据边界、动态平台数量与发布说明遗漏；不改变 workflow 行为。验证为 workflow 合同测试、release notes 检查和完整 check。

## 交付

- 实际修改：任务登记去重；runbook/macOS 指南说明动态平台 matrix、auto 回退、部分凭据失败和公开版本不可补发；v0.1.5 其他小节补充本次同步。
- 验证：workflow 合同测试 35/35、release notes assemble、完整 `bun run check` 通过。
