---
id: TASK-0436
type: task
status: done
priority: P1
owner: apps/desktop
requirement: REQ-0030
plan: PLAN-0028
source: BUG-0175（用户实机验收反馈）
related_requirement: [REQ-0030]
related_plan: [PLAN-0028]
related_tasks: [TASK-0432, TASK-0433]
related_issues: []
related_bugs: [BUG-0175]
execution: serial
branch: unassigned（主检出 chenxvhua 串行）
worktree: unassigned（不拆 worktree）
base_commit: b4d6e6109
read_paths:
  - apps/desktop/src/renderer/shared/store/file-preview-atoms.ts
  - apps/desktop/src/renderer/domains/activity-panel/hooks/useFileTabContentModel.ts
write_paths:
  - apps/desktop/src/renderer/shared/store/file-preview-atoms.ts
  - apps/desktop/src/renderer/domains/activity-panel/hooks/useFileTabContentModel.ts
  - apps/desktop/src/renderer/domains/activity-panel/hooks/useFileTabContentModel.test.tsx
  - project/tasks/TASK-0436-unmount-preview-width.md
  - project/tasks/README.md
  - project/bugs/BUG-0175-unmount-shrinks-panel-width.md
  - project/bugs/README.md
  - .github/release-notes/fragments/v0.1.4/bug-0162-unmount-preview-width.md
exclusive_paths:
  - apps/desktop/src/renderer/shared/store/file-preview-atoms.ts
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-10-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# 文件页签卸载不再回拉面板宽度（BUG-0175）

## 目标

拆分「清预览」与「回拉宽度」两种语义：新增 `clearInlineFilePreviewContextAtom`（只清上下文与 restore 记录、不动宽度），`FileTabContent` 卸载清理改走它；用户主动点关闭仍走 `closeInlineFilePreviewAtom`（含回拉）。

## 交付记录

- 实际修改：见关联 BUG 修复与验证；本 Task 记录 + 索引 + v0.1.4 fragment。
- 实际运行：定向红→绿；`check:quick`（ratchet new=0）。
- 未运行及原因：完整 check 与实机复验待批次收尾/用户。
- Worktree：未拆出（主检出串行）。
- 剩余风险：无已知。

## 2026-12-14 收尾

随 BUG-0175 一并验收：用户 2026-12-14 实机确认文件页签卸载不再回拉面板宽度（首条消息后右栏保持对半分），状态 `verifying → done`，`integration_status: pending → integrated`。

本 Task 的交付面就是那一次语义拆分（`clearInlineFilePreviewContextAtom` + 卸载清理改走它），BUG 修复与验证记录承载在关联 Bug 中，此处不重复叙述。「原记录未运行完整 check 与实机复验」的缺口由本次实机验收与 2026-12-14 的全仓 `bun run check` 覆盖。

本次无代码改动，未重跑定向测试（原记录结果见上）；全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan` 已于 2026-12-14 由用户在本仓执行通过。未推送、未发布。
