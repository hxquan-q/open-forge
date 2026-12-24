---
id: BUG-0216
type: bug
status: done
priority: P2
owner: scripts/agents
source: local-baseline
related_tasks: [TASK-0567]
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# 自主发布 harness 测试泄漏宿主机 Git URL rewrite 配置

## 实际/期望

- 实际：在配置 `url.<proxy>.insteadOf=https://github.com/` 的开发机上，`scripts/agents/release.test.mjs` 的临时仓库 origin 被 Git 重写成代理 URL，8 个发布器用例先失败于 `publisher repository does not match origin`，无法覆盖后续发布授权语义。
- 期望：发布 harness 的临时 Git 仓库只受测试显式配置影响，在开发机、CI 与不同 credential proxy 环境下结果一致。

## 最小复现

1. 宿主机配置 `git config --global url.https://git-manager.devin.ai/proxy/github.com/.insteadOf https://github.com/`。
2. 运行 `bun scripts/quality/run-vitest.mjs --run scripts/agents/release.test.mjs`。
3. 修复前 8/9 个用例失败，首个错误为 `publisher repository does not match origin`；`git config --get remote.origin.url` 是正确 GitHub URL，但 `git remote get-url origin` 被 rewrite 成代理 URL。

## 回归测试

- 同一测试文件在 stub 空 Git global config 后全部通过；该测试本身即为回归。

## 2026-12-14 收尾
- 静态审视：本 Bug 属测试确定性/基础设施修复，改前失败基线、改后回归（测试本身及影响面）已在修复记录中齐备，不含生产行为变化，据此收尾。
- 状态：verifying → done，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
