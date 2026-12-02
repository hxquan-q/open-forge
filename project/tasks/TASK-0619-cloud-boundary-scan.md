---
id: TASK-0619
type: task
status: done
priority: P2
owner: apps/desktop
requirement: []
source: harness-feedback
related_requirement: []
related_plan: []
related_tasks: [TASK-0618]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0619-cloud-boundary-scan
worktree: 主工作区串行
base_commit: 24156c3b9
read_paths:
  - AGENTS.md
  - docs/dev/agent-rules/testing.md
  - apps/desktop/src/cloud-boundary.test.ts
write_paths:
  - apps/desktop/src/cloud-boundary.test.ts
  - project/tasks/TASK-0619-cloud-boundary-scan.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-02
updated: 2026-12-02
---
<!-- Copyright The Open Forge contributors. -->

# Cloud 边界扫描测试降噪

## 合同

- 来源与目标：桌面全量并发运行时，`cloud-boundary.test.ts` 多次在 5 秒默认超时点失败；单测独立运行约 300ms。该守卫同步递归读取全部源码，在共享 CPU/磁盘负载下阻塞事件循环，属于 harness 噪声而非产品回归。
- 输入 → 输出：同一份 `apps/desktop/src` 源码树 → 同一组 cloud 边界违规结果；测试在高并发套件中不因同步 IO 扫描策略抖动超时。
- 做 / 不做：只优化该测试的遍历和读取调度；不改变 cloud 边界规则、允许清单、断言内容或覆盖率，不通过删除/跳过断言让测试假通过。
- Given / When / Then：Given 同一源码树无违规；When 并发运行桌面测试；Then 守卫仍扫描全部非测试 TS/TSX 宿主文件并稳定通过。Given 存在违规 import；Then 仍按文件、行号和文本报告。
- 保留：renderer/main/cloud 内部豁免、cloud-slots 豁免、import type 豁免、main.ts 动态 import 豁免。
- 验证：定向测试、重复运行、`test:impact`，跨包 `test:changed`，完整 `bun run check`。

## 交付

- 实际修改与验证：`cloud-boundary.test.ts` 改为 Node recursive readdir + 32 并发分批异步读取，并把行扫描保持为同一规则纯函数；扫描文件集合与旧实现逐一对照为 2424/2424、missing=0、extra=0。定向 1/1 通过，重复 5/5 通过；`test:impact` 1/1 通过；跨包 `test:changed` 通过（desktop 6999/6999，7 skipped）；完整 `bun run check` 通过。
- 评审与集成：PR #129 已集成 xquan（merge `a8d886a3a`）。CI 8/8 通过（packaged E2E 按范围 skipped），Devin Review 无发现、无阻断。
- 未运行与风险：未注入违例做负面端到端演示；行级规则与断言未变，扫描集合已逐一对照。并发稳定性以本轮完整跨包高并发通过为证据，仍可能受极端机器负载影响。
- 发布：未授权。
