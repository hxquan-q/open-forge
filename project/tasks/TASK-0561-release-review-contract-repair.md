---
id: TASK-0561
type: task
status: verifying
priority: P2
owner: root
source: review-followup
related_bugs: [BUG-0211]
execution: parallel
branch: task/TASK-0561-release-review-followup
worktree: ../open-forge-wt/task-0561-release-review-followup
base_commit: ebf1f6d25dc1950bb1099dd19bd63c1e46e4f44f
read_paths:
  - scripts/quality/desktop-release-workflow.test.mjs
  - docs/release/desktop-release-runbook.md
  - project/tasks/TASK-0560-release-docs-test-followup.md
write_paths:
  - scripts/quality/desktop-release-workflow.test.mjs
  - docs/release/desktop-release-runbook.md
  - project/tasks/TASK-0560-release-docs-test-followup.md
  - project/tasks/TASK-0561-release-review-contract-repair.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391, TASK-0548, TASK-0556, TASK-0557, TASK-0558, TASK-0559, TASK-0560]
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Release 评审合同修补

## 合同

- 目标：修补 TASK-0560 合并后的评审问题：任务登记字段完整、runbook 与 matrix 实际回退一致、测试覆盖部分凭据缺失。
- 做/不做：只改测试、文档与任务登记，不改变 release workflow 行为。
- 验证：workflow 合同测试与完整 check。

## 交付

- 实际修改：补齐 TASK-0560 的 `related_bugs`、`base_commit` 与当前 worktree 登记；runbook 改为描述发布矩阵在缺 macOS 凭据时排除 macOS；matrix 测试新增仅缺一项凭据也回退 Windows-only 的覆盖。
- 验证：`desktop-release-workflow.test.mjs` 35/35 通过；完整 `bun run check` 通过。
- 未运行与风险：未触发真实 release workflow；行为未变化。
