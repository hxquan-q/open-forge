---
id: TASK-0624
type: task
status: done
priority: P2
owner: packages/plugins/presets/eform-craft
requirement: REQ-0032
source: user-request-2026-11-30
related_requirement: [REQ-0032]
related_plan: []
related_tasks: [TASK-0480, TASK-0623]
related_issues: []
related_bugs: []
execution: serial
branch: unassigned
worktree: unassigned（用户授权的当前 chenxvhua 主检出串行）
base_commit: 0f9d00f09
read_paths: [packages/plugins/presets/eform-craft, packages/plugins/presets/eform-demo/agent/docs/field-specification.md, project, .github/release-notes, apps/desktop/package.json]
write_paths: [packages/plugins/presets/eform-craft, project/tasks, project/requirements/REQ-0032-eform-craft-aimes-customdev-team.md, .github/release-notes]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# eform 需求字段类型采用实体语义优先两步法

## 合同

- 来源与目标：REQ-0032；用户要求以 demo 两步法为蓝本优化正式 eform 需求/原型角色的字段判型，明确禁止改动 demo。归属 Open-Forge-only。
- 输入 → 输出：需求角色现有调用字段 Skill、类型表与原件标记映射 → 每字段先判断实体引用，再仅给确认非实体字段分配标准类型；介质不决定类型，单属性不降文本，同一实体的属性关系保持一致。
- 实现选择：直接修改现有唯一字段 Skill，需求 Prompt/工作流和需求闭环仅引用流程，不复制第二份类型表；无需重构宿主或新建判型运行时代码。当前 chenxvhua 串行单写者，无并行收益、不创建独立 Worktree。
- 做 / 不做：修改正式 eform 字段 Skill 与必要入口、说明、文本合同/验收案例和发布说明；不修改 eform-demo 任何文件，不修改部署、主控接手规则、其他领域 Skills、真实 Schema/数据、SDK、Manifest Schema 或依赖。
- Given 纸质/手填或 Excel 表单仅有品名，When 判型，Then 先识别物料引用而非因缺编码/自由文本外观判 string；工序编码/名称经确认属于同一实体时记录同一引用的属性，不凭标签相似合并无关字段。
- Given 字段非实体引用，When 第二步，Then 按现有 string/Integer/BigInt/BigDecimal/Boolean/date/datetime/time 与集合/枚举合同判定，批号前导零保留；不引入 demo number/object 作为正式类型。
- Given 实体意图不明或具体映射缺失，When 需求/原型形成规格，Then 分别标待确认或目标类型待验证，不猜 class 名、不降成文本；Schema 核验不是业务语义判型的前置条件，具体表关系/列/Entity/DTO/API 在实现映射时按既有合同核实，必要只读访问仍需授权。
- 保留：附件解析先于需求闭环，单一字段规格/F# 非展示、正式 classXxx 类型命名与关系证据、安全/精度/空值、元数据边界、signature 双触发及原有主控/测试/部署流程。
- 验证：先加旧文本上失败的定向合同，再修改并运行 eform-craft manifest 合同及包内类型检查；必要构建验证 Skill 已装入 vettapkg，核对 Prompt/Skill/工作流与源码一致。按根 Biome 原规则 scoped 检查测试文件，执行 check:quick 和发布说明汇编校验，提交前核对 eform-demo 的 diff/status 均为空。不自动执行 impact/全量/完整 check、真实模型或数据库访问。
- 人工验收：隔离获准会话分别用单列手填品名、多属性实体、业务含义不明和纯编码/数值/日期字段验证结果；原型按同一规格表达引用与展示属性，不把虚构形状当真实 API。案例可准备，本次不调用真实模型、不启动 Desktop。

## 交付

