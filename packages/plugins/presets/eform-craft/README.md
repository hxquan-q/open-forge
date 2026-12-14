<!-- Copyright The Open Forge contributors. -->
# @vetta/plugin-preset-eform-craft

面向会话所属 **AIMES CustomDev 二开**的电子表单工坊：主控、需求（可部署原型）、开发、测试、部署五角色，保留插件 ID `eform-craft`、Team ID `eform-studio` 和 `@eform` 主入口。Workshop 是标准功能模块，只作标明范围的参考，不是二开目标。

这是纯提示词/Skill 资产 preset，`activate()` 不贡献运行时代码。下述流程是 Agent 指引而非宿主机械门禁；静态合同测试不证明真实模型遵循，也不代表已连接、开发或部署任何 CustomDev 环境。

## 核心变化（v0.3.0）

把「原型」提升为可部署、用户可验收的第一等产物，**把用户验收门禁前移到返工成本最低的时刻**；硬化在原型代码上演进，不推倒重写。

- 原型不再是一次性展示稿：需求产出 Vue 子应用 + 随包 JSON mock + qiankun 接入，部署成员直接构建、注册菜单、覆盖共享目录给用户看。
- 用户验收成为**硬门禁**：不通过就回需求改原型、重新部署，循环到通过为止。
- 通过后开发在**同一套原型代码上换数据层**（真实 API/DB/权限/审计/幂等/SQL），保留 UI、路由与字段语义。
- 部署拆成双路线：原型路线自动化，全栈路线出极简执行单。
- Git 写操作统一归部署成员（单一集成者），开发只准备源码与实现。

## 五角色

| Agent / mention | roles | 职责 |
|---|---|---|
| `eform` / `@eform` | master | 唯一用户入口：按状态机推进阶段、核对每道门禁是否有产物与用户确认记录，派发任务、路由阻塞并汇总；不做技术评审，不代做成员工作、不执行 Git 或环境操作，仅用户要求、成员请求或成员崩溃无法接续时按授权接手 |
| `requirements` / `@eform-requirements` | business | 需求文档、字段取值逻辑与**可部署原型**（Vue + 随包 JSON mock + qiankun 接入）；原型是需求表达，不是硬化后的实现 |
| `developer` / `@eform-developer` | developer | 先列**硬化前置澄清清单**，再在用户通过的原型上换数据层；保留原型 UI/路由/字段语义；负责源码准备与本地分支，不提交不推送 |
| `tester` / `@eform-tester` | tester | 按任务书声明的 `route` 走**互斥两模式**：原型路线轻量定向验证，完整路线按风险做黑盒/白盒并给证据清单 |
| `deployer` / `@eform-deployer` | deployer | 唯一 Git 集成者与部署执行者：提交/推送/合入/推 dev，再按路线自动部署原型包或出全栈极简执行单；不操作测试服务器，不做生产部署 |

SDK 的 roles 是 slug 而非固定枚举白名单，当前 Schema 支持这五角色及 team member / workflow。Team 显式绑定本插件五名成员，不依赖全局角色槽位选人；不修改 SDK、Manifest Schema、API 版本或宿主。

## 流程（状态机）

| 阶段 | 责任 | 门禁（主控核对） |
|---|---|---|
| 1 提需求 | 用户 | — |
| 2 需求与可部署原型 | 需求 | 入口、build 脚本、base、qiankun 挂载、mock 随包、字段规格六项齐 |
| 3 原型部署 | 部署 | 部署结果 + 最近一次部署提交号 |
| 4 用户验收 | 用户 | **用户明确说「通过」的记录** |
| 4′ 退回 | 需求 → 部署 | 回阶段 3 循环，直至通过 |
| 5 硬化前置澄清 | 开发列清单 → 主控转达 | 清单已转达 + 需求/用户确认记录存在 |
| 6 硬化 | 开发 | 原型语义保留说明 + SQL 正反向成对 |
| 7 完整路线测试 | 测试 | 证据清单齐全 |
| 8 全栈构建与执行单 | 部署 | 执行单四项 + SQL 路径行齐全 |

