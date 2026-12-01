---
id: TASK-0605
type: task
status: verifying
priority: P2
owner: packages/plugins
requirement: []
source: upstream-follow-up
related_requirement: [REQ-0028]
related_plan: []
related_tasks: []
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0605-ui-design-node-hint
worktree: 主工作区串行
base_commit: a57ff81
read_paths:
  - AGENTS.md
  - packages/plugins/AGENTS.md
  - apps/desktop/src/renderer/domains/settings/registry.ts
  - apps/desktop/src/shared/i18n/locales/zh/settings.json
  - packages/plugins/presets/vetta-ui-design/locales/zh.json
  - packages/plugins/presets/vetta-ui-design/locales/en.json
write_paths:
  - packages/plugins/presets/vetta-ui-design/locales/zh.json
  - packages/plugins/presets/vetta-ui-design/locales/en.json
  - packages/plugins/presets/vetta-ui-design/test/engine-node-copy.test.ts
  - packages/plugins/presets/vetta-ui-design/src/canvas/CanvasTab.tsx
  - packages/plugins/presets/vetta-ui-design/test/engine-recovery-ui.test.tsx
  - .github/release-notes/fragments/v0.1.6/task-0605-ui-design-node-hint.md
  - project/tasks/TASK-0605-ui-design-node-hint.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# UI 设计插件 Node 缺失提示路径

## 合同

- 来源与目标：适配上游 `fe93b46a7` 的 UX 文案修复；设置页现名是「应用环境」，`vetta-ui-design` 的 Node 缺失提示仍写「环境管理」，用户无法按提示找到安装入口。
- 输入 → 输出：托管 Node runtime 缺失 → 中文提示指向「设置 → 应用环境」，英文提示指向 “Settings → Environment”。
- 做 / 不做：只改插件本地化文案、画布错误页对该文案的取用与回归测试；不改设置导航、不改插件引擎启动逻辑、不改插件对外开发合同。
- Given / When / Then：给定 `engine.error.node` 文案，When 与当前设置页标签核对，Then 使用现有用户可见名称；不得再出现旧名「环境管理」/“Environments”。给定本机 node 命令无法启动，When 画布进入错误页，Then 显示该设置指引；远端缺 Node 仍保留远端机器信息。
- 保留：插件其余引擎错误文案、i18n key、插值结构与宿主设置页现状。
- 验证：新增本地化一致性测试、插件定向测试、影响面、`test:changed` 与完整 `bun run check`。

## 交付

- 实际修改与验证：中文提示改为「设置 → 应用环境」，英文提示改为 “Settings → Environment”；新增 `engine-node-copy.test.ts` 锁定当前文案并拒绝旧「环境管理」/“Environments” 说法。Review 后补充画布错误页行为：本机 `node` ENOENT（含 Electron IPC 包装）显示安装指引，远端缺 Node 保留远端机器详情；`engine-recovery-ui.test.tsx` 3/3。最终插件包完整测试 132/132、938/938；`test:impact` 132/132、938/938；`test:changed` 与完整 `bun run check` 均通过。
- 评审与集成：三轮 Review 发现（未使用文案、IPC 前缀、测试通道名）均已修复并 triage；最终 Review 0 findings；CI 待 Windows affected tests 收尾。
- 未运行与风险：未启动 Desktop 做人工点击验收；该切片只覆盖缺少托管 Node 时的静态提示文案与画布错误页取用，不改变设置导航或运行时安装行为。
- 发布：未授权。
