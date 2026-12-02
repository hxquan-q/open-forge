---
id: TASK-0601
type: task
status: done
priority: P1
owner: packages/runtime-node
requirement: []
source: review-follow-up
related_requirement: [REQ-0028]
related_plan: []
related_tasks: [TASK-0600]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0601-fuzzy-replace-origin
worktree: 主工作区串行
base_commit: 74d1e1534
read_paths:
  - AGENTS.md
  - packages/runtime-node/AGENTS.md
  - packages/runtime-node/src/coding/tools/edit/
  - packages/runtime-node/test/coding-suite/edit/edit-runtime-contract.test.ts
write_paths:
  - packages/runtime-node/src/coding/tools/edit/
  - packages/runtime-node/test/coding-suite/edit/edit-runtime-contract.test.ts
  - packages/runtime-node/CHANGELOG.md
  - .github/release-notes/fragments/v0.1.6/task-0601-fuzzy-replace-origin.md
  - project/tasks/TASK-0601-fuzzy-replace-origin.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# edit 模糊替换保留原文

## 合同

- 来源与目标：修复 TASK-0600 Review 发现的 replaceAll 边界：模糊匹配替换不能把归一化后的整文件写回；精确/模糊混合出现时，错误提示计数与重试替换范围必须一致。
- 输入 → 输出：文件含 Unicode/行尾空白模糊命中及无关内容 → 只替换匹配范围，保留无关字符、行尾与 BOM/CRLF；文件同时含精确与模糊命中 → replaceAll 替换同一判定集合。
- 做 / 不做：只修 edit 精确文本匹配/替换映射和合同测试；不改变锚点批量编辑、不新增依赖、不改变显式 replaceAll 语义。
- Given / When / Then：给定模糊匹配周围有无关 typographic 字符和行尾空格，When exact/replaceAll 编辑命中，Then 无关内容逐字保留且 diff 基于真实原文；Given 同一 needle 同时有精确和模糊出现处，When 未开启或开启 replaceAll，Then 计数与替换集合一致。
- 保留：现有 CRLF/BOM、Unicode 容错、锚点前缀清理、唯一匹配拒绝、取消和失败不写文件语义。
- 验证：先补失败合同测试；运行定向测试、runtime-node 影响面、跨包 `test:changed`、完整 `bun run check` 与真实文件系统集成验收。

## 交付

- 实际修改与验证：模糊匹配现在通过归一化字符到原始 UTF-16 offsets 的映射定位命中范围，替换写回基于原始 LF 归一化内容，不再把整文件模糊归一化结果写回；精确命中存在时唯一性计数与 `replaceAll` 使用同一精确命中集合；无精确命中时使用同一模糊命中集合，单处 `replaceAll` 返回 `1 occurrence`。新增无关原文保留、精确优先一致、oldText 末尾空白边界、精确行尾空白保留合同测试。定向 31/31、runtime-node 影响面 261/261、`bun run test:changed`、`bun run check` 通过；真实文件系统集成验收中精确命中按原始边界替换且无关 typographic 字符与行尾空格逐字保留，10MB 级样本模糊准备峰值增量约 93MiB（较逐字符映射大幅降低）。
- 评审与集成：PR #108 已合并进 xquan，任务按集成结果收口。
- 未运行与风险：未做发布；空 oldText 非 replaceAll 的既有兼容行为未改变。
- 人工验收：用户在会话级明确授权全自主开发、自测与全绿合并；本任务按已记录的自动化验证、CI 与 Review 结果收口。
- 发布：未授权。
