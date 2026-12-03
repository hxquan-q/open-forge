---
id: TASK-0628
type: task
status: blocked
priority: P1
owner: apps/desktop/src/main/agent-teams
source: BUG-0225
related_requirement: []
related_plan: []
related_tasks: []
related_issues: []
related_bugs: [BUG-0225]
execution: serial
branch: unassigned
worktree: unassigned（用户授权当前 chenxvhua 主检出串行）
base_commit: 76c68a01f
read_paths: [apps/desktop, packages/agent-team, docs/adr, docs/dev, project, .github/release-notes]
write_paths: [apps/desktop/src/main/agent-teams, packages/agent-team, docs/adr/0115-agent-team-task-completion-continues-inside-team-attempts.md, project, .github/release-notes]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# 修复 Team 完成通知双向回声循环

## 目标与范围

修复 BUG-0225：已终态事项因收到结果而新建的通知处理回合，在公开发布后自然静止，不再给历史发起者递归发完成通知。归属 Upstreamable。当前 chenxvhua 干净，按用户本地主仓授权串行实施，不切换正在使用的检出、不用并行 Agent/Worktree、不推送。

直接改 Prompt/识别回复文本或限制次数不能表达任务责任边界；将 createdByParticipantId 改成 local-user 会篡改归属。采用可选、持久化的 completionNotification（默认 initiator，终态后的通知处理为 none）在现有工作项模型中明确完成交接责任，不新增 Runtime 或模型工具能力。沿规划→准入/执行→结算通知→重试恢复传递，其他任务不受影响。

做：Agent Team 类型/边界校验、Desktop 续跑规划/工作项持久化/通知门禁及恢复传递、实际服务流程回归测试、ADR-0115 与当前版本发布说明、记录。

不做：不改 demo/eform 人设、用户业务工程、用户会话数据、白屏/业务类型错误、过期 waiver，不调用真实 Provider/运行实例或恢复已停止任务，不扩大依赖或包边界。只使用合成/脱敏夹具。

## Given / When / Then 与不变量

- Given 双向委派/提问双方已完成，When 一次结果唤醒另一方仅整合/确认，Then 结果仍进入公开时间线、调度回归静止，不再反向自动唤醒。
- Given 原事项 waiting/attention-required，When 子任务结果恢复其执行，Then 保留原任务完成通知语义；不能一刀切禁止所有包含 notificationIds 的任务回报。
- Given 通知处理期间显式新建委派或提问，When 该新业务完成，Then 仍正常通知发起者；通知处理策略不泄漏到新任务。
- Given 通知响应中断/重试、进程重建，When 工作项恢复，Then 保持持久化完成策略与通知接收去重；停止后不再恢复旧任务，用户新消息的既有语义不变。
- Given 旧工作项未包含新字段，When 读取/执行，Then 默认保留原发起者通知行为；不全局重写历史。非法策略值在入域边界拒绝，身份复用不能改变已有任务策略。

## 验证

1. 先补双向流程正式失败测试，以真实 Team session service/store/journal/planner 装配，Runtime 是真实外部边界 fake；有有界诊断保护，不用任意 sleep，也不访问用户数据。
2. 实现后跑相关 Desktop 定向测试：session concurrency、initiator continuation、collaboration store、notification journal、task control/recovery/attempt runner 等实际受影响路径；补 agent-team 字段兼容/拒绝合同。
3. 验证公开发布不丢结果、普通委派/问题、并发通知、错误状态/恢复、取消/停止/重启及存量记录；保留原失败复现与单向对照。
4. 定向格式/类型检查及 check:quick，发布碎片汇编/校验；impact/全量/完整根 check 按用户既定偏好须单独授权，不自动启动。存量 WAIVER-0008 到期如仍阻断则如实记录，不擅自续期、撤销或跳过。
5. 自审实际 diff（没有授权独立评审机制则明确只有自审），检查所有新字段生产者/消费者/恢复路径。原始内存诊断再跑以验证静止，不把受控 Runtime 结果称真实模型验收。

## 功能验收与交付

