---
id: BUG-0211
type: bug
status: verifying
priority: P1
owner: root
related_tasks: [TASK-0559]
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Desktop release 默认平台范围包含 Linux

## 症状

用户当前只发布 Windows 与 macOS 桌面版本，但 `desktop-release` 的 tag 发布矩阵固定包含 Linux，发布结果会额外产出并上传 Linux 安装包。

## 影响

正式发布通道与用户声明的发布范围不一致，会产生未要求的 Linux 制品与更新元数据。

## 验收

- tag 或默认手动发布只包含 Windows 与 macOS matrix。
- 手动选择 `platforms=all` 时仍保留 Linux 构建、验证和 `latest-linux.yml`。
