---
id: BUG-0213
type: bug
status: verifying
priority: P1
owner: apps/desktop/src/main/agent-teams
source: user-report-2026-12-01
related_requirement: []
related_plan: []
related_tasks: [TASK-0566]
related_issues: []
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# 已完成事项的通知续跑再次通知发起者，双向协作形成回声循环

## 用户流程

- Given 主控向成员委派工作，成员又向主控提出问题，双方事项已经完成。
- When 成员完成通知唤醒主控整合结果，主控回复无新增事项/等待其他成员。
- Then 这次通知处理应公开结果后静止，不能再反向唤醒成员并不断生成新续跑；真正未完成事项的结果交接仍须有效。

## 实际行为与影响

2026-12-01 用户运行快捷开发团队时出现反复确认/等待，手动停止才结束。脱敏轨迹共见 36 个结果整合续跑事项、38 个不同 ID 的通知，自动恢复重试数合计为 0；开发侧后段至少 15 个回合零工具调用。不是重复工具调用或同一通知重复投递，而是每轮回复都新建任务/通知，持续调用模型并膨胀公开历史。

## 最小复现与根因

在内存 Conversation 端口上使用真实 TeamCollaborationStore、TeamNotificationJournal、planTeamInitiatorContinuation，放入主控与成员互为发起者的已完成任务/问题。成员完成一次后，逐轮模拟无工具的正常完成：6 轮后仍有 1 条待通知；仅将主控事项的发起者改为 local-user 的单向控制组，1 轮后待通知为 0。命令在诊断会话以 bun -e 运行，两次都用断言确认旧实现不静止（exit 1）；没有调用 Provider、改真实会话或运行用户工程。

- team-initiator-continuation.ts 为终态 owner 创建 follow-up，沿用 createdByParticipantId。
- team-notification-journal.ts 将这类纯通知响应的完成再次记录为需交付的任务通知；每轮新任务 ID，现有去重与错误重试预算不适用。
- team-turn-coordinator.ts 在结算后调度通知，形成互相唤醒。

环境：Windows、Desktop 0.1.5，修复基线 76c68a01f。原始日志/会话由用户本机保留，不复制正文、个人路径、业务附件或凭据入仓。白屏与用户工程类型错误单独跟踪，不作为本 Bug 的已证明原因。

## 修复合同与回归测试

任务级显式区分终态后的通知处理与真正业务事项：通知处理仍发布结果但不再自动通知其历史发起者；开放事项完成、真实新委派/提问和原有恢复/停止合同保持。策略可选且需持久化/入域校验；旧记录默认原语义，不迁移或删除用户记录。

先在真实 AgentTeamSessionService 装配及 Runtime 外部 fake 上建立可失败双向流程，再验证通知并发合并、开放任务、重试/恢复、停止及序列化兼容。不得用 Prompt 禁止回复、全局静默通知或续跑次数上限代替责任边界。

## 修复与验证

代码已实现任务级 completionNotification 可选策略，开放业务工作保持原完成交接，终态后的独立通知响应仍公开发布但不反向产生通知，策略沿持久化/恢复链传递。正式服务回归旧红新绿；Desktop 147/147、domain 96/96、包 build 和 Desktop 增量类型检查通过，原最小内存场景双向也自然静止。获用户授权的完整根 check 已执行：lint、全部类型和 mobile lint 通过，整体仅被用户选择保留的过期 waiver 与已发布版本说明状态阻断；不伪称全绿。实际模型验收未运行，用户需重启 dev main 后验证。详细记录见 TASK-0566，本地候选不等于已发布或人工接受。
