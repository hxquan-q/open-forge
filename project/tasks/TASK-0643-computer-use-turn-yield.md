---
id: TASK-0643
type: task
status: verifying
priority: P1
owner: Desktop
requirement: REQ-0033
source: user-request
related_requirement: [REQ-0033]
related_plan: [PLAN-0031]
related_tasks: [TASK-0639, TASK-0641]
related_issues: []
related_bugs: []
execution: serial
branch: main
worktree: unassigned（主工作区串行）
base_commit: 189ba17296b2b14f28277b758f0e19e42e992fe7
read_paths: [apps/desktop, packages/coding-agent, packages/runtime-core]
write_paths: [apps/desktop, packages/coding-agent, docs/adr, project/tasks, .github/release-notes]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-16
updated: 2026-12-16
---
<!-- Copyright The Open Forge contributors. -->

# Windows 电脑操作：按回合让位与返回聊天

## 合同

- 来源与目标：用户实测双击派发后主窗口立刻重新显示；经用户确认，将可见性从单次动作提升到回合，避免观察面与后续操作因窗口显隐反复变化。不承诺此改动能解决所有 Windows 无反应问题。
- Given 用户开启单 Agent Code 会话的电脑操作；When 回合首次实际调用工具；Then 能接管的浮条准备并显示后才最小化主窗口，后续观察和输入不再反复还原。开关开启但未调用工具不改变窗口。
- 回合正常结束且目标仍在前台时不抢焦点，浮条提供「返回聊天」，不能把回合结束标为目标成功。失败或停止在后端确认后非激活复原本回合最小化的窗口；未确认保留失败关闭。用户召回时立即封锁新输入、不再最小化，不代为改动原先已最小化的窗口。
- 保留独占桌面、原生预检、真实前台与键盘焦点引用、输入取消和停止回执。非 GUI 工具、后端能力、截图有效期及无进展算法不在本次范围。
- 归属 Open-Forge-only。串行实施，使用当前候选分支 `chenxvhua`，不切换分支；`main` 仅为集成目标。只做模拟 OS/进程边界、浮条和回合接线的定向行为验证和根 `check`，不使用真实桌面或 Provider。人工验收用记事本快捷方式走观察→双击→输入→返回/接管。

## 交付

- 先执行回归用例确认旧版首次观察时不显示/不让位；最终 Desktop `bun ../../scripts/quality/run-vitest.mjs --run src/main/computer-use src/main/ipc/computer-use.test.ts src/main/agent-runtime/model-call-frame-contract.test.ts` 12 文件 66 项通过；Coding Agent `bun ../../scripts/quality/run-vitest.mjs --run src/features/computer-use` 3 文件 29 项通过。验证保留了停止确认、权限、候选焦点变化、失败关闭及悬浮栏动作隔离。
- 本地自审最终 diff 与运行时终态的触发顺序；独立只读审阅确认观察者在绑定释放前收到已持久化终态，以及原生预检不会发送输入。本记录随本任务候选提交绑定；没有发起集成、推送、发布或真实应用操作。
- 完整 `bun run check` 的 lint、Desktop 类型、包边界、本任务索引和发布说明校验通过；根门禁仍被未修改的 `TASK-0642` 分支元数据、声明头和 `packages/coding-agent/test/compaction.test.ts:193` 的 TS4104 阻断。不绕过门禁；未执行 impact、全量测试、Windows 实机或真实模型验收。若极少数回合在终态前迁移了会话 ID，则由原作用域释放安全恢复，而不是保留最小化。Windows 下是否消除双击无反应仍按[实机复测](../../apps/desktop/docs/computer-use.md#windows-实机复测)验收。
- 发布说明已写入 [v0.1.6 碎片](../../.github/release-notes/fragments/v0.1.6/TASK-0643.md)。
