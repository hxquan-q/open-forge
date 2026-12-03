---
id: TASK-0602
type: task
status: done
priority: P1
owner: packages/runtime-node
requirement: []
source: review-follow-up
related_requirement: [REQ-0028]
related_plan: []
related_tasks: [TASK-0600, TASK-0601]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0602-edit-mixed-line-endings
worktree: 主工作区串行
base_commit: a5371c3
read_paths:
  - AGENTS.md
  - packages/runtime-node/AGENTS.md
  - packages/runtime-node/src/coding/tools/edit/
  - packages/runtime-node/test/coding-suite/edit/edit-runtime-contract.test.ts
write_paths:
  - packages/runtime-node/src/coding/tools/edit/edit-text.ts
  - packages/runtime-node/test/coding-suite/edit/edit-runtime-contract.test.ts
  - packages/runtime-node/CHANGELOG.md
  - .github/release-notes/fragments/v0.1.6/task-0602-edit-mixed-line-endings.md
  - project/tasks/TASK-0602-edit-mixed-line-endings.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# edit 保留混合换行原文

## 合同

- 来源与目标：修复 TASK-0601 Review 遗留：混用 LF/CRLF 的文件被 exact edit 命中后，未命中行也会统一成同一种换行，且展示 diff 看不到这些隐式改动。
- 输入 → 输出：混合 LF/CRLF 文件 → 只替换命中范围；未命中行的原始 LF/CRLF 字节逐字保留；替换文本中的新行按文件首选行尾写入；纯 LF/纯 CRLF、BOM、fuzzy 映射和 replaceAll 行为保持不变。
- 做 / 不做：只修 exact edit 的 LF 归一化逆映射与合同测试；不改变匹配规则、锚点批量编辑、diff 展示格式，不新增依赖。
- Given / When / Then：给定文件同时包含 LF 与 CRLF 行，When exact 或 fuzzy 命中其中一段，Then 未命中 LF/CRLF 行保持原字节，返回内容不含未展示的换行改写；Given 替换文本包含新行，When 写入，Then 新行使用文件首选行尾。
- 保留：TASK-0601 的精确优先、模糊原文保留、oldText 末尾空白边界、BOM/CRLF、唯一性拒绝、replaceAll 计数与失败不写文件语义。
- 验证：先补失败合同测试；运行定向测试、runtime-node 影响面、跨包 `test:changed`、完整 `bun run check` 与真实文件系统集成验收。

## 交付

- 实际修改与验证：LF 归一化现在记录 CRLF 压缩位置并把命中范围映射回原始文件边界；写回内容直接拼接原始文件，未命中行的 LF/CRLF/孤立 CR 字节不再被统一转换，替换文本新增行仍按文件首选行尾写入。新增混合 LF/CRLF exact、fuzzy、replaceAll、多处替换、命中范围自身跨 CRLF 与孤立 CR/LF 碰撞的合同测试。定向 38/38、runtime-node 影响面 268/268、`bun run test:changed`、`bun run check`、runtime-node build 通过；真实文件系统集成验收中混合换行替换输出与预期逐字节一致，diff 只展示命中的 `target` 行，孤立 CR/LF 碰撞场景保留两个逻辑换行。
- 评审与集成：PR #109 已合并进 xquan，任务按集成结果收口。
- 未运行与风险：最终 `test:changed` 与完整检查均通过；首次运行中既有 `conversation-file-lock` 心跳用例曾在高并发负载下出现一次 ENOENT 竞态，定向复跑与完整复跑均通过，该锁竞争测试与本次 edit 改动无调用关系。未做发布。
- 人工验收：用户在会话级明确授权全自主开发、自测与全绿合并；本任务按已记录的自动化验证、CI 与 Review 结果收口。
- 发布：未授权。