修复是 main 进程代码，运行中 dev 不会热更新；需用户重启其 dev 后在新的获准团队会话验证双向协作完成后自然结束、结果可见。不能由本任务擅自重启/恢复用户实例。人工验收前保持 verifying，必需门禁受阻保持 blocked；发布/远端另行授权。

## 发布文案候选与版本阻断

实现过程中发现本地已有 v0.1.5 tag（3b193b5ec），但当前分支清单仍为 0.1.5、说明仍为待定；release-notes --check 拒绝修改已发布版本。已停止向该版追加，撤回本任务临时碎片/汇编差异，不擅自晋升版本或改 tag。下一开发版本由用户确定/准备后再迁入对应碎片，候选文案保存在这里：

> 修复团队成员互相委派、提问后，主控与成员不断回复“收到／等待”而无法自然结束的问题。已完成事项的结果整合回合仍公开显示，但不再反向生成新的完成通知；正常任务交接、显式新委派、失败恢复和停止行为保持。

## 当前实施与验证记录

- 已实现 completionNotification 可选策略、入域值校验、工作项身份一致性、规划/准入/执行/恢复透传、通知记录与旧存储通知读侧过滤；独立通知响应 none，开放业务工作保留原策略，显式新委派仍默认 initiator。完成策略加入既有准入日志，不记用户内容。
- 正式服务回归旧实现失败：双向委派/提问预期两次通知，实际四次；测试有界结束，无任意 sleep。修复后 12 份 Desktop 定向测试 147/147、agent-team 包 12 份合同 96/96 通过；覆盖公开结果、双向静止、新业务、并发、状态错误/恢复、去重、停止/重启、策略序列化/拒绝及身份复用。
- 包 build（tsgo）与 Desktop typecheck:incremental 均 exit 0。最小内存诊断在按更新请求合同传入策略后，双向/单向均 rounds=1、pending=0、retries=0；无真实模型、网络或用户会话写入。并非真实模型功能验收。
- Biome 实检 13 个修改的 TS 文件通过。本轮 quick 首次发现七处修改文件缺声明头，已补齐；复验声明头 missing=0，其他架构/协议/测试卫生/索引等通过。当前 quick 仍 exit 1，仅存量 WAIVER-0008 过期和已发布 v0.1.5 与当前分支说明状态不一致阻断，不把它们当修复全绿。
- 已按原记录更新 ADR-0115、agent-team README。自审生产者/消费者、失败/恢复、旧字段默认、语义身份与停止边界；只有自审，未作独立评审，不新增宿主/插件权限。git diff --check 通过，demo/eform 预置、用户业务工程、原始会话及停止状态未改。
- 本轮临时发布碎片已删除，仅撤回自己的汇编差异，v0.1.5 说明与 HEAD 无差异；候选文案如上。未修改发布 tag、版本或过期 waiver。用户随后明确选择保持豁免与版本不动、仅授权完整根 check，已按选择执行。
- 2026-12-01 获单独授权执行一次完整 `bun run check`（没有 impact/全量测试）：全仓 lint（5337 文件）、root/CLI/Desktop/docs/mobile 类型及 mobile lint exit 0，声明头/包边界/协议/状态索引/测试卫生等守卫通过。整体 exit 1，仅 WAIVER-0008 于 2026-11-30 到期、当前分支 v0.1.5 说明仍待定且与发布 tag 不一致；两项均经用户选择保持，不续期/撤销、不晋升版本、不改已发布记录或跳过检查。Task blocked，不宣称完整检查全绿。
- 本地候选保存：用户已授予主仓/工作区全部本地操作权限；本次实现、回归测试和记录由承载本记录的本地提交绑定，正常提交钩子，不使用 no-verify，不推送/发布。integration_status 保持 pending，表示仍待全局门禁处置和正式验收，不把本地存档当作已验收集成。
- 未执行 impact/全量测试，未运行 UI/dev/真实 Provider/已停止任务；只有自审，无独立评审。后续需要用户重启 dev main 才能实机验收，不擅自操作运行中实例。
