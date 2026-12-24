---
id: TASK-0623
type: task
status: done
priority: P2
owner: packages/plugins/presets/eform-craft
requirement: REQ-0032
source: user-request-2026-11-30
related_requirement: [REQ-0032]
related_plan: []
related_tasks: [TASK-0480]
related_issues: []
related_bugs: []
execution: serial
branch: unassigned
worktree: unassigned（用户授权的当前主检出串行）
base_commit: 9f2ab28fd
read_paths: [packages/plugins/presets/eform-craft, project, .github/release-notes, apps/desktop/package.json]
write_paths: [packages/plugins/presets/eform-craft, project/tasks, project/requirements/REQ-0032-eform-craft-aimes-customdev-team.md, .github/release-notes]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# eform 主控职责与三种接手条件

## 合同

- 来源与目标：REQ-0032；用户确认主控默认协调而不代做，接手仅限用户明确要求、其他角色明确请求、其他角色异常崩溃导致无法正常接续完成任务三种情况。第三种主动兜底，不等待已崩溃角色请求，不新增用户批准门。
- 归属：Open-Forge-only。直接修改现有 Prompt/工作流及描述即可明确职责，不新增运行时状态机、共享规则副本或宿主机制；串行实施，无拆分/独立 Worktree 收益，留在用户当前 chenxvhua 检出，不切 main。
- 输入 → 输出：主控/工作流中的宽泛“辅助” → 明确执行边界、交接核对、阻塞路由及接手恢复规则；同步 manifest、locale、能力介绍、README、需求和验收案例。
- 做 / 不做：只处理已确认的主控优化；不改 demo、字段体系、通用防重复测试原则、部署卡、其他角色 Prompt、共享权限合同、SDK/宿主/工具。保留单 Agent 使用入口，职责分工针对团队模式，不因本次收紧而让单 Agent 无法执行用户任务。
- Given 正常团队任务，When 成员执行和交接，Then 主控传递原始材料、协调依赖并核对交接证据，不重新解析、实现、测试或部署；缺项/失败回责任角色，常规技术问题交成员，真实业务/授权歧义交用户。
- Given 用户明确要求或成员明确请求接手，When 主控继续具体子任务，Then 说明触发原因/范围/写域/接回角色，避免原成员同时写入；成员请求不扩大用户授权。
- Given 实际任务结果或运行状态表明成员异常崩溃且无法接续，When 主控恢复任务，Then 主动兜底，核对记录、产物、diff 和副作用后只续未完成部分；正常等待、耗时、普通报错或技术阻塞不算崩溃，状态不明不盲目重放副作用。
- 保留：项目身份与授权预检、共享合同、需求确认、本地行为测试、dev 集成、服务器验收、取消/拒绝及数据库/部署安全边界；接手不得扩大权限，不自行宣称未验证结果通过。
- 验证：先补旧文本上失败的定向合同，再修改并运行包内 manifest 合同、包内类型检查、check:quick；修改 plugin.json 后按插件规则运行该 preset build，并核对 ZIP 清单/Prompt/工作流/描述资源与源码一致。发布碎片按当前 0.1.5 汇编并校验。impact/全量/完整 check 按用户偏好不主动运行。
- 发布说明事实源补记：首次汇编发现 demo 最新说明仅在已提交正文，源碎片 task-0494 仍为旧版；为避免汇编回退已交付口径，需要将 HEAD 正文原文同步回该碎片后重新汇编，不改 demo 预置或原有说明内容。该源碎片同步初次被工具权限机制拦截；用户通过问答明确批准后已同步并重新汇编，最终正文相对 HEAD 仅新增本次 eform 一行，demo 既有说明原文保留。
- 人工验收：在获准隔离 Code 会话选择 eform-studio，正常任务不代做、两类明确请求可接手、崩溃无法续接时主动恢复；仅等待/普通错误不接管，恢复不重复提交/部署。真实模型与 Desktop 未获本次授权，不运行；文本测试与制品核对不证明真实模型遵循。

