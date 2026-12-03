---
id: TASK-0608
type: task
status: done
priority: P1
owner: quality
requirement: []
source: incident
related_requirement: [REQ-0002]
related_plan: []
related_tasks: []
related_issues: []
related_bugs: []
execution: parallel
branch: task/TASK-0608-bun-cache-recovery
worktree: /Users/devin/repos/open-forge-wt/task-0608-bun-cache-recovery
base_commit: ba9e3bf50
read_paths:
  - AGENTS.md
  - .github/actions/install-bun-dependencies/action.yml
  - scripts/quality/install-ci-dependencies.mjs
  - scripts/quality/ci-dependency-install.test.mjs
  - scripts/quality/quality-gates.test.mjs
write_paths:
  - .github/actions/install-bun-dependencies/action.yml
  - scripts/quality/install-ci-dependencies.mjs
  - scripts/quality/ci-dependency-install.test.mjs
  - scripts/quality/quality-gates.test.mjs
  - .github/release-notes/fragments/v0.1.6/task-0608-bun-cache-recovery.md
  - project/tasks/TASK-0608-bun-cache-recovery.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391, TASK-0548, TASK-0556, TASK-0557, TASK-0558, TASK-0559, TASK-0561, TASK-0563, TASK-0564, TASK-0565, TASK-0566, TASK-0567, TASK-0568, TASK-0569]
integration_status: integrated
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# Bun CI 依赖缓存损坏恢复

## 合同

- 输入 → 输出：首次 `bun install --frozen-lockfile` 失败或留下不完整 `node_modules` → 后续重试清理损坏缓存并强制重装，不能因“第二次退出码为 0”沿用半成品依赖树；已污染的 GitHub Actions 缓存键不再复用。
- 做 / 不做：只修共享 CI 依赖安装恢复路径、缓存键版本与合同测试；不升级依赖、不改 lockfile、不改变本地开发安装命令。
- 验证：安装脚本合同测试、质量脚本测试、`check:quick`；完整 `bun run check`。

## 交付

- 实际修改与验证：首次安装失败后现在先清理 Bun 下载缓存，再以 `--force` 重装，避免把失败 attempt 留下的半拷贝 `node_modules` 当作完成态；GitHub Actions 缓存键升级到 `bun-downloads-v2`，摆脱已污染的 Linux X64 缓存。合同测试与质量门契合计 117/117 通过；`bun install --frozen-lockfile --force --dry-run` 验证参数组合可执行；`check:quick` 通过；完整 `bun run check` 通过。为复用主工作区依赖建立的临时 `node_modules` 符号链接镜像已清理。
- 评审与集成：PR #115 已合并进 xquan，任务按集成结果收口。
- 未运行与风险：未在本地模拟 GitHub Actions 缓存恢复全过程；真实缓存键和安装恢复路径由 PR CI 验证。CI 首轮还验证了 action 清单声明头必须是 YAML 注释，该格式问题已修正。
- 人工验收：用户在会话级明确授权全自主开发、自测与全绿合并；本任务按已记录的自动化验证、CI 与 Review 结果收口。
- 发布：未授权。
