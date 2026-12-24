---
id: TASK-0630
type: task
status: done
priority: P2
owner: packages/plugins/presets/eform-craft
requirement: REQ-0032
source: user-request-2026-12-09
related_requirement: [REQ-0032]
related_plan: []
related_tasks: [TASK-0480, TASK-0623, TASK-0624, TASK-0625, TASK-0626, TASK-0627]
related_issues: []
related_bugs: []
execution: serial
branch: unassigned
worktree: unassigned（用户授权的当前 chenxvhua 主检出串行）
base_commit: afb74fd15
read_paths: [packages/plugins/presets/eform-craft, project, .github/release-notes, apps/desktop/package.json]
write_paths: [packages/plugins/presets/eform-craft, project/tasks, project/requirements/REQ-0032-eform-craft-aimes-customdev-team.md, .github/release-notes]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-09
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# eform 操作审计 Skill 整编真实审计平台合同

## 合同

- 来源与目标：REQ-0032；用户提供 AIMES CustomDev《表单操作审计 · 接口与接入说明》（2026-12-09 版）及配套 1208/1209 正反 SQL 与数据库变更登记，要求把正式 eform 的 `operation-audit-domain` Skill 从通用方法论更新为既有审计平台的接入合同。禁止改动 eform-demo。归属 Open-Forge-only。
- 实现选择：保持 Skill 名、目录与 plugin 级共享路径不变，只整编正文与触发描述；触发面从「仅明确新增/修改审计功能」扩展到「给表单接入审计」这一更常见入口。平台合同（注册表驱动、调用方查开关、成败都留痕、独立事务、枚举、批量/明细路径、头透传、快照、只增不改不删）收编进唯一正文，不复制接入文档全文，不新增宿主/SDK 机制；具体接口路径、DTO 字段名、表名列名等实现细节留给目标项目文档与源码，Skill 只固定语义与红线，避免第二事实源漂移。
- 做 / 不做：只改正式 eform 审计 Skill 正文、requirements/developer/studio 触发行、电子签/用户元数据/项目事实三处交叉引用、README、验收案例、合同测试与发布记录；不改 demo 任意文件及其发布碎片，不改其他领域 Skills、SDK/Schema/权限/API 版本，不修改 AIMES 业务工程，不执行真实 SQL/部署/模型调用。
- Given 用户要求给某表单加审计；When 需求/开发处理；Then 按平台合同接入：formCode 先注册（写入后不可改）且注册 SQL 配对回退脚本，调用方先查开关为真才上报（记录接口纯写、不判开关），成功与失败都留痕、失败时错误码与原因写备注（唯一承载位），审计写入独立事务不随业务回滚；操作类型用项目枚举不散写数字。
- Given 批量或字段明细场景；When 开发实现；Then 批量一次查开关一次写入、不在循环里逐条查/写，修改字段明细只挂修改操作且仅单条接口承载；组织/人员/时间由服务端按请求头与服务器时间写入，跨服务透传请求头；快照字段不随主数据改名回写，记录表只增不改不删，纠正补新记录。
- Given creator/modifier 元数据、电子签或纸面签字栏；When 判断触发；Then 仍不触发审计，保持负向边界；项目事实 Skill 中「未证明普通 CRUD 有统一审计平台」的旧结论按用户确认的平台落地事实修正，其余普通 CRUD 不默认引入日志。
- 验证：先改合同测试新标记在旧预置上失败（红），再实现跑 eform-craft 定向合同 26/26、包内 tsc、实际 build 及 ZIP 资源与源码一致性、合同标记在制品内存在；check:quick 通过（v0.1.5 存量建议性提示保留，非本次引入）；提交前核对 demo 目录与既有 demo 发布碎片零改动。impact/全量/完整 root check 不主动执行。
- 人工验收：隔离授权会话给「给 XX 表单接入操作审计」任务，核对需求确认审计操作与业务标识、开发按查开关→上报（含失败 remark）路径实现、测试覆盖成败两分支；静态文本合同不证明真实模型遵循。

## 交付