- 已修改正式字段 Skill 为两步顺序及实体映射分阶段合同；需求成员 Prompt、需求闭环和工作流仅引用方法；README、REQ-0032、代表性验收案例与发布说明同步。未新增正式类型或运行时分类器，未改主控、部署或其他领域规则。
- 失败基线：新增两项合同在旧文本上失败，旧 17 项通过。格式化并修改后，`bun ../../../../scripts/quality/run-vitest.mjs --run test/manifest.test.ts` 19/19 通过；覆盖 manifest 需求入口、Skill 顺序、单属性/介质/同实体属性、语义/映射不确定性、原型交接及既有合同。
- `bun run check`（eform-craft 包内 tsc）和 `bun run build` 通过。生成 eform-craft-0.2.0.vettapkg，41 runtime files；CRC、30 份运行资源与源码（JSON 语义、Markdown 字节）一致及 Federation 入口核对通过，未 staging 到 Desktop。
- 根 Biome 配置不覆盖 preset；使用根同一规则的临时 scoped 配置实检本次测试 TS 文件并格式化，通过后临时目录已清理，未改门禁配置。`check:quick` exit 0，全部 guards 通过（根 Biome 0 文件，实际 lint 证据为单独 scoped 检查）。
- 已写 task-0562 发布碎片并汇编 v0.1.5 正文；`release-notes --check` exit 0，当前版既有条目数量/长度等建议保留。正文只新增本次正式 eform 条目，没有改 demo 说明或其源碎片。
- 自审核对了实际 diff、类型与映射边界、签名/元数据兼容、Skill 单一事实源和原型交接；没有独立审查或真实模型效果证据。提交前 `git diff --exit-code HEAD -- packages/plugins/presets/eform-demo .github/release-notes/fragments/v0.1.5/task-0494-aimes-form-demo-team.md` 成功且 demo 目录 `git status --short` 为空，demo 未改动；`git diff --check` 通过。
- 未运行 impact、全量与完整 root check，遵循用户偏好；未调用真实模型、Desktop、DBX/Nacos/CustomDev 或远程 Git。文本合同不证明真实模型遵循，Task 保持 verifying 等待用户实机验收。
- 本地 chenxvhua 交付由承载本记录的原子提交绑定（integrated 仅指本地检出，不指远端/上游），不推送、不发布。

## 2026-12-14 收尾

验收面：单列手填品名、多属性实体、业务含义不明、纯编码/数值/日期四类字段的两步判定结果，以及原型按同一规格表达引用与展示属性、不把虚构形状当真实 API。这次实跑据此关闭。

记录边界：本次以「系列整体实跑通过」为验收依据，未逐条重跑本 Task 验收面上的每个分支场景；随包文本合同只能证明指令在场且自洽，模型是否遵循由这次实跑背书。

状态变更：`verifying → done`。

本次无代码改动，未重跑定向测试（原记录结果见上）；全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan` 已于 2026-12-14 由用户在本仓执行通过。未推送、未发布。

### 实跑证据（`D://Coding//WorkSpace//Practice//xiaoai//121003`，2026-12-10 ~ 12-11）

该目录下 18 段会话覆盖 v2 正式团队从阶段 0 到阶段 8 的完整链路，三张表单（清场原始记录表 / IQC 来料检验报告 18542 AC 马达 / CT 检验记录 检1110）分别走完「需求 → 原型 → 原型部署 → 用户验收 → 硬化 → 完整路线测试 → 修复复验 → 全栈构建与执行单」。提交序列（项目仓）：`c3fd339` 清场原型 → `ea94f25` 清场硬化 → `5c1a064` 文档口径 → `fc20e45` IQC 原型 → `4f5c175` IQC 硬化（46 文件）→ `c6cee23` CT 原型；dev 合入 `04ed395` / `db09ff9` / `cc88441`。

字段规格 v1→v2 两版并存、以 v2 为准（v1 加取代横幅）；两步判定落到「物料/供应商/人员按主数据取 id+编码+名称快照」「测量项由标准带出」，并写明 `1+1` 语义与 AQL 判定；原型字段键未动，6 处变化逐项给了原因。
