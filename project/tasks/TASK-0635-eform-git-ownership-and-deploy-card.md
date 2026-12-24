---
id: TASK-0635
type: task
status: done
priority: P1
owner: packages/plugins/presets/eform-craft
requirement: REQ-0032
source: user-review-2026-12-10
related_requirement: [REQ-0032]
related_plan: []
related_tasks: [TASK-0480, TASK-0632, TASK-0633]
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

# eform 主控削权与 Git/部署归属重划

## 合同

- 来源与目标：REQ-0032；用户在 2026-12-10 实机复核中报告两处偏差——主控收到用户消息后自行解析附件并产出需求文档（与需求成员重复劳动），开发把已有基础资料实体（物料）实现成文本并声称系统无物料表。用户同时确认改法：主控除路由派发与环境勘察外不进行任何行为，除非用户明确指定或成员请求协助；Git 与源码准备整体外移给开发（「开发本身就应该有能拉取跟推送私有分支的能力」）。
- 用户决策（2026-12-10）：① Git 与源码准备一起外移；② 不再做远端 PR，本地把私有分支合入 `dev` 后推送 `dev`，推送成功且无冲突即进入前后端资源包构建；③ 构建成功后出具部署信息卡引导用户部署；④ 接手节补「接手开发只接续代码与本地验证，Git 写操作交用户或用户指定的获准执行者」；⑤ 单 Agent 模式暂不处理（当前无该场景）。
- 实现选择：主控 Prompt 改为封闭式定位（「全部工作是…」）＋「不做任何事，只传话」＋材料「原样转交路径」；工作流预检剥离全部环境执行动作；共享合同 Git 节主语由主控换成开发成员并删除远端 PR 步骤；部署成员由「操作测试服务器」改为「构建完整包＋出卡引导用户部署」；测试成员第二轮由「测试服务器验收」改为「部署后核对清单」。
- 做 / 不做：只改 `eform-craft` 的 Prompt、workflow、共享合同、清单/语言包/能力卡、README、验收案例、合同测试、REQ-0032 与记录/发布碎片；不改 demo 任意文件、不改 SDK/Schema/宿主、不动接手三条件与单 Agent 兜底、不动测试深度与成对回退 SQL 要求、不执行真实 Git 或模型调用。
- Given 用户发来带附件的二开需求；When 主控收到消息；Then 只派发给需求成员并原样转交材料路径，不解析、不摘要、不另写需求文档；已有记录不构成跳过派工的理由。
- Given 项目根为空目录且用户选择克隆；When 进入实施；Then 由开发成员执行克隆/拉取与后续全部 Git 操作，主控不亲自操作 Git。
- Given 本地测试通过且 `dev` 推送成功无冲突；When 进入交付；Then 部署成员从该提交构建完整前后端包，构建成功后出具部署信息卡引导用户部署，团队不连接、不替换、不重启测试服务器。

## 改动

- `agent/agents/eform.md`：定位句改封闭式；空目录段改为「源码准备与 Git 归开发成员」；「默认不代做」改为「不做任何事，只传话」并补「原样转交路径」；路由段补「不读代码决定是否派测试」；接手节补 Git 边界。
- `agent/workflows/studio.md`：§1 剥离环境执行动作；§3 补 Git 归属；§6 改为开发本地合入并推送 `dev`、不建远端 PR；§7 改为构建资源包与部署信息卡；交接/恢复节删「重建状态」并补「已有记录不构成跳过派工的理由」。
- `agent/operating-contract.md`：Git 节主语换为开发成员，删除远端 PR 步骤，补部署取 `dev` 推送后提交；测试与部署安全节改为「只交付资源包与部署信息卡，部署由用户执行」。
- `agent/agents/developer.md`：新增「Git 与源码准备」节；报告项补分支与提交/推送/合入结果。
- `agent/agents/deployer.md`：重写为构建完整包＋出卡引导用户部署，不连接、不替换、不重启服务器。
- `agent/agents/tester.md`：第二轮改为提供部署后核对清单，由用户核对。
- `plugin.json`、`locales/zh.json`、`locales/en.json`、`ability.json`、`README.md`：同步五角色职责与流程口径。
- `test/manifest.test.ts`、`test/acceptance-cases.md`：合同断言与验收案例同步（空目录改由开发执行、Git 边界去 PR、部署卡改构建后出卡）。
- `project/requirements/REQ-0032-eform-craft-aimes-customdev-team.md`：范围、Given/When/Then 与验收标准同步。
- `.github/release-notes/fragments/v0.1.6/task-0635-eform-git-ownership-and-deploy-card.md`：新增发布碎片。

## 验证

- 定向合同测试：`bun run test`（preset 目录）与包内 `bunx tsc --noEmit`。
- `bun run check:quick -- <改动文件>`；`git diff --check`。
- impact/全量/完整 root check 不主动执行；真实团队是否按新口径派工、开发是否自行完成 Git 集成、部署卡是否被用户顺利执行，仍需实机验收。

## 记录

- 2026-12-10：用户实机复核报告主控越权代做与物料误判为文本；确认主控只路由、Git 外移开发、去远端 PR、部署改为构建＋出卡，本轮按该口径改造 Prompt、合同、清单与测试。

## 2026-12-14 收尾

验收面：真实团队按新口径派工——开发只准备源码与本地分支、Git 集成（提交/推送/合入/推 dev）归部署、部署卡在构建成功后出卡并由用户执行。这次实跑据此关闭。

记录边界：本次以「系列整体实跑通过」为验收依据，未逐条重跑本 Task 验收面上的每个分支场景；随包文本合同只能证明指令在场且自洽，模型是否遵循由这次实跑背书。

状态变更：`verifying → done`。

本次无代码改动，未重跑定向测试（原记录结果见上）；全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan` 已于 2026-12-14 由用户在本仓执行通过。未推送、未发布。

### 实跑证据（`D://Coding//WorkSpace//Practice//xiaoai//121003`，2026-12-10 ~ 12-11）

该目录下 18 段会话覆盖 v2 正式团队从阶段 0 到阶段 8 的完整链路，三张表单（清场原始记录表 / IQC 来料检验报告 18542 AC 马达 / CT 检验记录 检1110）分别走完「需求 → 原型 → 原型部署 → 用户验收 → 硬化 → 完整路线测试 → 修复复验 → 全栈构建与执行单」。提交序列（项目仓）：`c3fd339` 清场原型 → `ea94f25` 清场硬化 → `5c1a064` 文档口径 → `fc20e45` IQC 原型 → `4f5c175` IQC 硬化（46 文件）→ `c6cee23` CT 原型；dev 合入 `04ed395` / `db09ff9` / `cc88441`。

两处硬化中开发都只改工作区、不做 Git 写；提交/推送/合入 dev 全由部署成员完成（`fc20e45` → `4f5c175` → 远端终态 `cc88441`，dev `db09ff9`，`git diff 121003 dev` 为空），并出执行单交用户执行——正是本条要求的分工。