- 重写 `agent/skills/operation-audit-domain/SKILL.md`：平台合同（不自建）、注册、开关、成败留痕/独立事务、枚举 10 项、字段合同、批量与明细路径、快照与只增不改不删、需求确认清单与验证口径；触发描述覆盖「接入」与「新增/修改」两入口，保留元数据/电子签/纸面签字栏负向边界与旧演示协议排除。
- 同步：requirements/developer Prompt 与 studio 工作流的审计触发行；电子签、用户元数据 Skill 的跳转行；项目事实 Skill 两处（平台已落地 + 实现前复核）；README Skill 映射表行；验收案例第 4 条按平台合同改写。
- 合同测试：审计 Skill 断言组从 3 个旧标记换为 11 个新标记（平台、唯一权威依据、写入后不可改、为真才上报、成败留痕、remark 承载、独立事务、纸面签字栏、循环禁令、只增不改不删、不自建）；失败基线旧预置 1 项失败/25 项通过，实现后 26/26。
- 包内 `bun run check`（tsc）与 `bun run build` 通过，生成 42 runtime files；ZIP 内 7 份本次涉及运行时资源与源码逐一 MATCH，5 个合同标记在包内正文存在；README/验收案例为仓库内开发文件，不在 vettapkg 运行时清单（与上一版本一致），未 staging 到 Desktop。
- `check:quick` exit 0，全部守卫通过；发布碎片 task-0630 已写入 `fragments/v0.1.6` 待发批次（当前 Desktop 版本仍 0.1.5、v0.1.6 正文未汇编，汇编随版本推进进行，不提前汇总他人碎片）；`git diff --check` 通过，demo 目录及既有 demo 发布碎片相对 HEAD diff 为空，没有修改 demo 与他人未提交改动。
- 未运行 impact、全量与完整 root check，按仓库约定不主动执行；未访问真实模型、Desktop 运行实例、AIMES 服务器/数据库/Nacos/Codeup，不执行真实审计注册或上报。保持 verifying 等待真实团队/模型验收。
- 本地 chenxvhua 交付由承载本记录的原子提交绑定（integrated 仅指本地检出），不自动推送、发布或 staging。

## 日志

- 2026-12-09：用户三次同步接入文档更新（初版 6 操作/失败不留痕 → 1209 扩展 10 操作/结果批次物料设备字段明细 → 失败留痕语义反转+独立事务），本轮按最终版实现；文档再变更时以目标项目为准复核并另起增量。

## 2026-12-14 收尾

验收面：给指定表单接入操作审计时，需求确认审计操作与业务标识、开发按「查开关 → 上报（含失败 remark）」路径实现、测试覆盖成败两分支。这次实跑据此关闭。

记录边界：本次以「系列整体实跑通过」为验收依据，未逐条重跑本 Task 验收面上的每个分支场景；随包文本合同只能证明指令在场且自洽，模型是否遵循由这次实跑背书。

状态变更：`verifying → done`。

本次无代码改动，未重跑定向测试（原记录结果见上）；全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan` 已于 2026-12-14 由用户在本仓执行通过。未推送、未发布。

### 实跑证据（`D://Coding//WorkSpace//Practice//xiaoai//121003`，2026-12-10 ~ 12-11）

该目录下 18 段会话覆盖 v2 正式团队从阶段 0 到阶段 8 的完整链路，三张表单（清场原始记录表 / IQC 来料检验报告 18542 AC 马达 / CT 检验记录 检1110）分别走完「需求 → 原型 → 原型部署 → 用户验收 → 硬化 → 完整路线测试 → 修复复验 → 全栈构建与执行单」。提交序列（项目仓）：`c3fd339` 清场原型 → `ea94f25` 清场硬化 → `5c1a064` 文档口径 → `fc20e45` IQC 原型 → `4f5c175` IQC 硬化（46 文件）→ `c6cee23` CT 原型；dev 合入 `04ed395` / `db09ff9` / `cc88441`。

审计接入有实际提交：`97b7f99`（操作类型扩至 10 种，新增操作结果、批次、物料/设备与修改字段明细）、`8b05214`（审计写入改独立事务，业务失败也留痕）；IQC 硬化 `4f5c175` 注册 `AuditFormCodes` 与组织隔离。**残余**：测试环境审计开关未开启，清场证据清单第 9 节仍把「审计真实落库与字段明细」「开关生效」列为待验证 3 项——本次覆盖「接入实现与静态语义」，不覆盖「开关开启后的落库实测」。

**2026-12-14 追加（用户实机试用）**：用户确认「操作审计试过了，是可用的，主体功能能跑通」——审计开关开启后创建 / 修改 / 删除的留痕在真实表单上跑通。此前并列的「审计真实落库与字段明细」「开关生效」两项待验证状态据此关闭；本轮不逐项核对字段明细粒度（申请人、修改字段列表等细目未逐条比对），需要时按表单再抽查一次即可。
