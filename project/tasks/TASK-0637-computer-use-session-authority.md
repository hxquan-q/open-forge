---
id: TASK-0637
type: task
status: verifying
priority: P1
owner: desktop
requirement: REQ-0033
plan: PLAN-0031
source: user-request-2026-12-15
related_requirement: [REQ-0033]
related_plan: [PLAN-0031]
related_tasks: [TASK-0482, TASK-0638]
related_issues: []
related_bugs: []
execution: serial
branch:
worktree:
base_commit: a55a0ee41
read_paths: [apps/desktop, packages/coding-agent, packages/runtime-core, packages/runtime-desktop, packages/theme-ui, project, docs/adr]
write_paths: [apps/desktop, packages/coding-agent, packages/runtime-core, packages/theme-ui, packages/theme-sdk, project, docs/adr, .github/release-notes]
exclusive_paths: [apps/desktop/src/main/computer-use, packages/coding-agent/src/features/computer-use]
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-15
updated: 2026-12-15
---
<!-- Copyright The Open Forge contributors. -->

# 单 Agent Code 会话电脑操作的可信开关与停止

## 目标与范围

Open-Forge-only；旧隐藏窗口的身份校验与找回为 Compatibility。共享授权与执行接线按阶段串行，只委派只读调查；保持当前用户检出的本地 `chenxvhua` 基线，不建 Task Worktree，不操作远端。保留随包后端、动作 schema 和包边界，不新增逐动作审批、全局开启、托盘/系统快捷键或独立权限页面。旧窗口台账只用于恢复，不新增目标隐藏记录，不抹除待恢复条目。

直接复用通用 prompt metadata 仅能解决模型工具表，无法证明授权来源或过期状态，故采用宿主权威状态与回合绑定。拆除旧 UI 前保留全局单执行者、取消后的后端停止确认、键鼠释放、显示恢复和失败关闭。复用现有回合贡献/执行路径，不另造 Agent Loop 或 OS 级隔离。

## Given / When / Then

1. 新建或重开单 Agent Code 会话，从输入框打开、发送、关闭和重新打开：新会话默认关，已保存会话复用选择，草稿首发绑定实际会话；关时模型工具表完全无电脑操作，Work/团队不会自然开启。其他入口或旧 metadata/context 不是授权凭证。
2. 会话打开后当轮准入：工具表和宿主执行绑定实际会话和回合；开始后关闭不追溯，尚未开始的排队消息重新核验。执行入口在后端不可用时不输入，提供结构化错误。
3. 点击聊天停止或出现取消：直到当前动作结束且收到释放回执，另一回合不得接手。结果未知失败关闭；只在确认安全的情况下重新连接。临时让位不会让 Vetta 无法找回。
4. 已有旧版隐藏记录：仅恢复仍匹配的窗口实例，失败保留待找回记录；不再创建新隐藏记录。

## 验证

- 仓库 Vitest runner 定向测试：真实消息/模型装配、关闭与队列、会话隔离、Work/团队、开关连续交互、IPC 边界、停止与后端异常、旧台账恢复、打包合同。用 fake OS/provider/worker 和可控同步点；不启动真实桌面。
- `bun run check:quick -- <改动文件>`、`bun run check`；impact/changed 等大范围测试不默认执行，实机体验单独获批并记录。
- 工程验证：Desktop 定向 86/86、Coding Agent 与 Runtime 定向 19/19、随包 Python 原生 32/32；完整 `bun run check` 通过。模型检查使用真实 Runtime 与本地假 Provider，未调用真实模型或桌面。未执行 impact/changed/全量测试。
- 技术评审：独立审查提出部分 Unicode 释放、异步发送代际、首发开关同步三处问题，均已修订并复验。UI 使用现有工具栏按钮及正常停止，未做独立实机视觉验证。
- 集成：本地候选，未执行远程操作；人工桌面验证待用户，未授权发布。

已实现的核心方案：信任来源从主窗口 composer 专用 IPC 进入，只在内存中标记已适配的请求对象；未授权请求（包括恢复队列、重试和插件）不能从历史或公开属性恢复凭证。自然队列在同一个底层 Turn 内可能进入新的逻辑输入：每批更新该 Turn 的贡献作用域，混合来源整批不授权。开放了产品无关的 Runtime 进程内请求创建钩子和队列输入已准入通知，不更改公开消息或队列持久格式。

本阶段用户变化随未来 v0.1.6 发行；当前 manifest 0.1.5，沿用同批待发版本使用发布碎片，不改已发布正文。
