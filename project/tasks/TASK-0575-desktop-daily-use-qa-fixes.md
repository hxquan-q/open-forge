---
id: TASK-0575
type: task
status: verifying
priority: P1
owner: apps/desktop
requirement: []
source: user-request
related_requirement: []
related_plan: []
related_tasks: [TASK-0371, TASK-0376, TASK-0121]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0575-desktop-daily-use-qa-fixes
worktree: unassigned（主工作区串行）
base_commit:
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/src/main/memory
  - apps/desktop/src/main/ipc/abilities.ts
  - apps/desktop/src/main/updater.ts
  - apps/desktop/src/renderer/domains/settings/components/useModelsSettingsModel.ts
  - apps/desktop/src/renderer/domains/settings/components/ModelsSettingsView.tsx
  - apps/desktop/src/renderer/domains/settings/components/useModelsSettingsModel.test.tsx
  - apps/desktop/scripts/packaged-native-dependencies.mjs
  - apps/desktop/scripts/prepare-pack.js
  - packages/runtime-node/src/memory/worker
write_paths:
  - apps/desktop/package.json
  - bun.lock
  - apps/desktop/scripts/packaged-native-dependencies.mjs
  - apps/desktop/src/main/app-version.ts
  - apps/desktop/src/main/updater.ts
  - apps/desktop/src/main/ipc/abilities.ts
  - apps/desktop/src/main/memory/memory-control-service.ts
  - apps/desktop/src/main/memory/memory-control-service.test.ts
  - apps/desktop/src/renderer/domains/settings/components/useModelsSettingsModel.ts
  - apps/desktop/src/renderer/domains/settings/components/ModelsSettingsView.tsx
  - apps/desktop/src/renderer/domains/settings/components/useModelsSettingsModel.test.tsx
  - apps/desktop/src/renderer/domains/settings/components/PresetProvidersSection.tsx
  - apps/desktop/src/renderer/domains/settings/components/usePresetProvidersSectionModel.ts
  - apps/desktop/src/renderer/domains/settings/components/usePresetProvidersSectionModel.test.tsx
  - apps/desktop/src/main/app-version.test.ts
  - .github/release-notes/
  - project/tasks/TASK-0575-desktop-daily-use-qa-fixes.md
  - project/tasks/README.md
exclusive_paths:
  - apps/desktop/package.json
  - bun.lock
  - apps/desktop/scripts/packaged-native-dependencies.mjs
  - apps/desktop/src/main/app-version.ts
  - apps/desktop/src/main/updater.ts
  - apps/desktop/src/main/ipc/abilities.ts
  - apps/desktop/src/main/memory/memory-control-service.ts
  - apps/desktop/src/main/memory/memory-control-service.test.ts
  - apps/desktop/src/renderer/domains/settings/components/useModelsSettingsModel.ts
  - apps/desktop/src/renderer/domains/settings/components/ModelsSettingsView.tsx
  - apps/desktop/src/renderer/domains/settings/components/useModelsSettingsModel.test.tsx
  - apps/desktop/src/renderer/domains/settings/components/PresetProvidersSection.tsx
  - apps/desktop/src/renderer/domains/settings/components/usePresetProvidersSectionModel.ts
  - apps/desktop/src/renderer/domains/settings/components/usePresetProvidersSectionModel.test.tsx
  - apps/desktop/src/main/app-version.test.ts
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Desktop 日常使用 QA 修复切片

## 合同

- 来源与目标：Fresh profile 真实 Desktop 日常开发走查发现的可复现缺陷；本轮只修已证实的 Desktop 主进程/打包链问题，不做全量功能重构。
- 输入 → 输出：`verify:ui` Fresh 实例 + mock Provider → 记忆页可加载、能力市场源在 dev 下使用真实版本号、打包依赖清单覆盖记忆 SQLite 驱动。
- 做 / 不做：做 `better-sqlite3` 的 Desktop 运行时解析与打包 staging、dev/packaged 版本号统一读取、模型设置保存失败的可见反馈；不做真实 Provider 凭据保存后端改造、不改记忆数据格式、不发布。
- Given / When / Then：Fresh dev Desktop 打开 `/memory` → 主进程能解析并加载 `better-sqlite3`，页面不再报 `Cannot find module`；dev 打开 `/abilities` → marketplace 源不再因 `app.getVersion()` 为 `0.0.0` 失败；模型设置保存失败 → 用户看到错误提示且表单状态不被误清空。
- 保留：不改变 memory schema/授权/取消语义；不把测试 mock 当生产路径；打包仍按目标平台选择原生依赖。
- 验证：`bun install` 更新锁定；`node --test`/`bun run test:packaging` 中 packaged-native-dependencies 相关用例；`bun run check:quick` 改动文件；代码完成后 `bun run check`。真实 UI 复验沿用已授权 `verify:ui` Fresh 实例。
- 人工验收：工程验证通过后在 Fresh Desktop 复走 `/memory`、`/abilities` 与模型设置保存失败反馈。

## 交付

- 实际修改与验证：首轮已合入 PR #71（Desktop 依赖与 packaged-native-dependencies 增加 `better-sqlite3` staging、`app-version.ts` 版本回退、模型设置保存失败 toast 且保留表单/草稿）。本轮评审修补：`MemoryControlService` 改为首次读写前懒创建 memory 目录（构造不再阻断 IPC 注册/启动）；新增 `app-version.test.ts` 覆盖 packaged/dev 版本回退；补 v0.1.6 release-notes fragment；任务 ID 由 TASK-0570 顺延为 TASK-0575 以解除与 TASK-0570-add-project-menu-regression 的索引冲突。验证：定向 vitest 2 文件 10/10；`bun run test:impact` direct 2 文件 10/10、related 1 文件 8/8；`bun run check:quick` 通过；`bun run check` 通过。首轮 Fresh `verify:ui` 复验：`/memory` 空态无 host 错误、`/abilities` 无 `Invalid desktop app version`、模型保存失败 toast 且表单保留。
- 评审与集成：首轮 PR #71 已合入 xquan；本轮修补在 `task/TASK-0575-desktop-daily-use-qa-fixes` 提交并开 PR，未集成 `main`/`dev`。
- 未运行与风险：未制作/实机验证 packaged 产物；packaged SQLite worker 从 `app.asar` 加载路径仍缺自动化覆盖（评审已记录为后续项）；未改真实 Provider 凭据后端，Linux `safeStorage` 不可用仍会以保存失败提示暴露；QA 中低置信观察（嵌套 `main` landmark、mock 未上报 usage 导致 token 显示 `--`）未改；marketplace 外部源结果仍依赖网络/环境。
- 发布：未授权。
