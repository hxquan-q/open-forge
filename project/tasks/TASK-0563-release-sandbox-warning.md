---
id: TASK-0563
type: task
status: verifying
priority: P1
owner: root
source: release-followup
related_bugs: [BUG-0212]
execution: parallel
branch: task/TASK-0563-release-sandbox-warning
worktree: ../open-forge-wt/task-0563-release-sandbox-warning
base_commit: 3b193b5ec704ceb1bc0f13c93a7a9a9ceba1e27e
read_paths: [.github/workflows/desktop-release.yml, scripts/quality/desktop-release-workflow.test.mjs, project/decisions/waivers/WAIVER-0009-windows-sandbox-skip-0-1-3.md]
write_paths: [.github/workflows/desktop-release.yml, scripts/quality/desktop-release-workflow.test.mjs, .github/release-notes/fragments/v0.1.6/task-0563-release-sandbox-warning.md, project/tasks/TASK-0563-release-sandbox-warning.md, project/tasks/README.md, project/bugs/BUG-0212-release-sandbox-warning-stale-waiver.md, project/bugs/README.md]
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391, TASK-0548, TASK-0556, TASK-0557, TASK-0558, TASK-0559, TASK-0560, TASK-0561, TASK-0562]
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Release 沙盒豁免变量收口

## 合同

- 目标：WAIVER-0009 resolved 后，正式 release workflow 不再读取一次性跳过变量；受控 Windows 沙盒制品校验保持 fail-closed，Release 文案不再出现脱离实际状态的固定警告。
- 做/不做：只改 release workflow 与合同测试/项目记录；不改变受控制品来源、版本号或已发布 v0.1.5。
- 验证：workflow 合同测试、完整 check。

## 交付

- 实际修改：`desktop-release` 不再把过期 `VETTA_SKIP_WINDOWS_SANDBOX` 仓库变量接入打包或发布步骤；发布文案不再附加固定“未包含沙盒”警告；合同测试改为防止该降级接线回归；补充 v0.1.6 发布说明 fragment。
- 验证：`desktop-release-workflow.test.mjs` 35/35 通过；完整 `bun run check` 通过；补充 fragment 后 release notes 测试 41/41 通过。
- 未运行与风险：未重新发布 v0.1.5；已发布 Release 正文里的误报需要人工编辑或通过具备 Release 写权限的通道修正。
