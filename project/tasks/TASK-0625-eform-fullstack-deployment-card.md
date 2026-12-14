---
id: TASK-0625
type: task
status: done
priority: P2
owner: packages/plugins/presets/eform-craft
requirement: REQ-0032
source: user-request-2026-11-30
related_requirement: [REQ-0032]
related_plan: []
related_tasks: [TASK-0480, TASK-0623, TASK-0624]
related_issues: []
related_bugs: []
execution: serial
branch: unassigned
worktree: unassigned（用户授权的当前 chenxvhua 主检出串行）
base_commit: 8d28daf1a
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

# eform 正式全栈部署固定信息卡

## 合同

- 来源与目标：REQ-0032；用户要求正式 eform 借鉴固定信息卡机制，必须涵盖前后端、数据库、资源替换、目标服务重启、菜单/按钮项及权限，不可退化为纯前端流程；禁止改动 demo。归属 Open-Forge-only。
- 实现选择：在 eform-craft 的 agent/docs 新增唯一部署卡模板，部署角色在 Team/单 Agent 模式交付前必须从插件资源读取；保留现有 instructionsPath 共享合同注入，构建 Skill 与工作流引用模板，不复制多套卡面，不新增宿主或 SDK 机制。当前 chenxvhua 串行单写者，无需 Worktree/并行。
- 输入 → 输出：dev 集成提交、实际构建/环境/授权/测试证据 → 固定结构信息卡；填清版本/阶段状态、环境与完整制品、备份/执行顺序、SQL、后端、前端、重启、菜单按钮权限、验收/回滚及未执行项。
- 做 / 不做：只改正式 eform 模板/部署入口、对应描述、必要说明/合同测试与发布记录；不改 demo 任意文件或其发布说明碎片，不实施通用防重复执行优化，不改主控/字段规则、真实目标工程、SDK/API/权限，不运行服务部署、数据库变更或真实 UI/模型。
- Given 已合入 dev 的正式候选，When 部署成员交付，Then 必须保留完整前后端制品合同，后端列明 JAR/依赖/资源映射，前端列明静态资源映射，配置来源/秘密排除、目标服务停止启动健康检查均可执行且有事实来源，不拿局部包冒充完整集成包。
- Given SQL 或菜单/按钮/权限变更，When 填卡，Then 记录版本化脚本、目标测试库非敏感标识、实际执行次序/授权执行者、备份/恢复/核验、菜单路由/子应用和动作权限关联；无变更标不适用并给原因，未知标待确认，不默认略过。菜单/按钮先核对已有项，按唯一标识更新/新增，不重复注册或扩大角色权限。
- Given 缺权限、资料或安全远程能力，When 交付，Then 仍提供固定卡与制品，受影响动作标未执行/阻塞并由用户或获准执行者处理；构建成功/已替换/已重启/已验收分别记录，不把计划当执行事实。
- 保留：dev 测试环境/完整集成包、备份回滚与测试成员验收、当前授权、DBX 只读/不执行 DDL 或写入、Nacos 永不写/凭据不输出、只重启目标服务/不动同机其他服务、生产排除。数据库变更按原 Skill 权限执行，不因模板获写权限；兼容性决定数据库与制品先后次序，不将卡面章节顺序强当通用迁移顺序，无法安全恢复时说明停止点、不假装回滚。
- 验证：先写旧预置上失败的模板/角色接线/全栈安全合同，再实现跑 eform-craft manifest 定向合同、包内 tsc/实际 build、ZIP 资源与源码一致性；根同规则 scoped Biome 检查改动 TS/JSON；check:quick、发布碎片汇编/校验和 diff 自审，提交前核对 demo 目录与既有 demo 发布碎片零改动。impact/全量/完整 root check 不主动执行。
- 人工验收：隔离授权会话给前后端/SQL/按钮权限变更任务，核对产出完整卡且无猜值/秘密/虚假已部署；另验无数据库变更、缺服务器权限、迁移不可逆和部署失败部分完成场景。本轮仅准备案例、不访问真实系统；文本/制品检查不证明模型效果。

## 交付

