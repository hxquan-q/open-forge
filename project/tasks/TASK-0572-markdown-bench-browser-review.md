---
id: TASK-0572
type: task
status: done
priority: P2
owner: apps/desktop
source: pr68-review
related_requirement: [REQ-0002]
execution: serial
branch: task/TASK-0572-markdown-bench-browser-review
worktree: 主工作区串行
base_commit: 1062f58b8de915e0b45c226693b933d7da961001
read_paths:
  - apps/desktop/scripts/markdown-bench-browser.mjs
  - apps/desktop/scripts/markdown-bench-browser.test.ts
  - .github/release-notes/README.md
write_paths:
  - apps/desktop/scripts/markdown-bench-browser.mjs
  - apps/desktop/scripts/markdown-bench-browser.test.ts
  - .github/release-notes/fragments/v0.1.6/task-0571-markdown-bench-browser-fallback.md
  - .github/release-notes/fragments/v0.1.6/task-0572-markdown-bench-browser-review.md
  - project/tasks/
exclusive_paths: []
depends_on: [TASK-0571]
conflicts_with: []
integration_status: integrated
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# Markdown 基准浏览器回退评审修补

## 合同

修复 PR68 Review 指出的三处 harness 合同偏差：系统 Chrome 缺失也要进入聚合诊断；`VETTA_TEST_BROWSER` 空白值保持原入口语义，不静默改写；内部基准改进归入 Release Notes「其他」。

## 验收

- Given 捆绑 Chromium 与系统 Chrome 都缺失；When 启动失败；Then 错误说明两条路径、安装捆绑浏览器/系统 Chrome/显式通道三种处理办法。
- Given `VETTA_TEST_BROWSER` 只含空白；When 计算启动计划；Then 仍按显式通道传给 Playwright。
- Given Release Notes 碎片；When 分类；Then 内部 benchmark 改动在「其他」。

## 验证记录

- 定向：`markdown-bench-browser.test.ts` 5/5 通过。
- 影响面：`test:impact` 相关 desktop 测试通过。
- 完整：`bun run check` 通过。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、impact 与完整 `bun run check` 通过证据已在交付记录中齐备，验证边界仅为范围外已知限制（非待人工验收），据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
