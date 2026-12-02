---
id: TASK-0610
type: task
status: done
priority: P2
owner: apps/desktop
requirement: []
source: upstream-follow-up
related_requirement: [REQ-0008]
related_plan: []
related_tasks: []
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0610-previous-session-shortcut
worktree: 主工作区串行
base_commit: 772ad96
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/src/shared/shortcuts.ts
  - apps/desktop/src/renderer/root-layout/useRootLayoutModel.ts
  - apps/desktop/src/renderer/domains/command-menu/hooks/useCommandMenuModel.ts
write_paths:
  - apps/desktop/src/shared/shortcuts.ts
  - apps/desktop/src/renderer/domains/command-menu/lib/sidebar-sessions.ts
  - apps/desktop/src/renderer/shared/store/recent-sessions-atoms.ts
  - apps/desktop/src/renderer/shared/store/atoms.ts
  - apps/desktop/src/renderer/shared/lib/platform.ts
  - apps/desktop/src/renderer/shared/lib/platform.test.ts
  - apps/desktop/src/shared/i18n/locales/zh/settings.json
  - apps/desktop/src/shared/i18n/locales/en/settings.json
  - apps/desktop/src/renderer/root-layout/useRootLayoutModel.ts
  - apps/desktop/src/renderer/domains/command-menu/hooks/useCommandMenuModel.ts
  - apps/desktop/src/renderer/domains/command-menu/hooks/useSwitchToPreviousSession.ts
  - apps/desktop/src/renderer/domains/command-menu/hooks/useSwitchToPreviousSession.test.tsx
  - apps/desktop/src/renderer/domains/command-menu/lib/open-session-result.ts
  - apps/desktop/src/renderer/domains/command-menu/lib/previous-session.ts
  - apps/desktop/src/renderer/domains/command-menu/lib/previous-session.test.ts
  - apps/desktop/src/renderer/domains/plugins/runtime/plugin-official-shortcuts.test.ts
  - .github/release-notes/fragments/v0.1.6/task-0610-previous-session-shortcut.md
  - project/tasks/TASK-0610-previous-session-shortcut.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# Ctrl+Tab 返回上一会话

## 合同

- 来源与目标：适配上游 `fb0bba0b5`；两个会话之间高频对照时，不应只能去侧栏或启动器查找。
- 输入 → 输出：按下可配置快捷键「回到上一个会话」（默认 Ctrl+Tab）→ 立即打开最近打开记录中除当前外最近的可用会话；再按一次回到原会话。不在聊天页时回到最近打开的会话。
- 做 / 不做：只做会话切换动作、落点复用和快捷键 catalog/i18n；不新增循环选择界面，不改变启动器检索排序或最近打开记录语义。
- 保留：启动器打开会话的 viewer/interactive/空间落点一致；不可打开或已删除会话跳过；快捷键仍可自定义。
- 验证：纯函数、Hook、命令面板回归与快捷键 catalog 定向测试；影响面、`test:changed`、完整 `bun run check`。

## 交付

- 实际修改与验证：新增可配置 `previous-session` 快捷键（默认 Ctrl+Tab）并接入根布局；新增上一会话纯函数与 Hook，复用启动器会话落点 helper，viewer/interactive/工作空间行为保持一致。补 Windows/Linux 兼容：`ctrl+` 绑定接受对应 `mod+` 序列，确保 Ctrl+Tab 在两平台真实可按。重启后未加载的项目会话按最近记录携带的 cwd 精确重载；批量任务回落到项目根，嵌套普通项目保持自身归属；过期异步结果按代际与活动会话快照丢弃。最终定向 Hook 9/9 通过；`test:impact`、`test:changed`（desktop 1190/1192 文件、6966/6973 测试，2 文件/7 测试按既有 skip）与完整 `bun run check` 均在最终提交通过。
- 评审与集成：PR #117 已合并进 xquan，任务按集成结果收口。
- 未运行与风险：未做真实 Desktop GUI 验证；已用 Hook、纯函数、快捷键序列和命令面板回归覆盖关键状态迁移。
- 人工验收：用户在会话级明确授权全自主开发、自测与全绿合并；本任务按已记录的自动化验证、CI 与 Review 结果收口。
- 发布：未授权。
