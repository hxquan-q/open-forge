<!-- Copyright The Open Forge contributors. -->
# @vetta/plugin-preset-eform-craft

面向会话所属 **AIMES CustomDev 二开**的电子表单工坊：主控、需求（原型）、开发、测试、部署五角色，保留插件 ID `eform-craft`、Team ID `eform-studio` 和 `@eform` 主入口。Workshop 是标准功能模块，只作标明范围的参考，不是二开目标。

这是纯提示词/Skill 资产 preset，`activate()` 不贡献运行时代码。下述流程是 Agent 指引而非宿主机械门禁；静态合同测试不证明真实模型遵循，也不代表已连接、开发或部署任何 CustomDev 环境。

## 五角色

| Agent / mention | roles | 职责 |
|---|---|---|
| `eform` / `@eform` | master | 只面向用户不面向执行：确认目标与授权、派发任务、阻塞路由与交接核对；不代做成员工作、不执行 Git 或环境操作，仅用户要求、成员请求或成员崩溃无法接续时按授权接手 |
| `requirements` / `@eform-requirements` | business | 需求文档、按需原型/前端展示稿、字段取值逻辑；原型不替代工程实现 |
| `developer` / `@eform-developer` | developer | 根据确认需求与 CustomDev 实际合同完成前后端/API/配置/SQL 和必要测试；并负责源码准备、私有分支提交推送与本地合入并推送 dev |
| `tester` / `@eform-tester` | tester | 按风险选黑盒/白盒；computer-use 可用且获准则尽量用，缺失时说明并替代；本地测试与部署后核对清单 |
| `deployer` / `@eform-deployer` | deployer | 从推送后的 dev 构建完整前后端包并出具正式全栈部署信息卡引导用户部署：数据库变更、资源替换、目标服务重启、菜单按钮权限及验收回滚；不操作测试服务器，不做生产部署 |

SDK 的 roles 是 slug 而非固定枚举白名单，当前 Schema 支持这五角色及 team member / workflow。Team 显式绑定本插件五名成员，不依赖全局角色槽位选人；不修改 SDK、Manifest Schema、API 版本或宿主。

