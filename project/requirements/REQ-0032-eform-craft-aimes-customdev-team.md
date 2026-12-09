---
id: REQ-0032
type: requirement
status: ready
priority: P1
owner: packages/plugins/presets/eform-craft
source: user-request（2026-11-06 AIMES CustomDev 五角色 Agent Team 改造合同）
created: 2026-11-06
updated: 2026-12-09
related_plan: []
related_tasks: [TASK-0480, TASK-0623, TASK-0624, TASK-0625, TASK-0626, TASK-0627, TASK-0630, TASK-0631]
---
<!-- Copyright The Open Forge contributors. -->

# eform-craft AIMES CustomDev 二开团队

## 用户问题

现有 `eform-craft` 面向静态 HTML/mock 演示，三名成员与技能包含旧演示实现合同，不能作为 AIMES CustomDev 实际二开流程的可靠入口。表单原件识别、统一字段规格、真实工程开发、测试和测试环境部署需要明确分工，并以会话项目上下文及可验证项目合同为依据。

## 用户结果

保留 `eform-craft` 插件、`eform-studio` Team 与 `@eform` 主入口，改为主控、需求/原型、开发、测试、部署五角色。原件识别及电子签、审计、生命周期等领域知识按触发条件组织为共享 Skills；需求和原型只形成规格材料，正式实现由开发角色依据 AIMES CustomDev 实际合同完成。

本需求替代 [REQ-0014](REQ-0014-eform-craft-preset.md) / [REQ-0015](REQ-0015-eform-team-preset.md) 中面向当前 preset 的静态生成/三成员实施合同；旧记录保留为历史来源，不倒填其人工验收，也不自动迁移旧演示产物。

## 范围

- 主控负责项目与授权预检、用户交互、范围判断、调度、阻塞路由与交接核对；团队模式默认不代做。仅用户明确要求、其他角色明确请求、其他角色异常崩溃导致无法正常接续完成任务三种情况可以接手；崩溃时主动兜底，不额外等待请求或为接手本身增设审批。接手不扩权、不重复副作用、不跳过正式验证；正常等待/普通报错不算崩溃。单 Agent 使用仍按用户目标与授权执行任务，未知项目事实不得写成已确认规则。
- 需求/原型负责需求文档、按需的原型/前端展示稿及字段取值逻辑；原型不得替代工程实现。
- 开发负责依据实际项目合同完成前后端、API、配置和数据库工作。
- 测试按风险组合黑盒/白盒测试；computer-use 可用时尽量使用，不可用时说明并采用其他验证。
- 部署当前限于 dev 测试服务器的二开模块更新、目标服务重启和验收支持；不含生产部署。按固定信息卡交付完整前后端制品、数据库脚本/执行状态、备份/执行顺序、后端/前端资源替换、服务停启、菜单/按钮与权限、验收回滚及未执行项；无变更写不适用及原因，缺信息写待确认，不猜命令/目录或以计划冒充已执行。数据库写入仍需既有单独授权，不以卡片扩大权限。
- 项目根、per-project AI workspace 根和 `project-config.md` 均从当前 Code session Runtime 上下文取得，不拼接本机路径；源码与测试留 CustomDev，需求/Skills/记忆等辅助材料留 per-project workspace。
- Nacos 与测试 DB 遵守只读、Nacos 优先、失败不回退猜测、任何情况下不写 Nacos、不连生产库；DBX 仅用于获准的只读 Schema/元数据核验。
- 保留最小权限与现有 plugin/team ID、`@eform` 入口；Manifest 不支持的能力不得通过修改 SDK、Schema、API 版本或宿主补齐。

## 不做什么

