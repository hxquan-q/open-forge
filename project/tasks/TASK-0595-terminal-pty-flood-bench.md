---
id: TASK-0595
type: task
status: done
priority: P2
owner: scripts/perf
requirement: []
source: pi-desktop-managed-process-flood
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0590, TASK-0593, TASK-0594]
related_issues: []
related_bugs: []
execution: serial
branch: unassigned
worktree: unassigned（主工作区串行）
base_commit: 5f0a313c9
read_paths:
  - AGENTS.md
  - apps/desktop/src/main/terminal/terminal-session.ts
  - apps/desktop/src/main/terminal/local-pty-backend.ts
  - scripts/perf/terminal-session-fanout.bench.mjs
write_paths:
  - scripts/perf/terminal-pty-flood.bench.mjs
  - scripts/perf/terminal-pty-flood.bench.test.mjs
  - package.json
  - bun.lock
  - scripts/perf/README.md
  - .github/release-notes/fragments/v0.1.6/task-0595-terminal-pty-flood-bench.md
  - project/tasks/TASK-0595-terminal-pty-flood-bench.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# Terminal 真实 PTY 输出洪水基准

## 合同

- 来源与目标：pi-desktop managed-process flood 用真实进程输出验证 containment、内存与事件循环余量；Open Forge 目前只有 ring buffer 与 fake backend fanout 基准，未覆盖真实 PTY 边界的 chunk 到达形状。
- 输入 → 输出：真实 node-pty 子进程同步写确定性小块洪水 → raw PTY 事件数、TerminalSession data 事件数、字节 hash、退出状态、replay 尾部 oracle、事件循环心跳延迟与 drain 耗时报告。
- 做 / 不做：只新增 perf harness 与测试；不改生产实现、不经 shell、不启动 Electron；为可靠解析终端控制序列，引入仓库已使用同一大版本的成熟 MIT devDependency `strip-ansi`。用 `process.execPath` 直接作为被测子进程，避免 shell 引号/平台差异。
- Given / When / Then：给定真实 PTY 输出洪水 → benchmark → fixture payload 规范化终端控制序列后必须精确到达一次，输出必须先于退出事件送达，进程 exitCode 为 0；任一失败非零退出。
- 验证：参数/小夹具测试、真实 macOS PTY CLI、影响面与完整 check。

## 交付

- 实际修改与验证：新增 `terminal-pty-flood.bench.mjs`，直接 spawn 当前 Node 可执行文件产生真实 PTY 洪水，记录 raw PTY/session 事件数、完成哨兵、按真实 raw chunk 模拟的精确 replay oracle、输出/退出顺序、exitCode 与心跳延迟；Windows 使用 `strip-ansi` 规范化 ConPTY 控制序列后执行同一精确 oracle，并用临时脚本文件避免命令行 quoting；每个 fixture chunk 以短于 120 列宽度的一行写入，避免终端自动换行的边界字符重印干扰传输 oracle；filler 使用无连续重复字符的循环字母表，避免 repeat-character 压缩干扰线性 oracle；README 明确不覆盖交互 shell、renderer IPC 或 xterm。
- 验证结果：定向 5/5 通过；真实 macOS PTY 默认夹具 32,768 chunks/2,097,152 字符退出 0，drain median 71.2ms，raw PTY 10,116 events → session 39 events（约 0.39%），心跳 max 0.88ms；holdout 2,179 chunks/154,709 字符也退出 0；review 加固后 4,096 chunks ×2 rounds 退出 0，heartbeat max 1.46ms；Windows 规范化/脚本文件加固后 4,096 chunks 退出 0，heartbeat max 1.94ms；quick gate 通过；`test:impact` 触发完整 workspace 测试并通过；完整 `bun run check` 通过。
- 发布：未授权。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、impact 与完整 `bun run check` 通过证据已在交付记录中齐备，验证边界仅为范围外已知限制（非待人工验收），据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明归入未发布 v0.1.6；未改已发布正文、未升版本。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
