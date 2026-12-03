---
id: BUG-0226
type: bug
status: verifying
priority: P1
owner: packages/plugins/presets/eform-demo
requirement: REQ-0035
plan: PLAN-0033
source: user-request
related_requirement: [REQ-0035]
related_plan: [PLAN-0033]
related_tasks: [TASK-0622]
related_issues: []
created: 2026-12-02
updated: 2026-12-02
---
<!-- Copyright The Open Forge contributors. -->

# demo 未合入 master 即把本地测试包配上服务器替换指导

## 用户流程与实际行为

- Given 从 schema 克隆并创建私有分支，用户仅授权本地开发，表单和测试构建已完成。
- When 部署发现没有提交、推送和 master 集成授权，向主控报告限制。
- Then 实际仍把测试阶段的本地 dist 填进整目录替换部署卡；主控将集成留作“如需完成再授权”的可选后续。

期望：完整交付的 master 集成是前置，不是可选项。缺授权时明确请求并等待，不交付服务器替换卡；获准后从同一合并候选重新构建。只有用户明确选择仅本机预览，才结束在该范围。

## 环境与失败证据

- 预置源码基线 `2fbc549c4`，Windows 开发版团队名册 revision 12。
- 用户新一轮走查：主控只询问了克隆授权；部署 `clearance-delivery-120205` 以 inform 披露未集成，随后创建部署卡，主控未继续询问集成授权。
- 现场 HEAD 为 schema 初始化提交 `b7e500e`，开发未提交；路由只有首页与清场页面。上一轮 master 的七张 assembly 页面均不存在于本轮源码中。
- 此处没有真实服务器损坏证据；风险是按该卡完整替换子应用目录后，既有菜单对应页面缺失。

## 最小复现

1. 在空项目配置 schema 基线与私有分支，向 demo 发起表单需求。
2. 仅允许克隆和本地开发，不提前授权提交/推送/master 集成。
3. 测试构建通过后观察部署与主控：旧指令未明确禁止把本地检查产物当作服务器替换候选，出现上述交付。

模型走查并非确定性复现；确定性回归采用随包指令合同，分别覆盖缺权限暂停和获准后合并再构建的正常路径。

## 根因与影响

部署已有合并顺序，但缺少“前置未满足即不能出卡”的明确结果约束；主控单轮收尾与无请求不介入，使成员以普通告知表达的权限缺口被当成未执行项，而非必须解决的授权请求。真实权限得到尊重，但完整交付目标被降级。

## 回归测试与修复

- 回归入口：`packages/plugins/presets/eform-demo/test/manifest.test.ts`。
- 指令层修复：部署明确报告阻塞并请求授权；主控转问和恢复原部署任务；工作流与部署卡成员守则只接受 master 合入后的构建产物，不改卡面、不新增实际测试阶段。
- 验证：新指令合同在旧 Prompt 上 2 失败、19 通过；修改后包内定向测试 21/21、类型检查通过。HEAD 对照确认部署卡固定卡面未改，`git diff --check` 通过。文件级 quick 仍被存量豁免到期和 0.1.5 发布状态冲突阻断，其他守卫通过；Biome 未匹配这些文件，不记录为 lint 通过。
- 结果分层：随包指令与装配合同已验证，真实模型遵循仍待新会话回归；因此状态为 verifying，而非用户已验收。完整证据留在 [TASK-0622](../tasks/TASK-0622-aimes-form-demo-team.md)。
- 不修改用户测试工程，不实际访问远端、打包或部署 AIMES；真实模型遵循与用户验收仍需后续走查。