- 不把 Workshop 标准功能模块当作二开目标；Workshop 只可作清晰标注范围的参考，具体目标目录以会话 Runtime 为准。
- 不迁移旧 `draft→saved→approved`、localStorage、静态 HTML/mock 六件套、锚点/JS 桩函数、演示账号或组件注入协议为 CustomDev 合同。
- 不默认将原型或展示稿写入 CustomDev 项目；不把 AI 辅助材料放入 CustomDev 根目录。
- 当前不实施生产 `main` PR、生产打包、发布或部署；本 Task 也不操作 Codeup、Nacos、DBX、CustomDev 服务器或远程分支。

## Given / When / Then

- Given 用户提出 AIMES CustomDev 表单二开请求；When Team 开始工作；Then 主控从当前会话上下文识别项目根和 AI workspace 根，先检查现场与项目配置来源，不硬编码本机路径或把未知事实当规则。
- Given 用户提供实体表单附件；When 需求角色开始规格工作；Then 先解析可见结构和原始字段，再把结果与用户需求交给需求闭环继续澄清；无附件的一般二开不调用附件解析 Skill。
- Given 字段规格需确认；When 需求闭环处理字段；Then 每字段先判断是否实体引用，只有确认非实体才分标准类型；介质不作类型证据，单属性引用不降为文本，同实体属性保持关联。语义不明标待确认，语义已确认但具体映射未知标目标类型待验证，不以查 Schema 为业务判型前置；正式类型仍用统一基本类型、经目标关系核实的 `classXxx` 或独立追加的 `signature`，不并行输出旧 `double`/`object`。原型共用同一规格，F# 仅非展示关联，CustomDev `fieldName` 及实际实体/属性/API 映射在实现阶段核实，不猜名称或存储结构。
- Given 生命周期、电子签或操作审计未被需求/项目事实支持；When Agent 规划实现；Then 不默认套用旧演示状态或能力，且仅按各自已确认触发条件调用领域 Skill。
- Given 表单需要接入操作审计；When 需求/开发按领域 Skill 处理；Then 以 CustomDev 既有的统一表单操作审计平台为接入目标（2026-12-09 用户确认落地），按注册、开关与上报合同实现：表单编码先注册且写入后不可改、调用方查开关为真才上报、成功与失败都留痕且失败原因写备注、审计写入不随业务事务回滚、操作类型用项目枚举、批量与字段明细按各自路径；不自建另一套记录方式；creator/modifier 元数据、电子签或纸面签字栏不触发。
- Given 用户需求进入实施与验收；When 开发、测试、部署角色执行；Then 以当前 CustomDev 项目合同为事实，严格遵守测试环境、安全、Git 与生产边界，如实记录验证和未执行项。
- Given 团队成员正常工作；When 主控收到交接或普通技术阻塞；Then 核对任务结果与证据并路由责任角色，不重新解析、实现、测试或部署。
- Given 用户明确要求或角色明确请求接手，或实际状态表明角色崩溃无法接续；When 主控接续任务；Then 明确范围与写域、保留既有成果、消除并发执行并沿用当前授权；第三种主动恢复未完成部分，不重放结果不明的副作用，不将自检冒充独立验收。

- Given 正式二开包含前后端、数据库及菜单/按钮改动；When 部署成员形成交付；Then 从插件资源读取唯一固定模板并填写完整信息卡，保留共享合同、dev 集成包与测试验收，不退化为纯前端说明。SQL 与制品先后按兼容性确认，菜单按钮先核对已有项再新增/更新；缺授权/能力则标未执行并交获准执行者，失败报告各层实际状态与可验证恢复方案，不只恢复 JAR 或宣称未做的动作成功。

- Given Agent 生成数据库变更 SQL；When 开发、测试与部署交接；Then 每份正向脚本必须同时有配套回退 SQL，同版本维护、双向标注并填写恢复前提/对应路径/摘要与正反向各自验证状态。缺有效回退脚本不得标交付完成或放行对应迁移，备份说明/前向修复不是替代；不能安全撤销时标阻塞并补齐原值/备份或调整迁移设计，不用空文件或危险删除凑配套。该约束只落实到正式 Agent，不修改业务工程文档/代码/已有 SQL/数据库，执行仍须原有授权。

