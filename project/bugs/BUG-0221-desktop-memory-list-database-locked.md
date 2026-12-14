---
id: BUG-0221
type: bug
status: done
priority: P2
owner: apps/desktop
requirement:
plan:
source: user-request
related_requirement: []
related_plan: []
related_tasks: [TASK-0589]
related_issues: []
created: 2026-12-01
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# Desktop 记忆页首次加载并发打开 SQLite 触发 database is locked

## 用户流程

- Given：Fresh Desktop 首次打开 `/memory`（或其他并发记忆控制调用发生在同一空库上）。
- When：页面挂载后列表模型发起记忆列表请求；开发态 StrictMode/并发调用可能同时触发多次 `vetta:memory:list`。
- Then：列表应直接显示空态；实际主进程报 `MemoryContractError: database is locked`，页面显示 `Failed to load`，需手动 Retry。

## 实际行为

Fresh `verify:ui` 重启后打开 `/memory`，列表区先显示 `Failed to load` 与 `Retry`；主进程日志：`Error occurred in handler for 'vetta:memory:list': MemoryContractError: database is locked`。点击 Retry 后列表恢复为 `No memories yet`。

## 期望行为

同一进程内并发记忆控制调用共享同一 SQLite worker/store lease，请求串行执行；首次打开空库不因重复建连/迁移互斥而失败，页面首屏直接进入空态。

## 环境与失败证据

- 应用版本、提交、操作系统：Open Forge Desktop 0.1.5 工作树 `xquan` @ `abaadf249`；Linux x86_64；Fresh `verify:ui`（workspaceId `5863c82a`，runId `3dd267e7-cb62-4f3e-abbe-45ff29f7bef4`）。
- 失败测试/CI 用例与命令（若适用）：`bun run verify:ui:pw run-code --filename=/tmp/ui-fresh-finish-tour.js`；日志文件 `home/desktop-app/logs/main/2026-12-01.log` 第 308 行附近记录 `vetta:memory:list` `database is locked`。
- CI run URL 与脱敏后的关键输出（若适用）：无 CI；本地 Fresh UI 与主进程日志证据。
- 基线对照或重跑结果：点击 Retry 后同一路径成功返回空列表；说明失败是首次并发建连/迁移窗口，不是持久数据损坏。

## 最小复现

1. 启动 Fresh `verify:ui` Desktop，完成/跳过首启向导与产品导览。
2. 打开 `/#/memory`。
3. 观察列表区：可能先显示 `Failed to load`；主进程日志出现 `vetta:memory:list` `database is locked`。
4. 点击 `Retry` 后列表恢复空态。

## 影响

用户首次访问记忆页可能看到错误态并需要手动重试；开发态 StrictMode 双 effect 与真实并发 IPC（搜索/详情/更正与列表同时发生）都可能触发同一窗口。

## 根因证据

`MemoryControlService.withStore` 每次调用直接 `SqliteMemoryWorkerStore.open` 并在 `finally` `store.close()`；并发调用会各自启动 worker 并对同一 `memory.sqlite` 执行 `handleOpen`（建连 + `journal_mode=WAL` + 迁移）。仓库已有同进程引用计数池 `acquireMemoryStoreLease`（BUG-0147/R3）用于共享 worker 串行化请求，控制面原未使用；即使控制面改用 lease，`acquireMemoryStoreLease` 也只在 `await SqliteMemoryWorkerStore.open` 之后写入 `sharedStores`，首次并发 open 仍会让多个 caller 同时建连，二者叠加形成 `database is locked` 窗口。

## 回归测试

`apps/desktop/src/main/memory/memory-control-service.test.ts` 新增空记忆目录并发 `list` 用例：两次并发 `service.list` 都必须成功返回空列表；旧实现各自 open worker 时失败。`packages/runtime-node/test/memory/worker-lifecycle.test.ts` 新增并发首次 `acquireMemoryStoreLease` 用例：两个 owner 共享同一次 open 后都能读空结果；旧 lease 实现只在 open 完成后登记 `sharedStores`，并发首开仍可能双开。

## 修复与验证

- 修复：`MemoryControlService.withStore` 改用 `acquireMemoryStoreLease`（owner `desktop-memory-control`）；`acquireMemoryStoreLease` 增加 `openingStores`，只在 `sharedStores` 登记完成后放行等待者，失败会 reject 并清理。
- 测试：`memory-control-service.test.ts` 11/11、`worker-lifecycle.test.ts` 5/5；`bun run test:impact -- <4 files>` desktop direct/related 11/11、runtime-node direct 5/5、related 64/64。
- 检查：`check:quick`、`check-project-indexes`、`bun run check` 均通过。
- 未运行及原因：Fresh `verify:ui` `/memory` 首屏未在本轮重跑；同一路径已由真实存储并发回归覆盖，UI 仅展示列表错误态，主进程修复不改变 IPC/渲染合同。

## 2026-12-14 收尾
- 静态审视：本 Bug 的定向测试与 impact 证据已在修复记录中齐备，但原记录未记载完整 `bun run check`；该缺口由 2026-12-14 用户手跑的全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan`（全包通过）覆盖。验证边界仅为范围外已知限制，据此收尾。
- 状态：verifying → done，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
