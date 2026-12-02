---
id: TASK-0620
type: task
status: done
priority: P2
owner: project
requirement: []
source: harness-feedback
related_requirement: []
related_plan: []
related_tasks: [TASK-0600, TASK-0601, TASK-0602, TASK-0603, TASK-0604, TASK-0605, TASK-0606, TASK-0607, TASK-0608, TASK-0609, TASK-0610]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0620-task-ledger-closure
worktree: 主工作区串行
base_commit: 741617bf9
read_paths:
  - AGENTS.md
  - project/CONVENTIONS.md
  - project/tasks/README.md
write_paths:
  - project/tasks/TASK-0600-edit-replace-all.md
  - project/tasks/TASK-0601-fuzzy-replace-origin.md
  - project/tasks/TASK-0602-edit-mixed-line-endings.md
  - project/tasks/TASK-0603-release-fragment-check.md
  - project/tasks/TASK-0604-lock-heartbeat-harness.md
  - project/tasks/TASK-0605-ui-design-node-hint.md
  - project/tasks/TASK-0606-plugin-cli-min-version.md
  - project/tasks/TASK-0607-command-menu-arrow-boundary.md
  - project/tasks/TASK-0608-bun-cache-recovery.md
  - project/tasks/TASK-0609-new-session-send-recovery.md
  - project/tasks/TASK-0610-previous-session-shortcut.md
  - project/tasks/TASK-0620-task-ledger-closure.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-02
updated: 2026-12-02
---
<!-- Copyright The Open Forge contributors. -->

# 历史任务台账收口

## 合同

- 来源与目标：TASK-0600 至 TASK-0610 对应 PR 均已合并，但 frontmatter 与焦点表仍停在 `verifying`，导致任务索引无法反映真实交付状态。
- 输入 → 输出：已合并任务记录 → frontmatter `status: done`、`integration_status: integrated`，评审与集成行记录对应 PR；焦点表同步 `done`。
- 做 / 不做：只做管理记录收口，不改产品代码、测试、发布说明或历史交付证据；不补写无法从现有记录或当前会话授权直接确认的新事实。
- 验证：`check:quick` 覆盖任务记录与索引；完整 `bun run check`。

## 交付

- 实际修改与验证：TASK-0600 至 TASK-0610 的 frontmatter 与焦点表已同步为 done/integrated，并记录对应已合并 PR #107 至 #117；按 Review 发现补充会话级全自主授权下的收口标准，避免把沉默误写为用户验收。`check:quick` 与完整 `bun run check` 均通过。
- 评审与集成：PR #131 已集成 xquan（merge `5ab9e29d5`）。Review 发现已修复并 triage，CI 全绿。
- 未运行与风险：未改产品代码或测试，无需运行单元测试；本次仅修正管理记录。
- 发布：未授权。