## 交付

- 已修改主控 Prompt、工作流、manifest 主控责任、中英文 locale、能力卡、README、REQ-0032 与待授权验收案例；未修改 demo 预置、其他成员 Prompt、共享合同、字段/部署规则、SDK 或宿主。
- 定向合同：旧文本 14 passed / 3 failed；修改后及格式化后均 17/17 passed。包内 `bun run check` 通过；`bun run build` 通过，产出 41 runtime files。ZIP CRC、30 份资源与源码（JSON 语义、Markdown 字节）一致及 Federation 入口核对通过。
- 根 Biome includes 未覆盖 preset，直接命令显示 0 文件；使用同一规则的临时 scoped 配置实跑本次 5 个 TS/JSON 文件，格式化 1 个测试文件，配置目录已清理，未改根门禁。
- `check:quick` 首轮仅 Task branch 元数据不符合 Task 分支命名而失败；本任务按用户授权留在 chenxvhua、未建 Task 分支，已将 branch 正确记为 unassigned，实际检出记录见合同。修正后 `check:quick` exit 0，全部 guards 通过；根 Biome 仍为 0 文件，实际 TS/JSON lint 证据来自上述单独 scoped 检查。
- 发布碎片已写，正文汇编和 `release-notes --check` exit 0（有当前版本条目数量/长度等建议）。发布源碎片过期问题经用户明确批准后已按现有 HEAD 正文同步，重汇编及 `--check` exit 0，最终正文只新增本任务条目，不修改 demo 既有说明。恢复为 verifying，等待真实团队人工验收。
- 自审：接手唯一规则在主控 Prompt，工作流引用；三种条件、不能从等待/普通报错推断崩溃、并发写域/结果不明副作用/取消授权、单 Agent 兼容与正式验证均保留。仅自审，无独立审查，不声称真实模型效果。
- 未运行：impact、全量和完整 check 按用户偏好未主动执行；真实模型/应用/CustomDev/远程环境未授权，未执行。本地 chenxvhua 交付由承载本记录的原子提交绑定（integration_status: integrated；非上游/远端集成），不推送、未 staging 到 Desktop 或发布。

## 2026-12-14 收尾

验收面：在获准的隔离 Code 会话里选 eform-studio，正常任务主控不代做、两类明确请求可接手、崩溃无法续接时主动恢复；仅等待与普通错误不接管，恢复动作不重复提交/部署。这次实跑据此关闭。

记录边界：本次以「系列整体实跑通过」为验收依据，未逐条重跑本 Task 验收面上的每个分支场景；随包文本合同只能证明指令在场且自洽，模型是否遵循由这次实跑背书。

状态变更：`verifying → done`。

本次无代码改动，未重跑定向测试（原记录结果见上）；全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan` 已于 2026-12-14 由用户在本仓执行通过。未推送、未发布。

### 实跑证据（`D://Coding//WorkSpace//Practice//xiaoai//121003`，2026-12-10 ~ 12-11）

该目录下 18 段会话覆盖 v2 正式团队从阶段 0 到阶段 8 的完整链路，三张表单（清场原始记录表 / IQC 来料检验报告 18542 AC 马达 / CT 检验记录 检1110）分别走完「需求 → 原型 → 原型部署 → 用户验收 → 硬化 → 完整路线测试 → 修复复验 → 全栈构建与执行单」。提交序列（项目仓）：`c3fd339` 清场原型 → `ea94f25` 清场硬化 → `5c1a064` 文档口径 → `fc20e45` IQC 原型 → `4f5c175` IQC 硬化（46 文件）→ `c6cee23` CT 原型；dev 合入 `04ed395` / `db09ff9` / `cc88441`。

主控按阶段路由派工 8 个阶段；阶段 5 澄清清单由主控转达用户并回收确认（A1–A11 与用户决定表）；阶段 7 缺陷只报告、交回开发修复，未代改；未出现主控越权 Git 或接手成员工作。
