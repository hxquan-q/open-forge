---
id: TASK-0559
type: task
status: verifying
priority: P1
owner: root
source: user-request
related_bugs: [BUG-0211]
execution: parallel
branch: task/TASK-0559-release-platform-scope
worktree: ../open-forge-wt/task-0559-release-platform-scope
read_paths:
  - .github/workflows/desktop-release.yml
  - scripts/quality/desktop-release-workflow.test.mjs
write_paths:
  - .github/workflows/desktop-release.yml
  - scripts/quality/desktop-release-workflow.test.mjs
  - project/tasks/TASK-0559-release-platform-scope.md
  - project/tasks/README.md
  - project/bugs/BUG-0211-release-platform-scope-includes-linux.md
  - project/bugs/README.md
  - docs/desktop/build-modes.md
  - docs/desktop/build-modes.en.md
  - .github/release-notes/fragments/v0.1.5/task-0559-release-platform-scope.md
  - .github/release-notes/v0.1.5.md
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391, TASK-0548, TASK-0556, TASK-0557, TASK-0558]
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Desktop release 平台范围收口

## 合同

- 目标：修复 BUG-0211；默认发布只覆盖 Windows 与 macOS，Linux 保留为手动显式 opt-in。
- 做/不做：只调整 `desktop-release` matrix 选择与质量合同测试；不删除 Linux 构建脚本、packaged CI 或 Linux 产品支持。
- Given / When / Then：tag 或未选择平台的手动 release 触发 prepare；解析 platform matrix；只包含 Windows 与按签名条件保留的 macOS。手动选择 `platforms=all` 时追加 Linux 与 `latest-linux.yml`。
- 保留：macOS 签名剔除/显式豁免、Windows 沙盒制品校验、质量门禁、publish/verify 分离。
- 验证：desktop-release workflow 合同测试、quality 定向测试、`bun run check`。
- 人工验收：不适用（发布自动化合同）。

## 交付

- 实际修改：`desktop-release` 新增 `platforms` 手动输入，tag/默认值为 `windows-macos`；prepare 动态组装 matrix 与 updater metadata，只有显式 `platforms=all` 才追加 Linux leg 与 `latest-linux.yml`；同步更新中英文发版指南、发布说明碎片与 BUG 回归证据。质量合同测试直接执行 prepare 的 bash matrix 逻辑，覆盖默认、all 与非法输入。
- 验证：`desktop-release-workflow.test.mjs` + `release-notes.test.mjs` 60/60 通过；完整 `bun run check` 通过。
- 未运行与风险：未触发真实 release workflow；macOS 是否进入正式发布矩阵仍取决于签名/公证凭据或显式 unsigned 豁免。