- Given 表单需求包含 signature 且明确要求电子签；When 需求/开发按领域 Skill 处理；Then 按固化统一样板实现（2026-12-09 用户确认，平台无签名模块）：手写签名板统一表现形式，signature 字段与人员/用户类型字段配对、由该字段所选人员经账号密码服务端核验后落签，配对字段值变更立即清空并由新人员重签，其他内容修改不清空不锁单；不代签、密码不存储不写日志、不承诺法律效力，需求阶段只确认配对字段/时机/多签，不重新设计交互。
- Given Agent 新建二开表或新增二开列；When 需求/开发形成规格、SQL 与映射；Then 新表及所有新增列包括公共列均以 t_custom_ 开头，已有表列和外部引用目标原名保留，不因规则自动迁移/复制同义列。该前缀只约束数据库物理名，不强迫 Java/DTO/API/页面标签加前缀；主键/组织/逻辑删除/用户归属映射及行为须核实，不以默认驼峰转换冒充前缀剥离或关闭权限校验。

## 必须保持

- Manifest Schema 已支持五个 Agent、角色 `roles`、team members 与 workflow；不改 `plugin-sdk`、Manifest Schema、`PLUGIN_API_VERSION` 或宿主。
- `skillPaths` 是 plugin 级共享路径；用职责说明与触发条件控制 Skill 调用，不宣称 per-agent 隔离。
- CustomDev 新建二开表用 `t_custom_creator_id`/`t_custom_modifier_id`（BIGINT → 既有 `t_sys_user.id`），Service 从可信 `UserContextHolder` 取值且忽略 DTO 提交；新增二开表/列（含公共列）统一 `t_custom_`，已有表列沿用、不追溯改名。Java 属性与物理列显式或经核实映射，组织/逻辑删除等机制须对应实际列；逻辑删除仍使用秒级 `UNIX_TIMESTAMP()`。赋值/删除语义沿用原决定，物理命名前缀及存量保留为用户 2026-12-01 新确认，不要求修改任何现有业务工程/数据库。原始环境材料未随仓库分发，不能替代当前目标核验。
- 不复制或输出测试数据库凭据；测试 DB 配置仅从 Runtime 所属 AI workspace 获取，且只限测试。
- 旧 `@esign` 与 `@eaudit` 不再作为成员，其领域内容按触发条件保留为 Skills；迁移提示说明自建 Team/配置须改绑至新角色。

## 验收标准

- Manifest 恰有五个职责可区分的 Agent，Team 恰有五名成员且 `eform` 为首席/唯一入口；原插件 ID、Team ID、权限和 `@eform` 保持。
- 中英文 locale、五份 Prompt、Team workflow 与 Skill 映射合同测试通过；Skill 全部可从 plugin 级路径发现，触发条件与共享边界明确。
- 现有 `eformSkill/` 全部 14 项经核对后，适用内容按角色整合、去重；Workshop 专属内容保留显式范围；事实型合同只维护一份权威来源。
- 五项候选 Skills 按本 Requirement 的触发边界落地；旧演示实施协议不再描述为 CustomDev 能力。
- 包内合同测试、适用本地检查和 preset 构建通过；无 SDK/Schema/宿主/API 版本改动。

## 风险与失效条件

- 删除 `@esign`、`@eaudit` Agent 标识会影响引用旧成员的用户自建 Team；需在 preset README/Task 说明将其改绑到新职责 Agent，不能静默复用旧标识承载新身份。
- Skills 对模型调用时机的约束由静态合同测试验证，不能据此宣称真实模型行为或 CustomDev 工程能力已实机验收。
- 远程 tag 查询确认 `v0.1.4` 已存在；已发布说明不可修改。本次条目加入仓库已有 `v0.1.5` 待发碎片批次（与 TASK-0479 同口径），不擅自改 Desktop 版本、不汇编或发布。