主控从「纯传话」改为**状态机 + 门禁核对**：只核对「记录与产物是否存在」，不判断接口设计、测试深度或字段类型。三处判据不混用——原型看「可部署 + 既有行为未破坏」，完整看「证据清单齐全」，验收看「用户说通过」。

**原型与 dev 单线**：原型代码进入 `dev` 后，同一时间只能有一个 eform 任务在 `dev` 上跑，否则并行任务从 `dev` 拉分支会带上 mock 代码。**回滚基准是 `dev`**：出问题按 `dev` 重建，不做版本化追踪，覆盖前不另做备份。

## 测试双模式（互斥）

| | 原型路线 `route: prototype` | 完整路线 `route: full` |
|---|---|---|
| 触发 | 原型部署前，且改动可能影响既有行为（既有模块、共享路由、公共数据层、qiankun 生命周期、共用构建配置） | 硬化完成、全栈部署前，**必做** |
| 做什么 | 静态检查 + 定向验证受影响项 | 红绿/回归、单元/合同/集成、编译/构建、代表性主流程 |
| 通过标准 | 可部署 + 既有行为未破坏 | 证据清单齐全 + 主流程可运行 |
| 硬禁止 | **不得**新增测试用例、**不得**做浏览器交互测试、**不得**写审视报告 | 未跑标通过、编译代替行为测试 |

测试 Prompt 第一段先读任务书的 `route` 再做互斥分流；「不做」写成硬禁止而非「非必要不做」——后者会被理解成「可以做」。任务书缺 `route` 时向主控要，不自行选重的。

## 部署双路线

**原型路线（自动化）**：提交 → 推私有分支 → 同步 `dev` → 本地合入 `dev` → 推 `dev` → 从同一合并候选构建前端包 → 首轮菜单注册（先不带 `-Apply` 预览，核对后带 `-Apply`）→ 共享目录覆盖前端包（`index.html` 最后覆盖，不删旧 hash 资产）→ 汇报部署完成 + 提交号 + 运行态核对指引。共享目录不可用时降级出执行单兜底。

**菜单只注册一次**：随包脚本 `scripts/aimes-add-menu.ps1` 不查重，重复执行会新增同名菜单。第 2..n 轮原型迭代**只覆盖前端包**，不重复注册；只有本次新增菜单入口时才注册一次。脚本与 `eform-demo` 的那份逻辑一致，改动需两边同步。

**全栈路线（极简执行单）**：[部署执行单](agent/docs/deployment-card.md) 替代旧的全栈部署信息卡（原十个区块整体废弃——那是给 AI 看的，不是给人看的）。只保留四项：构建产物路径（前端包目录 + 后端包文件）、菜单路由、服务器地址、行为引导；另加一行必填「要执行的 SQL 文件路径（正向 + 回退成对）」。行为引导固定五步：覆盖后端包 → 覆盖前端包 → 执行 SQL → 重启二开服务 → 从菜单进入验收。**不写具体服务名**（只说「重启二开服务」），**不写备份步骤**（git 有版本控制，回滚按 `dev` 重建）。

## 硬化前置澄清

开发动工前必须列清单交主控转达需求/用户，七个维度：API 形状与字段类型、组织范围与数据权限、字段级权限、审计接入、电子签、幂等、生命周期状态流转。这些是原型表达不了的东西；不确认，开发只能自己发明或中途停下等确认。清单没发出去或没有确认记录就不开工。

## 共享 Skills 与阶段裁剪

`agent.skillPaths = ["agent/skills"]` 是 **plugin 级共享目录**，19 份 Skill 会注入本插件每一名成员；**不是 per-agent Skill 隔离**，也不是权限隔离。按阶段的裁剪由各成员 Prompt 的白名单约束：

