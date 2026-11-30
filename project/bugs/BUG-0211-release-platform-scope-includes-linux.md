---
id: BUG-0211
type: bug
status: verifying
priority: P1
owner: root
related_tasks: [TASK-0559, TASK-0560, TASK-0561, TASK-0562]
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Desktop release 默认平台范围包含 Linux

## 症状

用户当前只发布 Windows 与 macOS 桌面版本，但 `desktop-release` 的 tag 发布矩阵固定包含 Linux，发布结果会额外产出并上传 Linux 安装包。

## 影响

正式发布通道与用户声明的发布范围不一致，会产生未要求的 Linux 制品与更新元数据。

## 复现与环境

- 用户操作流程：推送匹配 Desktop 版本的 tag，或不选择平台直接手动运行 `desktop-release`。
- 实际行为：prepare matrix 固定追加 Linux leg，发布会生成并上传 Linux 制品。
- 期望行为：默认只生成用户当前声明发布的 Windows/macOS 制品；Linux 只有显式选择才进入。
- 环境：GitHub Actions `desktop-release`，版本 v0.1.5 发布准备；与操作系统客户端无关。
- 根因证据：原 workflow 中 `MATRIX` 无条件拼接 `${LINUX}`，`METADATA` 无条件包含 `latest-linux.yml`；置信度高。
- 回归测试：`scripts/quality/desktop-release-workflow.test.mjs` 直接执行 prepare 的 bash matrix 逻辑；旧实现默认输出包含 `linux` 与 `latest-linux.yml`，因此断言 `["windows", "macos-arm64", "macos-x64"]` 会失败。

## 验收

- tag 或默认手动发布只包含 Windows 与 macOS matrix。
- 手动选择 `platforms=all` 时仍保留 Linux 构建、验证和 `latest-linux.yml`。
- 修复验证：上述合同测试 35/35 通过，完整 `bun run check` 通过；真实发布 workflow 未运行。
