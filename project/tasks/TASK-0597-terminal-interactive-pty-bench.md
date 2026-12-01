---
id: TASK-0597
type: task
status: verifying
priority: P2
owner: scripts/perf
requirement: []
source: user-request
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0595, TASK-0596]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0597-terminal-interactive-pty
worktree: unassigned（主工作区串行）
base_commit: cbbe514c1
read_paths:
  - AGENTS.md
  - apps/desktop/src/main/terminal/local-pty-backend.ts
  - apps/desktop/src/main/terminal/resolve-terminal-shell.ts
  - apps/desktop/src/main/terminal/terminal-session.ts
  - scripts/perf/terminal-pty-flood.bench.mjs
write_paths:
  - scripts/perf/terminal-pty-flood.bench.mjs
  - scripts/perf/terminal-pty-interactive.bench.mjs
  - scripts/perf/terminal-pty-interactive.bench.test.mjs
  - scripts/perf/README.md
  - .github/release-notes/fragments/v0.1.6/task-0597-terminal-interactive-pty-bench.md
  - project/tasks/TASK-0597-terminal-interactive-pty-bench.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# Terminal 交互 shell PTY 基准

## 合同

- 来源与目标：REQ-0002 要求真实运行链路可测量；现有真实 PTY benchmark 只覆盖非 shell 子进程洪水，README 明确缺交互 shell 覆盖。
- 输入 → 输出：真实登录 shell PTY + TerminalSession 写入命令与 exit → 一次性 HOME 中启动后 token 端到端延迟、退出收尾延迟、输出/退出顺序、exitCode、事件循环心跳与机器可读报告。
- 做 / 不做：只新增 perf harness、测试与文档；不改生产实现、不启动 Electron/renderer、不覆盖 xterm。
- Given / When / Then：给定 POSIX/PowerShell/cmd 对应的变量拼接命令 → benchmark → 输入 echo 不含完整 token，规范化输出恰好各包含一次完整 token 与尾部 token，二者都先于 exit，exitCode 为 0；任一失败非零退出。
- 保留：不把 shell 启动器差异当生产性能精确指标；跨平台 shell 命令按 resolver 选择的 shell 分支构造；等待有超时，失败时保证回收 PTY。
- 验证：参数与夹具/Oracle 单测、真实 macOS shell CLI、影响面与完整 check。

## 交付

- 实际修改与验证：新增 `terminal-pty-interactive.bench.mjs`，用生产 shell 解析与终端环境构造函数启动真实交互 shell（额外剔除明显凭据变量），经 `TerminalSession` 写入按 POSIX/fish/PowerShell/cmd 分族的变量拼接命令与 `exit`，验证完整 token 恰好一次、输出先于退出、exitCode 为 0，并报告一次性 HOME 中启动后 token 端到端延迟、退出收尾延迟、raw/session 事件数与心跳；导出 flood benchmark 的 node-pty helper 复用，不新增依赖。真实 macOS `/bin/zsh -l` 3 轮 verdict ok，startupToken median 22.07ms、tail+exit median 1.44ms、post-tail exit median 0.008ms、session events 5、raw events 51、heartbeat max 1.43ms；holdout 1 轮通过；`SHELL=/bin/tcsh` 1 轮也验证 token/tail/exitCode 全通过。定向 13/13、影响面 988/988、quick gate 与完整 `bun run check` 通过。
- 发布：未授权。
