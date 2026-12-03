---
id: TASK-0603
type: task
status: done
priority: P2
owner: scripts/release
requirement: []
source: review-follow-up
related_requirement: [REQ-0028]
related_plan: []
related_tasks: [TASK-0602]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0603-release-fragment-check
worktree: 主工作区串行
base_commit: e07a64b
read_paths:
  - AGENTS.md
  - .github/release-notes/README.md
  - scripts/release/release-notes.mjs
  - scripts/release/release-notes.test.mjs
write_paths:
  - scripts/release/release-notes.mjs
  - scripts/release/release-notes.test.mjs
  - .github/release-notes/README.md
  - docs/dev/agent-rules/delivery.md
  - .github/release-notes/fragments/v0.1.6/task-0603-release-fragment-check.md
  - project/tasks/TASK-0603-release-fragment-check.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# 发布说明暂存碎片校验

## 合同

- 来源与目标：修复 TASK-0602 Review 发现的 harness 缺口：`fragments/v0.1.6` 已形成下一版本暂存区，但 `release-notes.mjs --check` 只按 Desktop 当前版本校验，未来版本碎片格式错误不会被门禁发现。
- 输入 → 输出：任意 `fragments/v<semver>/` 下存在非法小节或空小节 → `release-notes.mjs --check` 报错；合法暂存碎片不影响当前版本正文汇编和已发布版本保护。
- 做 / 不做：只扩展碎片格式扫描与 README 规则说明；不改动版本号、不汇编 v0.1.6、不改变发布流程/tag 权限。
- Given / When / Then：给定当前版本是 0.1.5 且存在未来 0.1.6 非法碎片，When 运行 `--check`，Then 校验失败并指出碎片路径；Given 碎片合法，Then 当前版本既有校验结果不变。
- 保留：当前版本正文存在性、标题/日期/tag 一致性、已发布说明不可改、当前版本碎片汇编一致性与手写正文保护。
- 验证：先补失败单测；运行 release-notes 定向测试、影响面、`test:changed` 与完整 `bun run check`。

## 交付

- 实际修改与验证：`release-notes.mjs --check` 现在扫描所有版本碎片目录，当前版本之外仅做格式校验；补充未来版本非法/合法碎片单测，更新 README 与 v0.1.6 暂存碎片。`release-notes.test.mjs` 27/27；真实仓库 `--check` 通过；`check:quick` 通过；Review 修复后 `test:impact` 997/997、`test:changed` 与完整 `bun run check` 均通过。
- 评审与集成：PR #110 已合并进 xquan，任务按集成结果收口。
- 未运行与风险：未做版本 bump、未汇编 v0.1.6、未发布；未来版本碎片只校验格式，是否进入正文仍由版本切换时的既有汇编流程决定。
- 人工验收：用户在会话级明确授权全自主开发、自测与全绿合并；本任务按已记录的自动化验证、CI 与 Review 结果收口。
- 发布：未授权。
