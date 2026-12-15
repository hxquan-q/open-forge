<!-- Copyright The Open Forge contributors. -->
# Plans

Plan 记录“如何交付 Requirement”，不取代 `docs/adr/`，也不把所有实现细节塞进一个长文档。详细规则见 [`../CONVENTIONS.md`](../CONVENTIONS.md)，模板见 [`TEMPLATE.md`](TEMPLATE.md)。

## 当前计划索引

| ID | 名称 | 状态 | 依据 |
|---|---|---|---|
| `PLAN-0033` | AIMES 表单演示团队 | verifying | [方案](PLAN-0033-aimes-form-demo-team.md)、[TASK-0622](../tasks/TASK-0622-aimes-form-demo-team.md)；待 Code 会话及 AIMES 菜单实机验收 |
| `PLAN-0032` | 参照上游 Vetta 的桌面体验对齐与新增面板前端统一 | in_progress | [REQ-0008](../requirements/REQ-0008-selective-upstream-nonmobile.md)、[方案](PLAN-0032-upstream-vetta-desktop-ui-alignment.md)；上游参照 `641aaf694`，P1–P9 九阶段；D3/D4/D5/D7 已拍板（2026-11-25），TASK-0516/0526–0539/0541 等批次持续移植中，增量分诊见 RESEARCH-0052 |
| `PLAN-0031` | Windows 电脑操作 | verifying | [REQ-0033](../requirements/REQ-0033-windows-computer-use.md)、[方案](PLAN-0031-windows-computer-use.md)；[会话授权与停止](../tasks/TASK-0637-computer-use-session-authority.md)和 [UIA 与截图](../tasks/TASK-0638-computer-use-uia-snapshot.md) 均通过工程验证，待 Windows 实机验收。 |
| `PLAN-0030` | Code 项目 AI 工作区隔离 | verifying | [REQ-0031](../requirements/REQ-0031-code-project-ai-workspace-isolation.md)、[方案](PLAN-0030-code-project-ai-workspace-isolation.md)、[TASK-0479](../tasks/TASK-0479-code-project-ai-workspace-isolation.md)、[ADR-0153](../../docs/adr/0153-code-project-ai-workspace-identity-and-access.md)；工程验证全绿、本地提交未推送，待用户实机验收 |
| `PLAN-0029` | Desktop 宿主拆分、研发控制器闭环与原生 Sidecar 分工 | in_progress | [方案](PLAN-0029-desktop-host-split-and-native-sidecars.md)、REQ-0002、[RESEARCH-0049](../research/RESEARCH-0049-desktop-host-and-controller-refactor-references.md)；TS 内核 + Go 网络/远程 + Rust 系统能力按基线开启；Phase 0/1 收口（0449–0452、0454–0456 done；0448 真实基线测量待授权），Phase 2 试点与预设目录迁移已集成（0453 verifying、0458 verifying） |
| `PLAN-0028` | Code 模式审计问题分阶段修复 | in_progress | [REQ-0030](../requirements/REQ-0030-allstar-dev-section.md)、[TASK-0425](../tasks/TASK-0425-code-mode-comprehensive-audit.md) 审计报告；G01/M01/F04/F06/F08–F10/F01–F03 与 §11.3 热追踪 code 独有；排除 F05/F07/M02 与环境项 |
| `PLAN-0027` | Allstar 自主开发功能版块演进（月内收官） | in_progress | [REQ-0030](../requirements/REQ-0030-allstar-dev-section.md)；M0 入口已交付（TASK-0422 done），M1 版块壳 TASK-0423 in_progress，M2 并入/M3-core 内置 git 排期至 2026-11-26 |
| `PLAN-0026` | 运行时共享资源准入与子代理调度观测 | verifying | [方案](PLAN-0026-runtime-resource-admission.md)；0410/0411 已集成本地 main，定向与完整 check 通过；Desktop 存量失败见 ISSUE-0035，未推送，OCR 待功能验收 |
| `PLAN-0025` | 上游 MCP 恢复与设计画布能力适配 | in_progress | [方案](PLAN-0025-upstream-mcp-design-adaptation.md)、REQ-0008；0406/0407 已有独立代码候选与验证证据、待集成；其他 Task 执行状态见各自记录，最终按顺序集成 |
| `PLAN-0023` | 第一期个人产品平台：账号/Web中心、Skill/MCP市场、官网文档与下载镜像 | draft | [r4方案](PLAN-0023-product-platform-backoffice.md)、[REQ-0029](../requirements/REQ-0029-product-backoffice-and-licensing.md)、[RESEARCH-0041](../research/RESEARCH-0041-product-backoffice-and-enterprise-control.md)；支付不考虑，企业/私有化后置，未实施 |
| `PLAN-0022` | Pi 生态接入与原生插件演进 | draft | [方案](PLAN-0022-pi-ecosystem-and-plugin-evolution.md)、[REQ-0028](../requirements/REQ-0028-pi-ecosystem-and-plugin-evolution.md)、[RESEARCH-0040](../research/RESEARCH-0040-pi-extension-ecosystem-compatibility.md)；版本化兼容、正常入口、显式信任及安装/加载恢复，未实施 |
| `PLAN-0024` | Agent 内核与 Team 执行性能：证据驱动优化 | done | [方案](PLAN-0024-agent-kernel-team-execution-performance.md)、REQ-0002/0006；TASK-0394–0403，固定一手参照、隔离基准、状态投影/通知/哈希吞吐，真实 Provider 不运行 |
| `PLAN-0021` | Agent 持久记忆：作用域、来源、时态、检索与宿主迁移 | draft | [REQ-0027](../requirements/REQ-0027-agent-persistent-memory.md)、[Task DAG](PLAN-0021-agent-persistent-memory.md#已建-task-与依赖)；TASK-0367–0389已建，2 ready / 21 draft，未开工 |
| `PLAN-0020` | 日志巡检后的可靠性与性能修复 | in_progress | REQ-0002、RESEARCH-0035，TASK-0352–0359逐片修复与验收 |
| `PLAN-0019` | 自主研发全流程实施与验收 | in_progress | [REQ-0019](../requirements/REQ-0019-autonomous-development.md)、完整实施合同 |
| `PLAN-0018` | 设计插件统一路线图 v2（去品牌 × 安全 × 设计能力 × 可借鉴代码） | draft | [REQ-0005](../requirements/REQ-0005-openforge-independent-release-and-compliance.md)、[RESEARCH-0031](../research/RESEARCH-0031-design-reference-projects-license-audit.md) |
| `PLAN-0017` | MCP 工具暴露粒度（direct / deferred）最小设计 | draft | [REQ-0010](../requirements/REQ-0010-mcp-tool-exposure-granularity.md)、[RESEARCH-0024](../research/RESEARCH-0024-pi-workflow-post-design-review.md) |
| `PLAN-0016` | 版本管理与发版重构 | in_progress | [RESEARCH-0023](../research/RESEARCH-0023-version-management-and-release-design.md) |
| `PLAN-0015` | Harness 高价值机制隔离吸收 | in_progress | [RESEARCH-0021](../research/RESEARCH-0021-pi-deepseek-harness-absorption.md) |
| `PLAN-0001` | work/coding Runtime 产品演进 | in_progress | [`exprot/implementation-plan.md`](../../exprot/implementation-plan.md)、[`exprot/runtime-mapping.md`](../../exprot/runtime-mapping.md) |
| `PLAN-0002` | 性能与可靠性基线 | in_progress | [`exprot/implementation-plan.md`](../../exprot/implementation-plan.md) 阶段 0.5 |
| `PLAN-0003` | Open Forge 品牌化施工 | in_progress | [`exprot/development-paradigm.md`](../../exprot/development-paradigm.md)、[`exprot/rebrand-plan.md`](../../exprot/rebrand-plan.md) |
| `PLAN-0004` | Agent 辅助二开工作流 | verifying | [`.agents/skills/open-forge-task-intake/SKILL.md`](../../.agents/skills/open-forge-task-intake/SKILL.md)、`AGENTS.md` |
| `PLAN-0005` | Open Forge 独立发布与二开治理 | in_progress | [`REQ-0005`](../requirements/REQ-0005-openforge-independent-release-and-compliance.md)、用户确认的独立 SemVer 决策 |
| `PLAN-0006` | Canvas / Browser / Terminal 右栏集成 | ready | [`RESEARCH-0005`](../research/RESEARCH-0005-canvas-browser-terminal-support.md)、用户确认的决策索引 |
| `PLAN-0007` | Agent Workspace Phase 2（Browser 调试闭环 + Canvas 富交互） | draft | PLAN-0006 推迟项圈选、用户确认的 Phase 2 决策；v1 演示/首发反馈可重排 |
| `PLAN-0008` | Agent Team 编排协作对齐 | done | [`REQ-0006`](../requirements/REQ-0006-agent-team-orchestration-alignment.md)、[`RESEARCH-0008`](../research/RESEARCH-0008-multi-agent-orchestration-comparison.md) |
| `PLAN-0009` | Canvas 体验演进（原生 Data Grid、高带宽组件、直接编辑与试跑） | ready | [`PLAN-0006`](PLAN-0006-canvas-browser-activity-tabs.md)、已确认的 P0~P2 演进案 |
| `PLAN-0010` | 桌面端内存与发布体积优化（VS Code 借鉴） | in_progress | [`RESEARCH-0013`](../research/RESEARCH-0013-vscode-footprint-optimization.md) |
| `PLAN-0011` | 仓库架构治理升级（Avernet 借鉴） | done | [`RESEARCH-0012`](../research/RESEARCH-0012-avernet-workdaddy-references.md) |
| `PLAN-0012` | 无人值守会话与自动化产品化（WorkDaddy 借鉴） | in_progress | [`RESEARCH-0012`](../research/RESEARCH-0012-avernet-workdaddy-references.md) |
| `PLAN-0013` | 团队会话编排效率：消除主控轮询空转与协作摩擦 | draft | [`ISSUE-0025`/`0026`/`0027`](../issues/)、开发团队实测会话量化基线（38 waits / 44.9min / $0.376）、上游 `887017560` 与 Pi/Codex/Claude Code 参照 |
| `PLAN-0014` | 非手机上游更新选择性适配 | in_progress | [计划与保护合同](PLAN-0014-selective-upstream-nonmobile.md)、首批集成 TASK-0171、后续审查 RESEARCH-0019 |

## 当前执行焦点

Task 状态以各 Task frontmatter 为准；精选执行焦点见 [`tasks/README.md`](../tasks/README.md)，依赖与集成顺序以对应 Plan/Task 合同为准。不要从历史路线叙述推断当前 Task 状态。

## Plan 必须说明

- 目标 Requirement；
- 当前事实和约束；
- 候选方案及代价；
- 阶段和依赖；
- 不做什么；
- 验证、回滚和升级信号；
- 需要写 ADR 的不可逆决策。

当前详细计划保留在 `exprot/` 作为研究来源；新的主动计划应直接写入本目录。
@@
 | ID | 名称 | 状态 | 依据 |
 |---|---|---|---|
 | `PLAN-0034` | Code 项目可视化配置与 JSON 导入导出 | ready | [REQ-0036](../requirements/REQ-0036-code-project-visual-config.md)、[方案](PLAN-0034-code-project-visual-config.md)；JSON 事实源 + md 投影 + 种子迁移；ADR-0163 待写；未实施 |
 | `PLAN-0033` | AIMES 表单演示团队 | verifying | [方案](PLAN-0033-aimes-form-demo-team.md)、[TASK-0622](../tasks/TASK-0622-aimes-form-demo-team.md)；待 Code 会话及 AIMES 菜单实机验收 |