- 新增 `agent/docs/deployment-card.md` 唯一正式模板，固定十节覆盖版本/状态、目标/完整制品、备份/计划、SQL、后端、前端、重启、菜单按钮权限、验收回滚及未执行项。多项可重复表明细，无变更/未知不删章节；章节顺序与实际执行顺序分开。
- 部署 Prompt 明确 Team/单 Agent 交付前必须读取模板；构建 Skill 与工作流引用，manifest 部署责任、双语描述/能力卡、README、REQ-0032 和代表性验收案例同步。四成员共享合同 instructionsPath 未替换，权限/API/依赖及主控/字段规则未改。
- 失败基线：旧预置新增 3 项失败、旧 19 项通过。格式化/实现后，包内 Node runner `test/manifest.test.ts` 22/22 通过；覆盖真实 manifest 部署角色入口、资源存在/链接、固定章节与全栈字段、状态诚实性、SQL/权限/回滚边界。
- 包内 `bun run check`（tsc）与 `bun run build` 通过，生成 42 runtime files；ZIP CRC、31 份源资源一致性（JSON 语义/Markdown 字节）、新增模板入包、Federation 入口与共享合同注入均核对通过。未 staging 到 Desktop。
- 根 Biome includes 不覆盖 preset；用同一根规则的临时 scoped 配置实检本次 5 个 TS/JSON 文件，通过并格式化 1 个测试文件，临时目录已清理，不改仓库门禁。`check:quick` exit 0、全部 guards 通过；根 Biome 0 文件不能作为实际 lint 覆盖，实际证据为上述独立检查。
- 发布说明 task-0563 碎片已写并汇编 v0.1.5，`release-notes --check` exit 0（保留本版本既有条目数量/长度建议）；正文只新增本条。`git diff --check` 通过；demo 目录及既有 demo 发布碎片相对 HEAD diff 为空，demo 目录 status 为空，没有修改 demo。
- 自审：卡不退化为纯前端；SQL/制品顺序按兼容性确认，完整 JAR/依赖/前端成套，菜单先核对、按钮配置型/代码型分开，DBX/Nacos/角色授权边界不变。不可逆迁移/新写入不自动反向恢复，失败按各层实际状态与停止点交接。无独立评审，静态合同与制品不证明真实模型遵循。
- 未运行 impact、全量与完整 root check，按用户偏好不主动执行；未调用真实模型、Desktop、服务器/CustomDev/DBX/Nacos，不构建或部署真实 CustomDev，不执行真实 SQL、菜单配置或远程 Git。保持 verifying 等待模型/人工功能验收。
- 本地 chenxvhua 交付由承载本记录的原子提交绑定（integrated 仅指本地检出），不自动推送、发布或 staging 到 Desktop。

## 2026-12-14 收尾

验收面：前后端/SQL/按钮权限变更任务产出完整部署信息卡，卡面无猜值、无秘密、无虚假「已部署」。这次实跑覆盖主链路；卡面四个边界场景（无数据库变更、缺服务器权限、迁移不可逆、部署失败部分完成）未逐项单独存证，见下条边界说明。

记录边界：本次以「系列整体实跑通过」为验收依据，未逐条重跑本 Task 验收面上的每个分支场景；随包文本合同只能证明指令在场且自洽，模型是否遵循由这次实跑背书。

状态变更：`verifying → done`。

本次无代码改动，未重跑定向测试（原记录结果见上）；全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan` 已于 2026-12-14 由用户在本仓执行通过。未推送、未发布。

### 实跑证据（`D://Coding//WorkSpace//Practice//xiaoai//121003`，2026-12-10 ~ 12-11）

该目录下 18 段会话覆盖 v2 正式团队从阶段 0 到阶段 8 的完整链路，三张表单（清场原始记录表 / IQC 来料检验报告 18542 AC 马达 / CT 检验记录 检1110）分别走完「需求 → 原型 → 原型部署 → 用户验收 → 硬化 → 完整路线测试 → 修复复验 → 全栈构建与执行单」。提交序列（项目仓）：`c3fd339` 清场原型 → `ea94f25` 清场硬化 → `5c1a064` 文档口径 → `fc20e45` IQC 原型 → `4f5c175` IQC 硬化（46 文件）→ `c6cee23` CT 原型；dev 合入 `04ed395` / `db09ff9` / `cc88441`。

`IQC来料检验报告-18542AC马达-部署执行单.md` 四项齐全（前端包/后端 jar+lib 路径、菜单路由、服务器地址、SQL 正反向成对），阶段 8 门禁通过；清场表单另有同结构执行单（含五步行为引导）。四类边界场景（无 DB 变更、缺服务器权限、迁移不可逆、失败部分完成）本次实跑仍未出现，边界说明见上。
