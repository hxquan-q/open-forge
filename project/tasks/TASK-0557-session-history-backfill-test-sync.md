---
id: TASK-0557
type: task
status: done
priority: P2
owner: root
source: ci-failure
related_bugs: [BUG-0209]
execution: parallel
branch: task/TASK-0557-session-history-backfill-test-sync
worktree: ../open-forge-wt/task-0557-session-history-backfill-test-sync
base_commit: 321b9b98c9ef8d1b8acee1ed25828360d00d6770
read_paths:
  - apps/desktop/src/renderer/domains/conversation/hooks/useSessionManager.session-switch.test.ts
  - apps/desktop/src/renderer/domains/conversation/hooks/useSessionOpener.ts
write_paths:
  - apps/desktop/src/renderer/domains/conversation/hooks/useSessionManager.session-switch.test.ts
  - project/tasks/TASK-0557-session-history-backfill-test-sync.md
  - project/tasks/README.md
  - project/bugs/BUG-0209-session-history-backfill-test-race.md
  - project/bugs/README.md
  - .github/release-notes/fragments/v0.1.5/task-0557-session-history-backfill-test-sync.md
  - .github/release-notes/v0.1.5.md
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391]
integration_status: integrated
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# 会话历史回填测试同步修复

## 合同

- 目标：修复 BUG-0209；消除 `runtime fallback` 用例在 CI 高负载下因微任务/计时器顺序产生的偶红。
- 做/不做：只调整测试对异步历史回填的同步等待方式；不改生产实现、历史加载顺序、idle 调度、预览或会话状态机。
- Given / When / Then：已有会话打开后 full history 延迟返回；解析该 Promise；测试等待 canonical 历史真正落入 store 后断言用户消息。
- 保留：会话切换 newest-wins、preview 优先、canonical 回填、乐观消息归位与性能埋点语义。
- 验证：定向 session-switch 测试重复运行、`test:impact`、`bun run check`。
- 人工验收：不适用（测试可靠性修复）。

## 交付

- 实际修改：`runtime fallback` 用例不再依赖一次 microtask 加零毫秒 timer 的偶然顺序，改为 `vi.waitFor` 等 canonical 历史真实落入 store；新增 BUG-0209、索引与发布说明 fragment。
- 验证：定向 session-switch 测试连续 3 轮 9/9 通过，两处脆弱定时等待改后单轮 9/9 通过；`test:impact` desktop direct 9/9 通过；`bun run check` 通过；`bun run check:quick` 通过。
- 未运行与风险：未运行真实 Desktop/UI；本切片只验证测试同步方式，不改变生产历史回填性能或顺序。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试与 impact 证据已在交付记录中齐备，但原记录未记载完整 `bun run check`；该缺口由 2026-12-14 用户手跑的全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan`（全包通过）覆盖。验证边界仅为范围外已知限制，据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
