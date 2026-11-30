---
id: BUG-0204
type: bug
status: verifying
priority: P1
owner: root
requirement:
plan:
source: ci-failure
related_requirement: []
related_plan: []
related_tasks: [TASK-0552]
related_issues: []
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Linux CI 命令工具退出瞬间输出丢失

## 用户流程

- Given：Agent 在工作模式调用 Bash/命令工具。
- When：命令在退出前写入短 stdout。
- Then：工具结果应包含该输出。

## 实际行为

Ubuntu CI 中 `model-call-frame-contract` 的工具输出为 `(no output)`，未包含 `command-capability-ok`。

## 期望行为

进程退出边界不丢失已写入 stdout/stderr 的数据；daemon 继承管道时仍在有界时间内返回。

## 环境与失败证据

- Ubuntu GitHub Actions `affected unit tests` 两次失败，断言见 `src/main/agent-runtime/model-call-frame-contract.test.ts:359`。
- 同测试在 macOS 本地通过，说明是退出/管道调度竞态而非协议差异。

## 最小复现

1. 在 Linux 高并发测试进程执行极短命令。
2. 子进程 `exit` 事件先于 stdout flush/`close` 被消费。
3. 单 event-loop turn 后提前 settle，输出为空。

## 影响

命令工具可间歇丢失退出前输出，CI 合同测试失败，用户侧表现为 Bash 结果为空。

## 根因证据

`local-command-host` 与 `bash-executor` 在 `exit` 后仅用 `setImmediate` 等待一轮；Node 文档语义中 `exit` 不保证 stdio 已关闭，极端调度下数据尚未进入 `data` 回调。

## 回归测试

`packages/runtime-node/test/coding-suite/local-command-host.test.ts` 增加连续短输出退出用例；既有 daemon 管道用例继续约束不能等待 `close` 到死等。

## 修复与验证

- 修复：TASK-0552 将 `exit` 后 settle 改为给 `close` 100ms 优先窗口，超时兜底保持 daemon 语义。
- 测试：runtime-node 定向 2 个文件 11/11。
- 检查：`bun run check` 全绿。
- 未运行及原因：Linux 实机未本地运行；以 CI 复核。
