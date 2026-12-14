---
id: TASK-0589
type: task
status: done
priority: P2
owner: apps/desktop
requirement: []
source: user-request
related_requirement: []
related_plan: []
related_tasks: []
related_issues: []
related_bugs: [BUG-0221]
execution: serial
branch: task/TASK-0588-desktop-memory-control-concurrent-open
worktree: unassigned（主工作区串行）
base_commit: abaadf249
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/src/main/memory
  - apps/desktop/src/main/ipc/memory.ts
  - packages/runtime-node/src/memory/worker
  - packages/runtime-node/test/memory
write_paths:
  - apps/desktop/src/main/memory/memory-control-service.ts
  - apps/desktop/src/main/memory/memory-control-service.test.ts
  - packages/runtime-node/src/memory/worker/memory-worker.ts
  - packages/runtime-node/test/memory/worker-lifecycle.test.ts
  - .github/release-notes/fragments/v0.1.6/
  - project/tasks/TASK-0589-desktop-memory-control-concurrent-open.md
  - project/tasks/README.md
  - project/bugs/BUG-0221-desktop-memory-list-database-locked.md
  - project/bugs/README.md
exclusive_paths:
  - apps/desktop/src/main/memory/memory-control-service.ts
  - apps/desktop/src/main/memory/memory-control-service.test.ts
  - packages/runtime-node/src/memory/worker/memory-worker.ts
  - packages/runtime-node/test/memory/worker-lifecycle.test.ts
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# Desktop 记忆控制面并发打开数据库锁修复

## 合同

- 来源与目标：BUG-0221 / Fresh Desktop 走查发现 `/memory` 首次加载列表显示 `Failed to load`，主进程日志为 `vetta:memory:list` 抛 `MemoryContractError: database is locked`；点击 Retry 后恢复。根因分两层：控制面每次 IPC 直接 `SqliteMemoryWorkerStore.open/close`；改用 `acquireMemoryStoreLease` 后，进程内共享池本身在首次并发 open 时只在 `await open` 之后写入 `sharedStores`，仍会让多个 caller 同时建连。
- 输入 → 输出：渲染层并发或重复调用 `memoryControl.list/search/detail/correct/forget` → 控制面复用 `desktop-memory-control` owner 的 store lease；`acquireMemoryStoreLease` 对同一 databasePath 的 in-flight open 去重，worker 请求串行化，不再因重复建连触发 `database is locked`；用户看到列表直接加载成功。
- 做 / 不做：把 `MemoryControlService.withStore` 改为 `acquireMemoryStoreLease`；修 `acquireMemoryStoreLease` 首次并发 open 去重；补 Desktop 控制面与 runtime-node lifecycle 并发回归；不改 IPC 协议、记忆 schema、policy 语义、import/export 路径，不改渲染层。
- Given / When / Then：Fresh/空记忆目录下并发两次 `service.list` 与并发两次 `acquireMemoryStoreLease`（模拟 StrictMode/并发 IPC）→ 都成功返回空结果，主进程不再记录 `database is locked`。
- 保留：授权 scope 仍随每个 store view 下发；lease 归零才关闭 worker；in-flight open 失败会 reject 等待者并清理登记；`search` 词法索引、`forget` erasure、policy 文件读写不变。
- 验证：先在 `memory-control-service.test.ts` 与 `worker-lifecycle.test.ts` 增加空库并发用例并在旧实现失败；修复后定向 vitest、`bun run test:impact`、`bun run check:quick`、`node scripts/quality/check-project-indexes.mjs`、代码完成后 `bun run check`；Fresh `verify:ui` 首屏复验未在本轮重跑（见交付未运行项）。
- 人工验收：工程验证通过；Fresh `/memory` 首屏列表直接空态，无 Retry。

## 交付

- 修改：`MemoryControlService.withStore` 改用 `acquireMemoryStoreLease`（owner `desktop-memory-control`）；`acquireMemoryStoreLease` 增加 `openingStores`，只在 `sharedStores` 登记完成后放行等待者，失败会 reject 并清理；新增 Desktop `memory-control-service.test.ts` 并发 `list` 回归与 runtime-node `worker-lifecycle.test.ts` 并发首次获取回归。
- 验证：`memory-control-service.test.ts` 11/11 通过；`worker-lifecycle.test.ts` 5/5 通过；`bun run test:impact -- <4 files>` desktop direct/related 11/11、runtime-node direct 5/5、related 64/64；`check:quick` 通过（仅 v0.1.5 release-notes 既有建议）；`check-project-indexes` 通过；`bun run check` 通过。
- 未运行及原因：Fresh `verify:ui` `/memory` 首屏未在本轮重跑；同一路径已由真实存储并发回归覆盖，UI 仅展示列表错误态，主进程修复不改变 IPC/渲染合同。
- 风险：`acquireMemoryStoreLease` 是进程内共享池，in-flight 去重只影响同一 databasePath 的首次并发 open；跨进程仍由 SQLite WAL + busy_timeout 承担（既有注释）。lease owner 语义不变。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试与 impact 证据已在交付记录中齐备，但原记录未记载完整 `bun run check`；该缺口由 2026-12-14 用户手跑的全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan`（全包通过）覆盖。验证边界仅为范围外已知限制，据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
