---
id: TASK-0636
type: task
status: done
priority: P1
owner: packages/plugins/presets/eform-craft
requirement: REQ-0032
source: user-request-2026-12-10（eform 正式团队 v2 设计草案，讨论定稿）
related_requirement: [REQ-0032]
related_plan: []
related_tasks: [TASK-0480, TASK-0622, TASK-0625, TASK-0635]
related_issues: []
related_bugs: []
execution: serial
branch: unassigned
worktree: unassigned（用户授权的当前主检出串行）
base_commit: unassigned
read_paths: [packages/plugins/presets/eform-craft, packages/plugins/presets/eform-demo, project, .github/release-notes, apps/desktop/package.json]
write_paths: [packages/plugins/presets/eform-craft, project/tasks, project/requirements/REQ-0032-eform-craft-aimes-customdev-team.md, .github/release-notes]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-10
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# eform 正式团队 v2：原型门禁前移与硬化改造

## 合同

- 来源与目标：REQ-0032；用户 2026-12-10 讨论定稿的 v2 设计草案。目标是把「原型」提升为可部署、用户可验收的第一等产物，把用户验收门禁前移到返工成本最低的时刻，硬化在原型代码上演进而不是推倒重写。
- 现状三个结构性问题：① 原型是消耗品——需求出展示稿，开发接手基本重写，UI 结构与字段语义在交接中丢失；② 交付止于卡——部署只出信息卡，实际动作全回用户手上，团队价值链在最后一步断掉；③ 验收压到最后——用户看到的是已经花完后端 + DB + 测试成本的成品，返工代价最高。
- 借 `eform-demo` 三点：原型即可执行的规格且能部署给用户看、单一集成者、交付末端有自动化动作（菜单注册 + 共享目录覆盖）。不借其「不做测试 / 不套正式工序」基调——新团队仍是正式团队，测试与 SQL 纪律保留。
- 输入 → 输出：`eform-craft` 现有五角色 Prompt / workflow / 共享合同 / 部署卡 / 19 份 Skill / 清单与合同测试 → 同一 preset 的 v2：需求交可部署原型、部署双路线、开发硬化阶段、测试双模式、主控状态机与门禁。
- 做 / 不做：只改 `eform-craft` 目录、REQ-0032 与发布碎片；不改 `eform-demo`、不改 SDK/Schema/宿主/API 版本、不删检查或放宽基线、不加忽略项、不执行远端 Git。并发结论：串行，单写域（同一 preset），无拆分收益，无需独立 Worktree。
- Given 用户提出二开需求；When 团队按 v2 流程推进；Then 需求先交可部署原型（Vue + 随包 JSON mock + qiankun 接入），部署成员自动部署到测试环境，用户验收成为硬门禁，不通过回原型下一版循环。
- Given 用户验收通过；When 开发进入硬化；Then 先出七维澄清清单交主控转达，确认后在原型代码上换数据层，保留 UI、路由与字段语义，不重写。
- Given 硬化完成且完整路线测试通过；When 部署交付；Then 构建完整包并出极简执行单（四项 + SQL 正反向必填 + 固定五步），不写具体服务名与备份步骤。
- 保留：三标识（`eform-craft` / `eform-studio` / `@eform`）、成员 ID 与 `@` 短名、五角色结构、19 份 Skill 内容与单点权威划分、`t_custom_` 命名与正反向 SQL 强制配套、测试环境/生产边界与最小授权。

## 改动

- `agent/operating-contract.md`：精简；Git 归属改为「源码准备与本地分支就位归开发（不提交不推送）、提交/推送/合入/推 dev 归部署」；新增「原型与 dev 单线」与「回滚基准是 dev」；测试与部署安全节改为双路线口径。
- `agent/agents/requirements.md`：新增「可部署原型交付标准」五条（入口与 bootstrap/mount/unmount、复用 `web-ui` build 脚本、base、qiankun 挂载、mock 随包 JSON）；新增阶段裁剪白名单（需求阶段不调用 CRUD/组织权限/分页/幂等/数据库/元数据/Lombok）；退回出 vN+1 只改被退回部分。
- `agent/agents/developer.md`：新增硬化前置澄清七维清单与「在原型上换数据层、不重写 UI、删 mock 注入路径」；Git 节改为只做准备与本地分支；报告补原型语义保留说明。
- `agent/agents/tester.md`：双模式互斥两节，第一段先读任务书 `route`；原型路线「不做」写成硬禁止（不写用例、不做交互测试、不写审视报告）；完整路线维持原深度。
- `agent/agents/deployer.md`：双路线（原型自动化 / 全栈极简执行单）；菜单只注册一次（脚本不查重，第 2..n 轮只覆盖前端包）；成为唯一 Git 集成者。
- `agent/agents/eform.md`：新增八阶段状态机与门禁核对表，三处判据不混用；删除「不做任何事，只传话」的绝对表述；接手节 Git 边界改指部署成员。
- `agent/workflows/studio.md`：按状态机重写（0 预检/单线 → 1 原型 → 2 原型部署 → 3 验收硬门禁 → 4 退回循环 → 5 澄清 → 6 硬化 → 7 完整测试 → 8 执行单），每份任务书必须声明 `route`。
- `agent/docs/deployment-card.md`：十区块整体废弃，重写为四项（构建产物路径、菜单路由、服务器地址、行为引导）+ SQL 正反向必填 + 固定五步，不写服务名与备份步骤。
- `agent/skills/build-release-and-rollback`、`qiankun-subapp-integration`、`requirements-design-to-delivery`：同步双路线、原型挂载与「原型可部署但非正式实现」。
- `scripts/aimes-add-menu.ps1`：新增随包脚本（与 demo 逻辑逐行一致，注释注明两边同步）。
- `plugin.json`、`locales/zh.json`、`locales/en.json`、`ability.json`、`README.md`、`package.json`：五角色职责与团队流程口径同步；preset 版本 0.2.0 → 0.3.0。
- `test/manifest.test.ts`：24 → 40 项，新增双路线、双模式、执行单四项 + SQL 必填、菜单去重、单线、澄清、阶段裁剪断言；`test/acceptance-cases.md` 重写为 20 条。
- `project/requirements/REQ-0032-eform-craft-aimes-customdev-team.md`：范围、Given/When/Then、验收标准与风险同步 v2 口径。
- `.github/release-notes/fragments/v0.1.6/task-0636-eform-craft-v2-prototype-gate.md`：新增发布碎片（`v0.1.5` 已打 tag 发布，按 README 只写碎片、不汇编、不改已发布正文）。