主控把专业工作全部交给责任成员，只派发、转达与汇总，不独立复审或重做；常规技术阻塞在成员间路由，真正需用户决定的事项才转达。三种接手条件与崩溃接续边界唯一正文见 [主控 Prompt](agent/agents/eform.md#接手条件与接续)：崩溃无法续接时主动兜底，保留既有成果和授权，不重复副作用、不跳过正式验证；接手开发成员时只接续代码与本地验证，Git 写操作交用户或用户指定的获准执行者。单独使用 `@eform` 时仍可按用户授权执行任务，团队分工限制不使单 Agent 停工。

## 操作合同与流程

[共享操作合同](agent/operating-contract.md) 是双根/配置、授权、Nacos/测试 DB、Git 与测试部署边界的唯一操作正文，四名成员经 `instructionsPath` 自动接收；主控和单 Agent 使用时按 Prompt 读取同一文件，不复制到各 Skill。

[Team workflow](agent/workflows/studio.md)：环境预检 → 需求确认 → 开发 → 本地测试 → 校验占位跳过 → 私有分支推送/再次 dev 同步 → 本地合入 dev 并推送 → 从 dev 构建完整资源包与部署信息卡。不建远端 PR；第二次 dev 合并冲突后不插额外本地复测，冲突影响在用户按卡部署后的核对阶段确认，不能据此省本地原有行为测试。

项目根和 AI workspace 根来自 Code session Runtime；project-config.md 从该 AI workspace 读取。辅助需求/展示稿/Skills/记忆默认留 AI workspace，源码/测试/SQL/构建必需文件留 CustomDev。不得拼接本机路径或继续从旧项目内配置兜底。声明项目根为空目录时按「源码待准备」处理：主控转达「按配置克隆/拉取到项目根（优先）」与「改用指定路径/已就绪检出」两个选项由用户选择；克隆/拉取与全部 Git 写操作由开发成员在获准后执行，主控不亲自操作 Git，也不自行改用其他目录的远端相同检出顶替（详见共享合同 Git 节）。

操作须遵守当前用户授权，默认 dev 各项操作先批准，任务级授权只在当次范围有效；不是新增不可绕过硬门禁。Nacos 永不写、失败不猜测回退、DBX 只读元数据、测试凭据不复制输出；详情统一见共享合同。

## 正式全栈部署信息卡

[部署信息卡](agent/docs/deployment-card.md) 是唯一固定模板，部署成员在 Team/单 Agent 模式交付前必须从插件资源读取；四成员原有共享合同注入保持不变，不用卡替换安全合同。填卡保留版本/状态、环境/完整制品、备份/执行计划、数据库、后端替换、前端替换、重启、菜单按钮权限、验收回滚及未执行项；未知填待确认，无变更填不适用及原因，不删区块。部署由用户按卡执行：团队从推送后的 `dev` 构建完整前后端包，不连接、不替换、不重启测试服务器，卡面交付不等于已部署。

这不是 demo 的纯前端卡。数据库记录版本化 SQL、授权执行者及写出/执行/回查状态；前后端列明完整制品与目标映射。实际 SQL/停服/替换顺序按兼容性确认，不把章节顺序当执行顺序；菜单按钮先核对再新增/更新，不重复注册或扩大权限。能力或授权不足仍交付卡与已有制品，由用户/获准执行者执行，不能把构建、计划或按钮可见写成已部署/已验收。详情按模板、共享合同及原构建/数据库 Skills 执行，不访问生产或通过 DBX 写库。

数据库变更交付强制成对：开发生成每份正向变更 SQL 时同时交付对应回退 SQL，双向标明版本/路径/适用条件并同步维护；具体规则唯一来源为 [数据库变更留档](agent/skills/database-change-control/SKILL.md)。测试核对撤销逻辑与隔离验证证据，部署卡列配对清单和各自状态；缺有效回退 SQL 不标完成、不放行对应迁移，不能仅以备份说明或前向修复方案代替。不可逆或缺原值时先标阻塞并补齐恢复前提/调整设计，不生成空文件或危险删除凑配套；不自动执行脚本，不改变真实业务项目或已有数据库。

新增命名规则只约束正式 Agent：新建二开表与新增二开列均以 `t_custom_` 开头，包含主键/组织/时间/归属/逻辑删除公共列；已有表列保持真实名称，不能为前缀批量改名或重复添加同义列。`t_dcp_` 是其他模块特例，不是通用二开前缀。物理名与 Java/DTO/API/显示标签分开，须核实 ORM、组织隔离及可信填充等实际映射；用户归属/逻辑删除语义不变。命名唯一正文见 [数据库命名规则](agent/skills/database-change-control/SKILL.md#新增二开表与列命名)，本次不修改业务工程或数据库。

## 共享 Skills 与来源去重

`agent.skillPaths = ["agent/skills"]` 是 **plugin 级共享目录**；按各 Agent Prompt 与 Skill 的 description/正文触发条件调用，不是 per-agent Skill 隔离。接手执行、测试回查可按同一条件使用，角色分配不是权限隔离。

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
| qiankun子应用接入 | qiankun-subapp-integration | 开发/测试/部署；注册/资源/路由方法，参数不重复定义 |
| 需求到实现闭环 | requirements-design-to-delivery | 需求主用，开发/测试衔接；接收附件/字段结果，唯一需求工程方法 |
| 联调与故障定位 | integration-debugging | 开发/测试/部署；真实运行分层定位，错误/日志脱敏 |
| 构建发布与回滚 | build-release-and-rollback | 部署/测试；仅 dev 测试制品/验收/回滚，生产排除 |
| IDEA与Lombok处理器诊断 | lombok-annotation-processor-diagnosis | 开发/测试；只在对应症状触发，历史缺陷不当当前事实 |
| 项目结构与运行环境 | project-architecture-and-runtime-map | 主控预检，各角色按需；集中非敏感项目/基础资料证据 |

无为了数量删减非重复约定。Workshop 专属 UI/SQL 路径/CRUD/幂等与运行参数保留范围标签；Practice 示例不升级成会话 CustomDev 已实现事实。重复运行参数集中在项目事实 Skill，类型/用户元数据/逻辑删除/构建各有单一权威，不保留旧新两套同名规则。

基础资料映射与测试配置基于 2026-11-06 获准只读核实的历史环境证据；原始材料未随仓库分发，可复用的非敏感结论见 [项目架构与事实地图](agent/skills/project-architecture-and-runtime-map/SKILL.md)。本次改造没有重连 Nacos/DBX。历史配置不是未来授权；具体新字段映射、实际 qiankun 注册、Codeup/服务器/签名/审计合同仍待验证。

## 从旧三成员 preset 迁移

- `eform-craft`、`eform-studio`、Agent `eform` 和 `@eform` 不变，但 eform 从“表单匠”变为主控。
- 旧 `@esign` / `@eaudit` Agent 不再提供；没有用 legacyIds 把旧专员静默折算成新职责，也不声称已迁移用户自建 Team/存量会话。引用 `eform-craft/esign` 或 `eform-craft/eaudit` 的自建 Team/配置需用户改绑至开发/需求角色；新任务建议选用更新后的五成员 eform-studio。历史会话保持历史内容，不改写旧产物。
- 旧五份 Skills（eform-craft、eform-fields-catalog、eform-structure-templates、esign-craft、eaudit-craft）由上述领域 Skills 取代，不作为兼容别名继续激活；旧显式 Skill 引用需改为对应新 Skill。
- 旧静态六件套、项目 docs/eform 写域、localStorage、演示账号、HTML 锚点、JS 桩函数和组件注入协议全部不再是当前实现合同。演示行为不是 CustomDev 生产能力，既有演示文件不由升级自动转换或删除。
- 本次保持包版本与依赖不变；实际发行前应按不兼容 Agent/Skill 标识变化准备版本与迁移说明，不能据未变版本误认为身份兼容。

## 验证

在 preset 目录运行 `bun run test`、`bun run check`、`bun run build`。测试从真实 SDK manifest 公共入口解析清单，检查共享合同、角色/locale、Skill 路由与资源链接；构建后还须核对 .vettapkg 中资源。它们不执行 CustomDev/远端操作，也不是 LLM 行为验收。

代表性真实会话验收案例见 [acceptance-cases.md](test/acceptance-cases.md)，仅获授权后运行；当前不访问真实模型/Codeup/Nacos/DBX/服务器。已发布 v0.1.4 说明不修改，本次条目加入仓库已有 v0.1.5 待发碎片批次，不汇编/发布，见 TASK-0480。

## Context Boundary

```yaml
purpose: "面向 AIMES CustomDev 二开的五角色 preset：提供主控/需求原型/开发/测试/测试部署 Prompt、Team workflow 与按需共享 Skills；纯提示词资产，无运行时贡献"
provides: []
consumes: []
internal_dependencies:
  - "@vetta-org/plugin-sdk"
  - "@vetta-org/plugin-vite"
```
