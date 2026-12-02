---
id: TASK-0604
type: task
status: done
priority: P2
owner: packages/runtime-node
requirement: []
source: review-follow-up
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0602]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0604-lock-heartbeat-harness
worktree: 主工作区串行
base_commit: 0537641
read_paths:
  - AGENTS.md
  - packages/runtime-node/AGENTS.md
  - packages/runtime-node/src/conversation/conversation-file-lock.ts
  - packages/runtime-node/test/conversation/conversation-file-lock.test.ts
write_paths:
  - packages/runtime-node/test/conversation/conversation-file-lock.test.ts
  - .github/release-notes/fragments/v0.1.6/task-0604-lock-heartbeat-harness.md
  - project/tasks/TASK-0604-lock-heartbeat-harness.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# conversation-file-lock 心跳测试加固

## 合同

- 来源与目标：加固 REQ-0002 性能与可靠性基线下的测试 harness；消除 `conversation-file-lock` 心跳测试在全量并发负载下依赖压缩毫秒时序而产生的误偷锁/ENOENT flake。
- 输入 → 输出：现有测试把心跳、stale 判定和竞争者超时耦合在 15ms/50ms 调度窗口 → 拆成可独立验证的心跳 mtime 刷新、fresh 锁竞争超时与 stale 锁回收用例。
- 做 / 不做：只改测试 harness 与任务/发布记录；不改生产锁实现、不改锁文件格式、不改变 stale/heartbeat 生产默认值。
- Given / When / Then：给定持锁文件已创建，When 心跳运行，Then 在宽松超时内可观察到 mtime 相较创建时间继续变新；给定人工写入过期残留锁，When 竞争者获取锁，Then 可回收并写入自己的 token。
- 保留：锁文件 token+pid+时间格式、release 只删除自己的 token、fresh 锁不得被竞争者抢走、崩溃残留锁的 stale 兜底。
- 验证：定向 `conversation-file-lock.test.ts`、影响面、`test:changed` 与完整 `bun run check`。

## 交付

- 实际修改与验证：拆掉原 15ms/50ms 心跳+竞争耦合用例；新增心跳刷新持锁文件 mtime 的宽限等待断言，并单独覆盖过期残留锁回收。定向 7/7；同一用例重复 12 轮通过；Review 修复后 `test:impact` 7/7、`test:changed` 与完整 `bun run check` 均通过。
- 评审与集成：PR #111 已合并进 xquan，任务按集成结果收口。
- 未运行与风险：未改生产锁实现；该切片降低测试调度敏感性，但不证明进程崩溃跨机器锁语义变化。
- 人工验收：用户在会话级明确授权全自主开发、自测与全绿合并；本任务按已记录的自动化验证、CI 与 Review 结果收口。
- 发布：未授权。
