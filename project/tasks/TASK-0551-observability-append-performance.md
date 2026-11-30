---
id: TASK-0551
type: task
status: verifying
priority: P2
owner: apps/desktop
requirement:
source: user-request; BUG-0203
related_requirement: [REQ-0004]
related_plan: []
related_tasks: []
related_issues: []
related_bugs: [BUG-0203]
execution: serial
branch: unassigned
worktree: unassigned（主工作区串行）
base_commit: 839b5a6af
read_paths:
  - apps/desktop/src/main/agent-observability/local-observation-repository.ts
  - apps/desktop/src/main/agent-observability/local-observation-repository.test.ts
write_paths:
  - apps/desktop/src/main/agent-observability/local-observation-repository.ts
  - apps/desktop/src/main/agent-observability/local-observation-repository.test.ts
  - project/bugs/BUG-0203-observability-append-hot-path-scans.md
  - project/tasks/TASK-0551-observability-append-performance.md
  - project/bugs/README.md
  - project/tasks/README.md
  - .github/release-notes/fragments/v0.1.5/
  - .github/release-notes/v0.1.5.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# 优化本地观测 trace append 热路径

## 合同

- 做：移除 append 稳态中的全量 retention 扫描与全量排序；用最旧记录索引保持精确容量淘汰；补容量/时间 tie/重复 id 行为回归与发布说明。
- 不做：不改变 trace schema、查询结果、checkpoint 原子写、retention 外部语义、字节上限、错误上报或远程遥测。
- Given 容量已满且持续 append；When 新 trace 到达；Then 只淘汰精确最旧记录，健康计数和查询顺序不变。
- Given 相同 startedAt 或同一 span id 更新；Then 淘汰顺序与既有 `newestFirst` 语义一致。
- 验证：定向测试、`test:impact`、`bun run check`、同机前后微基准。

## 交付

- 实际修改与验证：append 热路径改为最旧记录懒堆索引；retention 保留在 checkpoint/query 完整边界，append 只执行硬容量；容量、同 timestamp tie、重复 id 替换和恢复后淘汰补回归。已运行：定向 12/12、`test:impact`（direct 12/12、related 369/369）、`bun run check` 全绿；同机微基准容量满载后 2000 次 steady append 从约 130ms 降至约 2.1ms（仅作性能证据，不作为测试阈值）。
- 评审与集成：已自审 diff，未发现越权写入、密钥、trace schema/查询/远程遥测语义变化；待 PR 与 CI 复核，尚未合并集成。
- 未运行与风险：未运行实机 Desktop/UI 验证，本切片为主进程诊断存储性能优化且无界面变化；残余风险为淘汰索引实现复杂度，已由 tie、重复 id、恢复、字节上限和既有持久化测试覆盖。
- 发布：未授权发布；发布说明 fragment 已随本切片更新并重新汇编。
