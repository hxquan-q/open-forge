---
id: TASK-0566
type: task
status: done
priority: P2
owner: ssh-transport
source: ci-followup
related_bugs: [BUG-0215]
execution: parallel
branch: task/TASK-0566-ssh-deadline-test
worktree: ../open-forge-wt/task-0566-ssh-deadline-test
base_commit: d3078886a
read_paths:
  - packages/ssh-transport/src/ssh2-runner.test.ts
  - packages/ssh-transport/src/ssh2-runner.ts
write_paths:
  - packages/ssh-transport/src/ssh2-runner.test.ts
  - project/bugs/BUG-0215-ssh-deadline-test-wallclock-flake.md
  - project/tasks/TASK-0566-ssh-deadline-test-deterministic.md
  - .github/release-notes/fragments/v0.1.6/task-0566-ssh-deadline-test-deterministic.md
  - project/bugs/README.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391, TASK-0548, TASK-0556, TASK-0557, TASK-0558, TASK-0559, TASK-0560, TASK-0561, TASK-0563, TASK-0564, TASK-0565]
integration_status: integrated
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# SSH deadline 测试确定性修复

## 合同

- 目标：消除 BUG-0215 的 wall-clock 精确相等误红，同时保留 BUG-0057 对调用方 deadline 的回归保护。
- 做/不做：只改 ssh2 runner 测试与项目记录；不改生产 deadline 语义。
- 验证：ssh2 runner 定向测试、影响面测试、完整 `bun run check`。

## 交付

- 实际修改：BUG-0057 用例只在 `runner.run` 的同步 deadline 计算窗口固定 `Date.now`，随后立即恢复时钟；生产实现不变；补充缺陷最小复现和 v0.1.6「其他」fragment。
- 验证：`packages/ssh-transport` 定向 27/27 通过；`bun run test:impact -- <changed files>` 通过（ssh-transport 27/27）；完整 `bun run check` 通过；补充记录后 release notes 定向测试 41/41 通过。
- 评审与集成：自审确认只改测试时钟控制与项目记录；集成顺序按 xquan 先到先合，焦点表冲突按双方行并集保留。
- 未运行与风险：未运行实机 SSH 连接；该切片不改变运行时行为。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、impact 与完整 `bun run check` 通过证据已在交付记录中齐备，验证边界仅为范围外已知限制（非待人工验收），据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