## 验证

- `bun run test`（preset 目录）：40/40 通过。
- `bun run check`（preset，`tsc --noEmit`）通过；`bun run build` 通过，产出 `release/eform-craft-0.3.0.vettapkg`，43 个运行时文件，已确认含 `scripts/aimes-add-menu.ps1` 与全部 19 份 Skill。
- 仓库根 `bun run check`（lint + 类型 + 守卫 + mobile lint）退出码 0；`node scripts/release/release-notes.mjs --check` 通过。
- 宿主侧 `apps/desktop/src/main/agent-teams/plugin-agent-presets.test.ts` 28/28 通过（队长提示词相对链接落地仍成立）。
- 人工验收入口：在获准 Code 会话按 `test/acceptance-cases.md` 第 1–11 条跑真实团队，重点看双模式是否串味、菜单是否被重复注册、验收门禁是否真的挡住硬化。

## 未运行与风险

- impact / 全量测试未跑（按根规则需用户批准后执行）；真实模型行为未验收，静态合同只证明文本合同存在。
- Git 归属从开发迁到部署是不兼容的行为变化：仍按旧口径写任务书的自建 Team 会与新规则冲突，需用户改绑/改任务书。
- 菜单脚本在 `eform-craft` 与 `eform-demo` 各带一份，靠注释约束同步，存在漂移风险；未加跨包一致性测试（避免 demo 改动牵动 craft 测试）。
- 执行单瘦身是刻意取舍：不再有备份步骤、未执行项表格与权限矩阵，回滚靠 dev 重建；若用户实际需要备份步骤需再加回。
- 原型路线依赖共享目录写权限与菜单凭据，缺任一项降级为执行单，等于回到半自动。

## 记录

- 2026-12-10：按 v2 设计草案完成 `eform-craft` 原地改造并提交（`1821da9bb`），preset 0.3.0；同日补建本 Task 与 REQ-0032 同步，状态置 `verifying`，等用户实机跑任务测试。

## 2026-12-14 收尾

验收面：按 `test/acceptance-cases.md` 第 1–11 条跑真实团队，重点看双模式（原型 / 全栈）是否串味、菜单是否被重复注册、验收门禁是否真能挡住硬化。这次实跑覆盖该链路；11 条用例未逐条单独存证，见下条边界说明。

记录边界：本次以「系列整体实跑通过」为验收依据，未逐条重跑本 Task 验收面上的每个分支场景；随包文本合同只能证明指令在场且自洽，模型是否遵循由这次实跑背书。

状态变更：`verifying → done`。

本次无代码改动，未重跑定向测试（原记录结果见上）；全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan` 已于 2026-12-14 由用户在本仓执行通过。未推送、未发布。

### 实跑证据（`D://Coding//WorkSpace//Practice//xiaoai//121003`，2026-12-10 ~ 12-11）

该目录下 18 段会话覆盖 v2 正式团队从阶段 0 到阶段 8 的完整链路，三张表单（清场原始记录表 / IQC 来料检验报告 18542 AC 马达 / CT 检验记录 检1110）分别走完「需求 → 原型 → 原型部署 → 用户验收 → 硬化 → 完整路线测试 → 修复复验 → 全栈构建与执行单」。提交序列（项目仓）：`c3fd339` 清场原型 → `ea94f25` 清场硬化 → `5c1a064` 文档口径 → `fc20e45` IQC 原型 → `4f5c175` IQC 硬化（46 文件）→ `c6cee23` CT 原型；dev 合入 `04ed395` / `db09ff9` / `cc88441`。

门禁逐阶段留下结论：阶段 2 六项门禁通过；阶段 3 原型部署（菜单 id=552、路由 `/home/custom-dev/iqc-inspection`）；阶段 4 用户回「通过」、验收基线 `fc20e45`；阶段 5 澄清关闭后才进阶段 6；阶段 6 硬化门禁（语义保留说明 + SQL 正反向成对）；阶段 7 首轮 81 项通过 + 1 项失败 + 6 个缺陷 → 修复 → 定向复验通过（残余 3 项待审计开关）；阶段 8 执行单门禁通过。`test/acceptance-cases.md` 的 11 条未逐条对号，见边界说明。