- 需求阶段只用附件解析、需求闭环、字段规格、qiankun 接入，以及按条件触发的生命周期/审计/电子签确认；CRUD、组织权限、分页、幂等、数据库变更、用户元数据、Lombok 诊断属硬化阶段，需求阶段不调用、不预写实现。
- 硬化阶段才展开后端、权限、分页、幂等、数据库与元数据那批 Skill。

### 五项已审阅候选的整编

| Skill | 主要角色与触发 | 旧 preset 去重 |
|---|---|---|
| `entity-form-attachment-parsing` | 需求：仅实体表单附件作为需求来源；先解析再交需求闭环 | 吸收旧 eform/结构模板的可见结构与层级方法，去掉固定生成骨架 |
| `form-field-specification-and-base-data` | 需求闭环先实体语义、再非实体标准类型的两步判定；原型共用规格，具体实体映射在后续核实 | 统一基本类型/classXxx/signature，不并列旧 double/object，不把查库当业务判型前置 |
| `form-record-lifecycle` | 需求/开发/测试：低优先级，仅需求/证据有状态流转 | 保留状态建模问题，不默认旧 draft→saved→approved |
| `electronic-signature-field-implementation` | 开发：最终规格含 signature 且本次明确增改电子签；需求先确认 | 统一样板已固化（2026-12-09）：手写签名板、与人员/用户字段配对的账号密码服务端核验、值变清空重签；不承诺法律效力 |
| `operation-audit-domain` | 表单接入审计或明确增改审计功能时：按 CustomDev 既有审计平台合同接入（注册、开关、成败留痕） | 吸收 eaudit 的本记录事件问题，不保留固定五事件/全量快照平台；2026-12-09 起整编为真实审计平台接入合同 |

五项候选来自此前的用户需求讨论和工作区提取材料；原始提取材料未随仓库分发。当前整编结果以本目录 `agent/skills/` 中对应 Skill、[REQ-0032](../../../../project/requirements/REQ-0032-eform-craft-aimes-customdev-team.md) 与 [TASK-0480](../../../../project/tasks/TASK-0480-eform-craft-customdev-team.md) 为准，不将历史候选稿当作外部开发合同。

### eformSkill 全量 14 项

| 原主题（工作区 eformSkill） | preset Skill | 主要角色/保留范围 |
|---|---|---|
| 组织范围与权限边界 | organization-scope-and-data-permission | 开发/测试；CustomDev 与 Workshop 过滤/授权差异 |
| 查询与分页 | query-pagination-and-n-plus-one | 开发/测试；批量关联、数据库分页、真实 total |
| 新增写操作幂等 | idempotent-insert-operations | 开发/测试；非幂等写操作，实际设施需核实 |
| 数据库变更留档 | database-change-control | 开发/测试/部署；正向 SQL 必须配套回退 SQL、同版本交付，缺配套不算完成；执行边界与逻辑删除单位唯一来源 |
| 后端CRUD与API契约 | backend-crud-and-api-contract | 开发/测试；CustomDev 自身模块/API，不套 Workshop 基类 |
| 用户元数据 | user-metadata-and-audit-boundary | 开发/需求/测试；新表用户归属可信赋值唯一来源，与审计区分 |
| 前端按钮与表单 | frontend-buttons-and-forms | 开发按需参考；明确只属于 Workshop 风格，不能自动套用 |
| 关联表单选择器 | relational-form-selector | 开发/测试；CustomDev LazyRemoteSelect 与 Workshop InfiniteSelect 分开 |
| qiankun子应用接入 | qiankun-subapp-integration | 需求/开发/测试/部署；注册/资源/路由方法与原型挂载，参数不重复定义 |
| 需求到实现闭环 | requirements-design-to-delivery | 需求主用，开发/测试衔接；接收附件/字段结果，唯一需求工程方法 |
| 联调与故障定位 | integration-debugging | 开发/测试/部署；真实运行分层定位，错误/日志脱敏 |
| 构建发布与回滚 | build-release-and-rollback | 部署/测试；双路线、仅 dev 测试制品/验收/回滚，生产排除 |
| IDEA与Lombok处理器诊断 | lombok-annotation-processor-diagnosis | 开发/测试；只在对应症状触发，历史缺陷不当当前事实 |
| 项目结构与运行环境 | project-architecture-and-runtime-map | 主控预检，各角色按需；集中非敏感项目/基础资料证据 |

