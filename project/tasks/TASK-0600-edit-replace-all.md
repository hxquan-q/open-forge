---
id: TASK-0600
type: task
status: done
priority: P1
owner: packages/runtime-node
requirement: []
source: upstream-follow-up
related_requirement: [REQ-0028]
related_plan: []
related_tasks: []
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0600-edit-replace-all
worktree: 主工作区串行
base_commit: 0761f826e
read_paths:
  - AGENTS.md
  - packages/runtime-node/AGENTS.md
  - packages/coding-agent/AGENTS.md
  - packages/runtime-node/src/coding/tools/edit/
  - packages/coding-agent/src/extensions/events/tool-event-data.ts
  - packages/coding-agent/src/model-context/system-prompt-policy.ts
write_paths:
  - packages/runtime-node/src/coding/tools/edit/
  - packages/runtime-node/test/coding-suite/edit/edit-runtime-contract.test.ts
  - packages/runtime-node/CHANGELOG.md
  - packages/coding-agent/src/extensions/events/tool-event-data.ts
  - packages/coding-agent/src/model-context/system-prompt-policy.ts
  - .github/release-notes/fragments/v0.1.6/task-0600-edit-replace-all.md
  - project/tasks/TASK-0600-edit-replace-all.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# edit 精确文本 replaceAll

## 合同

- 来源与目标：跟进上游 `openvetta/open-vetta` commit `b7aebd029`，让 edit 精确文本模式支持 `replaceAll`，减少模型对多处相同文本逐个编辑的重复工具调用。
- 输入 → 输出：`oldText` 出现多处且 `replaceAll: true` → 一次替换全部出现处并报告处数；空 `oldText`、锚点模式混用或未显式开启 → 按现有精确/原子语义拒绝。
- 做 / 不做：只覆盖单文件精确文本 replaceAll、工具 schema/描述/事件输入与系统提示；不实现跨文件替换，不改变锚点批量编辑的原子语义。
- Given / When / Then：给定同一文件多处相同标识符，When edit 传 `replaceAll: true`，Then 全部替换一次写入并返回准确计数；Given 多处匹配但未开启，Then 报错并提示 replaceAll。
- 保留：不破坏现有 edit schema、事件顺序、取消和错误语义；不新增依赖。
- 验证：上游契约测试适配后先运行定向测试，再跑 runtime-node/coding-agent 影响面与完整 check。

## 交付

- 实际修改与验证：适配上游 `b7aebd029` 但保留本 fork 锚点编辑架构；`EditToolInputSchema`、事件输入、工具描述、系统提示与运行时执行链新增 `replaceAll`。精确文本模式可替换单文件全部出现处并返回准确计数；未开启时重复匹配报错会提示 `replaceAll: true`；空或经锚点前缀清理后为空的 `oldText`、锚点模式混用均不写文件。合同测试 28/28、runtime-node 影响面 258/258、完整 `bun run check` 通过；另构建 runtime-node 后用真实文件系统执行集成验收：3 处替换返回 `Successfully replaced 3 occurrences`，文件内容精确匹配，未开启路径明确提示 replaceAll。
- 评审与集成：PR #107 已合并进 xquan，任务按集成结果收口。
- 人工验收：用户在会话级明确授权全自主开发、自测与全绿合并；本任务按已记录的自动化验证、CI 与 Review 结果收口。
- 发布：未授权。
