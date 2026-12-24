---
id: TASK-0629
type: task
status: done
priority: P2
owner: packages/skill-presets
requirement: REQ-0034
source: user-request-2026-12-01
related_requirement: [REQ-0034]
related_plan: []
related_tasks: []
related_issues: []
related_bugs: []
execution: serial
branch: unassigned
worktree: unassigned（主工作区串行）
base_commit: a9ea0bff1
read_paths: [packages/skill-presets, apps/desktop/src/shared/i18n/locales, project/requirements/REQ-0034-delegation-mechanism.md]
write_paths: [packages/skill-presets, apps/desktop/src/shared/i18n/locales/zh/skills.json, apps/desktop/src/shared/i18n/locales/en/skills.json, project/tasks, project/requirements/REQ-0034-delegation-mechanism.md]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# AP 手册的默认触发与团队按需参考边界

## 合同

- 归属：Open-Forge-only。来源为 REQ-0034 的默认会话与指定团队不争夺编排权原则，以及用户本轮明确认可的「团队按自身流程执行、按需使用 AP」口径。本任务是后续资产维护，不扩大 TASK-0486 原 P2 软件实现范围。
- 输入 → 输出：`ap-router`、`ap-dev`、`ap-test` 的摘要及默认流程指令 → 默认 Code 会话自动适用；已指定 Agent/团队的会话及成员任务可按需辅助当前环节，不重排流程、改变职责或追加工序，冲突时自身明确约束优先。同步内置清单回退描述和中英文技能发现说明。
- 做 / 不做：只改上述 Prompt/描述、配套资源合同测试与记录；不改 Agent/宿主/权限/能力过滤/运行代码，不改 demo 第一项修复，不改其他 AP 手册。主检出串行，保留其他已有改动，不提交、不操作远端。
- Given 未指定 Agent/团队的默认 Code 会话发起开发需求，When 选择 AP 手册，Then 保留默认路由、计划行、开发和测试环节的原有方法。
- Given 已指定 Agent/团队的会话或成员任务，When 按需使用三份 AP 手册辅助当前环节，Then 不因参考手册而补 AP 计划行、重跑分级或扩大自测/操作测试；原 Agent/团队的流程、职责、输出和明确约束优先。适用边界在选择技能前可见的摘要与正文中均明确，不一律禁用 AP。
- 方案：直接收敛触发文案并给正文默认步骤限定适用范围；无运行代码或职责混乱，不做重构，不引入新机制。
- 验证：先新增随包指令/多语言描述合同，在旧资产上见红；修正后跑单文件定向 Vitest、Skill frontmatter 与文件级 `check:quick`。文本合同仅证明发出的规则一致，不证明模型必然遵循；不运行真实模型、UI、impact、全量测试、完整 check 或无关构建。
- 发布：Desktop 仍为 0.1.5 且本地已有 v0.1.5 tag，既有发布说明状态不一致；不改已发布正文、不擅自升版本。候选说明：明确 AP 手册的适用范围，默认 Code 会话保留自动编排，已指定 Agent/团队的会话可按需参考当前环节，但不覆盖自身流程、职责和明确约束。

## 交付

- 实施：三份 AP 手册的摘要与正文均明确默认执行/团队按需参考两种用法，`ap-dev`/`ap-test` 的第 0 步只对默认 Code 主会话生效，不把已指定 Agent/团队送回 AP 路由或补计划行。保留默认分级、载体分工、增量开发和分钟级测试方法；团队可按需参考但自身明确约束优先。
- 技能发现：同步 `skills-manifest.json` 回退描述及 `zh/en/skills.json` 三项说明，无运行代码、权限或能力配置变化。没有修改 demo 第一项修复及其他 AP 手册。
- 红绿：新 `test/ap-scope.test.mjs` 在旧资产上 9/9 失败；修改后包内 `bun run test -- test/ap-scope.test.mjs` 9/9 通过。用例只验证随包指令及中英文描述合同，不证明模型行为。
- 检查：Skill frontmatter 79 文件通过；Task 索引与执行合同通过（559 Task、0 warning）。文件级 `check:quick` 最终仍被两项存量问题阻断：`WAIVER-0008` 于 2026-11-30 到期、0.1.5 发布说明已有 tag 但日期为待定且正文与 tag 不一致；其他守卫通过。Biome 输出 `Checked 0 files`，不据此声称这些资产完成 lint。
- 自审：核对三份手册默认流程与按需参考边界、入口摘要及两种语言无旧的「任何开发任务都接管」口径；Task 独立分支未分配（实际在已有 `chenxvhua` 主检出串行），未改变现有分支、提交或访问远端。
- 未运行：真实模型和 UI 验收、impact、全量测试、完整 check、无关构建；原因分别为未获实机/付费授权及用户约定的独立重验证范围。下次新会话应分别验证默认 Code 自动流程、指定团队按需参考和明确禁止操作测试的成员不被扩展工序。
- 发布：候选说明见合同，等待下个未发布版本确认；本次没有改写任何已发布 Release Notes 或提升版本。

## 2026-12-14 收尾
- 门禁已解除：`WAIVER-0008` 已由 2026-11-30 归档提交改为 `status: resolved`；`check-waivers.mjs` 只对 active 判过期，实测 exit 0，针对本 Task 的 `bun run check:quick` exit 0（先前两项存量阻断——waiver 到期与 v0.1.5 tag 说明不一致——均已不存在）。
- 发布说明：候选说明已落为未发布版本 v0.1.6 碎片 `.github/release-notes/fragments/v0.1.6/task-0629-ap-skill-team-scope.md`（`## 改进`，一条），未改 v0.1.5 已发布正文、未升版本。
- 状态：blocked → done，integration_status → integrated（源码改动已于 2026-12-01 由 `429a34a95` 本地提交、门禁复验通过）。先前的工程验证（合同 9/9、Skill frontmatter 79 文件、索引 559 Task 0 warning）继续有效；真实模型行为验收、impact/全量/完整根 check 按用户约定另行决定，未据此宣称已完成实机验收。未推送、未发布。