无为了数量删减非重复约定。Workshop 专属 UI/SQL 路径/CRUD/幂等与运行参数保留范围标签；Practice 示例不升级成会话 CustomDev 已实现事实。重复运行参数集中在项目事实 Skill，类型/用户元数据/逻辑删除/构建各有单一权威，不保留旧新两套同名规则。

基础资料映射与测试配置基于 2026-11-06 获准只读核实的历史环境证据；原始材料未随仓库分发，可复用的非敏感结论见 [项目架构与事实地图](agent/skills/project-architecture-and-runtime-map/SKILL.md)。本次改造没有重连 Nacos/DBX。历史配置不是未来授权；具体新字段映射、实际 qiankun 注册、Codeup/服务器/签名/审计合同仍待验证。

## 从 v0.2 迁移

- `eform-craft`、`eform-studio`、Agent `eform` 和 `@eform` 三个标识不变；成员 ID 与 `@` 短名不变，既有会话可继续使用。
- **行为变了**：需求成员从「按需展示稿」改为「必须交可部署原型」；开发成员从「按需求实现」改为「在原型上换数据层」并新增澄清前置；部署成员接管全部 Git 写操作（原来在开发成员）；测试成员按 `route` 分流。仍按旧流程派工的自建 Team 需同步改任务书，否则会按新门禁要求原型产物。
- 旧 `@esign` / `@eaudit` Agent 不再提供；没有用 legacyIds 把旧专员静默折算成新职责，也不声称已迁移用户自建 Team/存量会话。引用 `eform-craft/esign` 或 `eform-craft/eaudit` 的自建 Team/配置需用户改绑至开发/需求角色；新任务建议选用更新后的五成员 eform-studio。历史会话保持历史内容，不改写旧产物。
- 旧五份 Skills（eform-craft、eform-fields-catalog、eform-structure-templates、esign-craft、eaudit-craft）由上述领域 Skills 取代，不作为兼容别名继续激活；旧显式 Skill 引用需改为对应新 Skill。
- 旧静态六件套、项目 docs/eform 写域、localStorage、演示账号、HTML 锚点、JS 桩函数和组件注入协议全部不再是当前实现合同。演示行为不是 CustomDev 生产能力，既有演示文件不由升级自动转换或删除。
- `eform-demo` 保留，作为「只要原型演示」的轻量入口，不与正式团队合并；两套预设的菜单脚本逻辑一致。

## 验证

在 preset 目录运行 `bun run test`、`bun run check`、`bun run build`。测试从真实 SDK manifest 公共入口解析清单，检查共享合同、角色/locale、Skill 路由与资源链接，并覆盖双路线、双模式、执行单四项 + SQL 必填、菜单去重等静态合同；构建后还须核对 .vettapkg 中资源。它们不执行 CustomDev/远端操作，也不是 LLM 行为验收。

代表性真实会话验收案例见 [acceptance-cases.md](test/acceptance-cases.md)，仅获授权后运行；当前不访问真实模型/Codeup/Nacos/DBX/服务器。

## Context Boundary

```yaml
purpose: "面向 AIMES CustomDev 二开的五角色 preset：主控状态机与门禁、需求可部署原型、硬化开发、双模式测试、双路线部署；纯提示词资产，无运行时贡献"
provides: []
consumes: []
internal_dependencies:
  - "@vetta-org/plugin-sdk"
  - "@vetta-org/plugin-vite"
```
