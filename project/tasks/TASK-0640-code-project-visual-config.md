---
id: TASK-0640
type: task
status: verifying
priority: P1
owner: desktop
requirement: REQ-0036
plan: PLAN-0034
source: user-request
related_requirement: [REQ-0036]
related_plan: [PLAN-0034]
related_tasks: []
related_issues: []
related_bugs: []
execution: serial
base_commit: 655cf4c30
read_paths: [apps/desktop, packages/runtime-desktop]
write_paths: [apps/desktop, packages/runtime-desktop, project, docs/adr, .github/release-notes]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-15
updated: 2026-12-15
---
<!-- Copyright The Open Forge contributors. -->

# Code 项目可视化配置与 JSON 导入导出

## 目标与范围

落实 [REQ-0036](../requirements/REQ-0036-code-project-visual-config.md) 与 [PLAN-0034](../plans/PLAN-0034-code-project-visual-config.md)。归属 Open-Forge-only，Markdown 投影属于 Compatibility。存储、IPC 和卡片入口共享合同，在当前 `chenxvhua` 分支串行执行；基线工作树干净，不拆并行写入。不改身份、SSH 路由、生命周期、预设或自动化副作用，不扫描仓库旧配置。

## Given / When / Then

- 已有工作区 Markdown：打开仅预览；首次明确保存后保留原文备份、生成 v1 JSON 与非敏感兼容投影。未知内容可审阅，不自动发布到投影或默认导出。
- 卡片菜单打开表单，编辑和增删行，保存重开仍一致；原生导出只读取最后成功保存的无密码配置，原生导入经校验后进入待保存预览。
- 取消、非法文件不写项目；投影失败不报告成功，保留明确可重试/回滚路径。输入默认遮挡；不声称共享文件工具无法看到工作区 JSON/备份。

## 测试与验收

- 定向验证存储、回滚、IPC、卡片到保存和跨项目导入流程，以及既有提示词消费者合同；运行 quick 和完整 check。未经批准不运行 impact、全量测试或实机 UI。
- 技术自审：表单复用 Dialog、Input、Textarea 和 Button，状态与 IPC 留在连接层；存储与 UI 不改变会话权限。人工功能验收：待用户；发布：未授权，不操作远程。
- 验收入口：Allstar 自主开发 → 项目卡片 → ··· → 项目配置；准备两个项目和虚构测试数据，编辑并增删行、保存重开、导出后在第二个项目导入并确认保存。应看到字段往返、默认导出无密码、导入保存前不修改现有配置。

## 续修：通用项目备注与旧目录兼容

- 用户确认：Git、每个环境、每台服务器各有可选备注，保留项目级「其他」；服务器表单移除两个业务专用目录字段。保持现有入口、保存流程和密码脱敏，不改变部署团队或其授权。
- Given 已有 v1 配置或旧数组/Markdown，When 打开或导入，Then 旧目录值带标签合并到对应服务器备注，不写入源文件；保存或导出后只留下通用结构，再读不会重复追加，旧应用不保证读取新增字段。
- 直接修改现有 schema 边界与表单，复用现有文本域和保存流程，不引入新状态机或迁移框架。
- 验证：配置解析 3 项、临时工作区 11 项、IPC 3 项、卡片流程 20 项通过；`bun run check` 通过（现有发布说明与 Windows skill 链接提示）。未运行 impact、全量测试及实机 UI；仍待人工验收。

## 交付记录

- [ADR-0163](../../docs/adr/0163-code-project-config-json-source.md) 决定 JSON 事实源、旧 Markdown 原文备份、恢复与隐私口径；发布说明进入 v0.1.6 碎片。
- 定向测试使用 Desktop Vitest 配置验证 94 项；runtime-desktop 的 legacy 和双根工具合同 6 项通过。补并发顺序后重跑受影响的 Desktop 3 个文件，33 项全通过（含新增 1 项）。`check:quick` 和完整 `bun run check` 均通过；完整检查仅显示存量发布说明和 Windows skill 符号链接提示。
- 回滚演练使用临时工作区：把字节级原文备份恢复为 Markdown、移开 JSON 后，重新打开可再次预览原内容。投影失败演练证实导出仍读取上次成功版本，重试后投影与新事实源一致。
- 本轮串行候选在 `chenxvhua`，未集成本地 `main`。
- 未运行 impact、全量测试及实机 UI / SSH 连接。原生对话框使用 Electron 边界替身验证，未打开系统窗口或真实状态目录。
