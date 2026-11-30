---
id: BUG-0212
type: bug
status: verifying
priority: P1
owner: root
related_tasks: [TASK-0563]
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Release 沙盒警告受过期豁免变量误导

## 复现与环境

- 用户操作流程：恢复受控 Windows 沙盒制品链后，保留过期 WAIVER-0009 仓库变量并发布 Windows/macOS。
- 实际行为：v0.1.5 release workflow 仍把 `VETTA_SKIP_WINDOWS_SANDBOX=1` 传入打包和发布步骤，既降级制品校验为告警，又在 Release 正文追加“Windows 产物未包含内置沙盒”。
- 期望行为：WAIVER-0009 resolved 后正式发布 workflow 不再读取该一次性豁免变量；受控制品缺失必须阻断，Release 文案不得脱离实际制品状态误报。
- 环境：GitHub Actions `desktop-release` tag 发布；与客户端操作系统无关。
- 根因证据：v0.1.5 Windows build 日志显示 prepare action 已下载并 probe 受控沙盒，且三个 exe 被签名进 `win-unpacked/resources/sandbox/windows`；publish job 同时因变量为 1 追加未包含沙盒警告。置信度高。
- 回归测试：`scripts/quality/desktop-release-workflow.test.mjs` 断言 release workflow 不再包含 `VETTA_SKIP_WINDOWS_SANDBOX` / `VETTA_SKIP_SANDBOX_ARTIFACT_CHECK` 接线；旧实现会因仍包含两者和警告文案而失败。
