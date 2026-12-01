---
id: TASK-0588
type: task
status: verifying
priority: P1
owner: apps/desktop
requirement: []
source: task-0585-packaged-host-port-e2e
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0569, TASK-0584, TASK-0585]
related_issues: []
related_bugs: [BUG-0217]
execution: serial
branch: task/TASK-0586-packaged-first-task-e2e
worktree: 主工作区串行
base_commit: 0e38e2c48
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/wdio.conf.ts
  - apps/desktop/src/main/app-debug/runtime-canary/contracts.ts
  - apps/desktop/src/main/app-debug/runtime-canary/provider.ts
  - apps/desktop/src/main/app-debug/runtime-canary/provider.test.ts
  - apps/desktop/e2e/smoke.e2e.ts
  - apps/desktop/e2e/packaged-resources.e2e.ts
  - apps/desktop/src/preload/host-transport.ts
  - apps/desktop/src/preload/apis/session.ts
  - apps/desktop/src/main/app-debug/runtime-canary/provider.ts
  - apps/desktop/src/main/app-debug/runtime-canary/contracts.ts
write_paths:
  - apps/desktop/e2e/packaged-resources.e2e.ts
  - apps/desktop/wdio.conf.ts
  - apps/desktop/src/main/app-debug/runtime-canary/contracts.ts
  - apps/desktop/src/main/app-debug/runtime-canary/provider.ts
  - apps/desktop/src/main/app-debug/runtime-canary/provider.test.ts
  - .github/release-notes/fragments/v0.1.6/task-0586-packaged-first-task-e2e.md
  - project/tasks/TASK-0586-packaged-first-task-e2e.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Packaged Desktop 首条开发任务落地 E2E 覆盖

## 合同

- 来源与目标：TASK-0585 已覆盖 Host MessagePort 订阅握手，但真实 macOS 实机曾暴露「首条开发任务长时间无工具/文件落地」风险；本切片补 packaged 环境下从创建会话到发送首条 prompt、收到确定响应并落盘/清理的最小端到端合同。
- 输入 → 输出：packaged Desktop + 本地确定性模型夹具 → 创建临时项目/会话并发送首条开发 prompt → 模型响应与工具/文件结果可按合同断言，无真实 Provider、无付费调用。
- 做 / 不做：只补 packaged E2E 与必要 harness 夹具；优先复用 runtime-canary 的本地 OpenAI responses 模型夹具/响应帧模式；不改产品 UI、Host 协议或模型协议，不接入真实 Provider。
- Given / When / Then：packaged Desktop 已启动且本地模型服务可用 → 测试经 preload/Host API 创建真实会话、发送首条 prompt 并等待终态 → 断言助手输出/会话消息或约定文件落地，且临时会话被释放删除；传输、模型夹具、会话终态任一失败都使测试失败。
- 验证：定向 packaged spec、完整 packaged E2E、影响面测试、完整 `bun run check`；如修改模型夹具行为，补充对应单元/合同测试。

## 交付

- 实际修改：复用 runtime-canary 本地 OpenAI Responses 夹具，新增首条开发写文件响应分支；packaged WDIO 在隔离 E2E 配置中合入该模型夹具；E2E 通过 packaged preload 领取 Host 令牌、创建 coding 会话、订阅 Host MessagePort 事件、发送首条 prompt，并断言完成事件与 `runtime-canary-first-task.txt` 精确落地。模型夹具 `models.json` 不再写明文 key，避免触发 safeStorage 迁移；key 仅保留在本地测试专用 `auth.json`。
- 验证：provider 定向 Vitest 1/1；macOS arm64 packaged focused spec 3/3；完整 packaged E2E 3/3 specs、10/10 tests；`test:impact` desktop direct 1/1、related 9/9；完整 `bun run check` 通过。无真实/付费 Provider，临时会话 dispose+delete，runtime-canary 根目录在 `onComplete` 清理。`xquan` 并行合入记忆布局修复后占用 TASK-0586，本任务按下一四位编号顺延为 TASK-0588；分支名保留创建时的 TASK-0586 以维持 PR 引用。
- 发布：未授权。
