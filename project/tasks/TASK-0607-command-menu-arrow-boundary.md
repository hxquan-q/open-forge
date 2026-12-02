---
id: TASK-0607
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
branch: task/TASK-0607-command-menu-arrow-boundary
worktree: 主工作区串行
base_commit: 5b3aab5
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/src/renderer/domains/command-menu/hooks/useCommandMenuModel.ts
  - apps/desktop/src/renderer/domains/command-menu/hooks/useCommandMenuModel.test.tsx
write_paths:
  - apps/desktop/src/renderer/domains/command-menu/hooks/useCommandMenuModel.ts
  - apps/desktop/src/renderer/domains/command-menu/hooks/useCommandMenuModel.test.tsx
  - apps/desktop/src/renderer/domains/conversation/connectors/team/TeamChatDelegationFlow.test.tsx
  - .github/release-notes/fragments/v0.1.6/task-0607-command-menu-arrow-boundary.md
  - project/tasks/TASK-0607-command-menu-arrow-boundary.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# 启动器方向键边界 UX 修正

## 合同

- 来源与目标：适配上游 `1e6a7c5c7` 的键盘交互修复；启动器/命令菜单方向键目前在列表顶端或底端回绕，连按方向键冲过头时选中项突然跳到另一端，用户容易迷失位置。
- 输入 → 输出：选中第一行按 `arrowup` 或选中最后一行按 `arrowdown` → 选中项停在原边界行；列表中间仍按方向键逐行移动。
- 做 / 不做：只改命令菜单扁平行选择的边界移动逻辑与回归测试/交付记录；不改启动器条目排序、查询、打开行为、视觉样式或快捷键体系。
- Given / When / Then：给定过滤后的扁平行列表，When 在第一行按 `arrowup`，Then 仍选中第一行；When 连续按 `arrowdown` 到达最后一行后继续按，Then 仍选中最后一行。
- 保留：空列表无选中、锚定行消失后的回退、输入时抑制选中动画、方向键仍通过既有 shortcut scope 处理。
- 验证：命令菜单定向测试、影响面、`test:changed` 与完整 `bun run check`。

## 交付

- 实际修改与验证：方向键移动由模运算回绕改为夹紧在扁平行列表边界，回归测试同时覆盖首行 `arrowup` 与末行继续 `arrowdown`。先红后绿定向 25/25；`test:impact` 相关 desktop 13/13 文件、103/103 测试通过；`test:changed` 通过；合并最新 `xquan` 后完整 `bun run check` 通过。Fresh Desktop 实机 Playwright 验证 13 行命令菜单：首行 `ArrowUp` 后选中不变、到达末行后继续 `ArrowDown` 选中不变，Console 0 errors；验证实例已停止。macOS CI 高并发暴露既有团队委派测试竞态：重开后点击展开过程段的同一轮断言可能早于成员卡片渲染；已将断言改为 `waitFor` 等待目标出现且不放宽最终数量/内容合同，定向 `TeamChatDelegationFlow.test.tsx` 6/6 通过，修改前本地重复 5 轮通过。
- 评审与集成：PR #114 已合并进 xquan，任务按集成结果收口。
- 未运行与风险：未做人工视觉截图审查；该切片只改变键盘边界行为，不改变列表内容、排序、打开行为或视觉样式。
- 人工验收：用户在会话级明确授权全自主开发、自测与全绿合并；本任务按已记录的自动化验证、CI 与 Review 结果收口。
- 发布：未授权。
