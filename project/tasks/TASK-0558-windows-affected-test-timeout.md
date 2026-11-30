---
id: TASK-0558
type: task
status: verifying
priority: P1
owner: root
source: ci-failure
related_bugs: [BUG-0210]
execution: parallel
branch: task/TASK-0558-windows-affected-test-timeout
worktree: ../open-forge-wt/task-0558-windows-affected-test-timeout
base_commit: 3bb42b17477e8f7fe52d4e1eff0bf09024ed5fb8
read_paths:
  - .github/workflows/quality.yml
  - scripts/quality/quality-gates.test.mjs
write_paths:
  - .github/workflows/quality.yml
  - scripts/quality/quality-gates.test.mjs
  - scripts/quality/test-changed.mjs
  - scripts/quality/lib.mjs
  - .github/workflows/desktop-release.yml
  - scripts/quality/desktop-release-workflow.test.mjs
  - scripts/agents/runner.test.mjs
  - scripts/agents/git.test.mjs
  - packages/capability-sdk/test/domain/scheduler.test.ts
  - packages/ssh-transport/src/remote-command.test.ts
  - packages/ssh-transport/src/remote-command.ts
  - packages/ssh-transport/src/remote-listeners.test.ts
  - project/tasks/TASK-0558-windows-affected-test-timeout.md
  - project/tasks/README.md
  - project/bugs/BUG-0210-windows-affected-tests-timeout.md
  - project/bugs/README.md
  - .github/release-notes/fragments/v0.1.5/task-0558-windows-affected-test-timeout.md
  - .github/release-notes/v0.1.5.md
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391, TASK-0557]
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Windows affected tests 超时预算修复

## 合同

- 目标：修复 BUG-0210；Windows PR affected tests 在完整桌面影响面下不再被 45 分钟 job timeout 误杀。
- 做/不做：调整 Windows matrix job 超时预算，并修复完整影响面暴露的存量测试合同/可移植性问题；不改 worker 并发或 Unix 平台预算；为避免重复覆盖，matrix 单测不再重复运行已由独立 quality job 覆盖的 quality suite。
- Given / When / Then：PR 触发完整 desktop `test:changed`；Windows runner 正常执行超过 45 分钟；job 不因固定 45 分钟上限被取消。
- 保留：三平台矩阵、fail-fast、PR/manual 触发边界、dev push 轻量预算与 lockfile 缓存合同。
- 验证：quality-gates 定向测试、test:impact、bun run check。
- 人工验收：不适用（CI 可靠性修复）。

## 交付

- 实际修改：Windows affected-test matrix job 改为 90 分钟独立预算，Ubuntu/macOS 保持 45 分钟；质量合同测试锁定该表达式，避免误回退。同步修复完整影响面暴露的 release workflow 空数组展开、detached review 临时路径 realpath 断言、scheduler Catalog 过期期望与 ssh-transport 进程组终止测试时限不足，Windows 上 Git/fixture hook 的默认超时过短，以及 dash 不接受 `kill --` 导致 Linux 远程命令进程组终止失效，并稳定 SIGTERM trap 安装竞态。
- 验证：`quality-gates.test.mjs` 113/113 通过（含 matrix 跳过重复 quality suite 的合同）；`desktop-release-workflow.test.mjs` + `runner.test.mjs` + `git.test.mjs` 71/71 通过；capability-sdk/ssh-transport 定向包测试全部通过；`test:impact` 触发 quality 套件 875 通过 / 9 失败，9 个失败均为本机 macOS `/var` vs `/private/var` 路径断言，已在未修改的 xquan 基线复现同文件同数量失败；`bun run check` 通过；`bun run check:quick` 通过。
- 未运行与风险：未手动触发远端 workflow；90 分钟是纠正错误取消的上限，不缩短 Windows 测试本身耗时，后续可另切分/提速 desktop 影响面。
