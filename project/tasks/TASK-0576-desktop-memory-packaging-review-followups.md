---
id: TASK-0576
type: task
status: in_progress
priority: P1
owner: apps/desktop
requirement: []
source: user-request
related_requirement: []
related_plan: []
related_tasks: [TASK-0575, TASK-0371, TASK-0376]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0576-desktop-memory-packaging-review-followups
worktree: unassigned（主工作区串行）
base_commit:
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/src/main/memory
  - apps/desktop/src/main/projects/memory-identity-storage.ts
  - apps/desktop/src/main/ipc
  - apps/desktop/scripts/staged-deps-cleanlist.mjs
  - apps/desktop/scripts/packaged-native-dependencies.mjs
  - apps/desktop/scripts/prepare-pack.js
  - apps/desktop/scripts/memory-native-staging.mjs
write_paths:
  - apps/desktop/src/main/memory/memory-control-service.ts
  - apps/desktop/src/main/memory/memory-control-service.test.ts
  - apps/desktop/scripts/staged-deps-cleanlist.mjs
  - apps/desktop/scripts/packaged-native-dependencies.test.mjs
  - apps/desktop/scripts/memory-native-staging.node-test.mjs
  - .github/release-notes/fragments/v0.1.6/
  - project/tasks/TASK-0576-desktop-memory-packaging-review-followups.md
  - project/tasks/README.md
exclusive_paths:
  - apps/desktop/src/main/memory/memory-control-service.ts
  - apps/desktop/src/main/memory/memory-control-service.test.ts
  - apps/desktop/scripts/staged-deps-cleanlist.mjs
  - apps/desktop/scripts/packaged-native-dependencies.test.mjs
  - apps/desktop/scripts/memory-native-staging.node-test.mjs
  - .github/release-notes/fragments/v0.1.6/
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# Desktop 记忆/打包评审修补

## 合同

- 来源与目标：PR #71/#73 评审遗留三项——记忆身份注册表读取失败仍可能阻断启动、`better-sqlite3` 异平台 prebuild 未裁剪、packaged 记忆 SQLite 缺少运行验证。本轮只修这些已确认/已升级问题。
- 输入 → 输出：最新 `xquan` + 评审发现 → Desktop 启动不被记忆注册表读取失败阻断；打包产物按目标平台保留 SQLite binding，并有自动化加载验证。
- 做 / 不做：做惰性 scope 解析或等价最小隔离、cleanlist prebuild 文件裁剪、staging/nativeBinding 验证；不做记忆 schema/授权语义变化、不改真实 Provider、不发布。
- Given / When / Then：损坏或不可读的 `identity-registry.json` 存在时启动 Desktop → IPC 注册与 `markReady` 不被记忆控制面阻断，首次实际记忆操作才暴露错误；构建 linux/win32/darwin 目标 staging → `better-sqlite3/prebuilds` 只保留目标平台 binding，且 staging 后可用显式 `nativeBinding` 跑最小 SQL 合同。
- 保留：损坏注册表仍在需要记忆身份/控制面时显式报错，不静默重建；不改变 memory schema、scope 授权、取消语义；打包仍按目标平台选择原生依赖。
- 验证：定向 vitest（memory control / identity storage / app-version）、`node --test` 打包脚本用例、`bun run test:impact`、`bun run check:quick`、代码完成后 `bun run check`。
- 人工验收：工程验证通过；UI 复验仅在确有 Renderer 变化时沿用已授权 `verify:ui` Fresh 实例，本轮主要是主进程/打包链。

## 交付

- 实际修改与验证：待补。
- 评审与集成：待补。
- 未运行与风险：待补。
- 发布：未授权。
