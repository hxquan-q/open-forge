---
id: TASK-0549
type: task
status: verifying
priority: P2
owner: apps/desktop
requirement:
source: user-request; BUG-0201
related_requirement: []
related_plan: []
related_tasks: []
related_issues: []
related_bugs: [BUG-0201]
execution: serial
branch: unassigned
worktree: unassigned（主工作区串行）
base_commit: 839b5a6af
read_paths:
  - apps/desktop/src/renderer/domains/conversation/components/blocks/tool-views/BashTerminalCard.tsx
  - apps/desktop/src/shared/i18n/locales/zh/chat.json
  - apps/desktop/src/shared/i18n/locales/en/chat.json
write_paths:
  - apps/desktop/src/renderer/domains/conversation/components/blocks/tool-views/BashTerminalCard.tsx
  - apps/desktop/src/renderer/domains/conversation/components/blocks/tool-views/BashTerminalCard.test.tsx
  - apps/desktop/src/shared/i18n/locales/zh/chat.json
  - apps/desktop/src/shared/i18n/locales/en/chat.json
  - project/bugs/BUG-0201-bash-terminal-hardcoded-zh.md
  - project/tasks/TASK-0549-bash-terminal-i18n-polish.md
  - project/bugs/README.md
  - project/tasks/README.md
  - .github/release-notes/fragments/v0.1.5/
  - .github/release-notes/v0.1.5.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Bash 终端卡片后台任务状态本地化收口

## 合同

- 做：`BashTerminalCard` 的执行中与后台任务状态全部走 `chat.bashTerminalCard` catalog；补组件测试与发布说明。
- 不做：不改变 Bash 工具协议、状态枚举、exit code、后台任务 tail、卡片布局或复制行为；不做实机 `verify:ui:*`。
- Given English 界面；When 查看执行中命令或后台任务尾部；Then 不显示硬编码中文。Given 中文界面；Then 文案保持现有语义。
- 验证：组件定向测试、`test:impact`、`bun run check`。

## 交付

- 实际修改与验证：`BashTerminalCard` 执行中、后台任务运行/完成/终止/失败与元信息标签接入 `chat.bashTerminalCard` catalog；新增中英组件测试。已运行：定向 4/4、`bun run check` 全绿；`test:impact` 已执行（6653 项通过），初次失败中 Electron 二进制缺失导致的 2 项在修复本地二进制后重跑通过。
- 评审与集成：已自审 diff，未发现越权写入、密钥或协议/状态语义变化；待 PR 与 CI 复核，尚未合并集成。
- 未运行与风险：未运行实机 `verify:ui:*`（本切片未获明确实机授权）。`test:impact` 仍有既有 macOS 路径断言失败：`scripts/installed-package-root.test.ts` 期望 `/var/...` 而 macOS 实际解析为 `/private/var/...`，与本改动文件和行为无关；待后续单独处理。
- 发布：未授权发布；发布说明 fragment 已随本切片更新并重新汇编。
