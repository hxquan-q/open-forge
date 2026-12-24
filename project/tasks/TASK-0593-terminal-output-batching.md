---
id: TASK-0593
type: task
status: done
priority: P2
owner: apps/desktop
requirement: []
source: pi-agent-output-flood-harness
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0590, TASK-0591]
related_issues: []
related_bugs: []
execution: serial
branch: unassigned
worktree: unassigned（主工作区串行）
base_commit: 02931608c
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/src/main/ipc/AGENTS.md
  - apps/desktop/src/main/terminal/terminal-session.ts
  - apps/desktop/src/main/terminal/terminal-service.test.ts
write_paths:
  - apps/desktop/src/main/terminal/terminal-session.ts
  - apps/desktop/src/main/terminal/terminal-service.test.ts
  - .github/release-notes/fragments/v0.1.6/task-0593-terminal-output-batching.md
  - project/tasks/TASK-0593-terminal-output-batching.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# Terminal 输出事件合批性能优化

## 合同

- 来源与目标：pi-desktop 的 flood harness 关注持续输出下的进程 containment 与事件循环时延；Open Forge 已在 TASK-0590 优化尾部缓冲，但主进程仍会把每个 backend chunk 原样转成一次 renderer 事件，高频小块输出会形成 IPC 事件风暴。
- 输入 → 输出：同一终端在短时间窗口内的连续输出 chunk → 保序合并为少量 data 事件；快照缓冲仍保留完整尾部窗口。
- 做 / 不做：只优化 `TerminalSession` 输出 fanout 与定向测试；不改 IPC 协议形状、renderer xterm 接入、PTY backend、不引入依赖。
- Given / When / Then：给定同一输出洪水 → session 广播 → 合并后的 data 事件拼接结果与原顺序完全一致；进程退出前必须先 flush 未发送输出，不得丢尾部数据。
- 保留合同：首个输出仍立即可见；忙/闲跨越、replay、dispose 幂等、退出后忽略输入不变。
- 验证：TerminalSession 定向单测、影响面测试、quick 与完整 check；用小型脚本实测同一同步洪水的 data 事件数下降。

## 交付

- 实际修改与验证：`TerminalSession` 保留首块即时发送，随后按 8ms 窗口与 64K 聚合批次上限（单个 backend chunk 保持原子转发）保序合批；退出前 flush 未发送尾部，dispose 清理窗口与待发送数据；Review 后补强为 replay 先落定待发批次、聚合批次越界前先 flush，并用 MutableDisposable 管理输出计时器。新增/更新 4 个定向合同：快照不重复、连续小块合批、退出前 flush、大批量上限立即 flush。
- 验证结果：定向 terminal service/ring buffer 25/25 通过；`test:impact` 相关两批 18/18 与 32/32 通过；quick gate 与完整 `bun run check` 通过；Review 修补后定向 terminal service/ring buffer 27/27 通过，impact 相关两批 20/20 与 34/34 通过，quick gate 与完整 `bun run check` 通过。Bun 实测 12,000 个 64 字符 chunk（768,000 字符）只产生 13 个 data 事件，事件字节数完整，replay 保持 256K 尾部上限。
- 发布：未授权。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、impact 与完整 `bun run check` 通过证据已在交付记录中齐备，验证边界仅为范围外已知限制（非待人工验收），据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
