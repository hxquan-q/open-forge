---
id: TASK-0567
type: task
status: done
priority: P2
owner: scripts/agents
source: harness-quality-baseline
related_bugs: [BUG-0216]
execution: parallel
branch: task/TASK-0567-agent-release-gitconfig
worktree: ../open-forge-wt/task-0567-agent-release-gitconfig
base_commit: 6e48f6f95
read_paths:
  - scripts/agents/release.test.mjs
  - scripts/agents/release.mjs
  - scripts/agents/git.mjs
write_paths:
  - scripts/agents/release.test.mjs
  - project/bugs/BUG-0216-agent-release-test-gitconfig-leak.md
  - project/tasks/TASK-0567-agent-release-test-gitconfig-isolation.md
  - project/bugs/README.md
  - project/tasks/README.md
  - .github/release-notes/fragments/v0.1.6/task-0567-agent-release-test-gitconfig-isolation.md
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391, TASK-0548, TASK-0556, TASK-0557, TASK-0558, TASK-0559, TASK-0560, TASK-0561, TASK-0563, TASK-0564, TASK-0565, TASK-0566]
integration_status: integrated
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# 自主发布 harness Git 配置隔离

## 合同

- 目标：修复 BUG-0216，让 release harness 测试不受宿主机 Git URL rewrite 影响。
- 做/不做：只隔离测试进程的 Git 全局配置并补记录；不改变发布器生产 URL 校验语义。
- 验证：release 定向测试、agents/perf 影响面测试、完整 `bun run check`。

## 交付

- 实际修改：release harness 测试文件显式使用空 Git global config 与 `GIT_CONFIG_NOSYSTEM=1`，只隔离测试进程；生产 release URL 校验未变。
- 验证：`release.test.mjs` 9/9 通过；`scripts/agents + scripts/perf` 25 个文件 263/263 通过；完整 `bun run check` 通过。
- 评审与集成：自审确认不改变生产语义；焦点表冲突按双方行并集保留。
- 未运行与风险：未运行真实发布器；本次仅测试环境隔离修复。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、impact 与完整 `bun run check` 通过证据已在交付记录中齐备，验证边界仅为范围外已知限制（非待人工验收），据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
