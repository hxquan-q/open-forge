---
id: TASK-0553
type: task
status: verifying
priority: P2
owner: root
requirement:
source: ci-failure
related_requirement: []
related_plan: []
related_tasks: []
related_issues: []
related_bugs: [BUG-0205]
execution: serial
branch: task/TASK-0553-mcp-app-ready-test-flake
worktree: 主工作区串行
base_commit: 839b5a6af
read_paths:
  - apps/desktop/src/renderer/domains/conversation/components/mcp-app/McpAppSurface.tsx
  - apps/desktop/src/renderer/domains/conversation/components/mcp-app/McpAppSurface.test.tsx
write_paths:
  - apps/desktop/src/renderer/domains/conversation/components/mcp-app/McpAppSurface.test.tsx
  - project/tasks/
  - project/bugs/
  - .github/release-notes/
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# McpAppSurface ready 测试竞态修复

## 合同

- 来源与目标：修复 BUG-0205；消除 CI 中 effect 注册时序导致的测试偶红。
- 输入 → 输出：同一组件行为 → 测试先同步 listener 就绪，再验证非法 origin 拒绝。
- 做 / 不做：只改测试等待方式与索引/发布说明；不改组件、协议、安全边界或 iframe 实现。
- Given / When / Then：effect 晚于 iframe 查询完成；合法 ready 重复派发；listener 一旦注册仍能响应，非法 origin 仍不响应。
- 保留：opaque-origin、exact window、origin 校验、CSP/sandbox 语义。
- 验证：定向组件测试、`test:impact`、`bun run check`。
- 人工验收：不适用（测试可靠性修复）。

## 交付

- 实际修改：调整 `McpAppSurface` ready 用例的事件同步顺序；新增 BUG-0205、发布说明 fragment 与索引。
- 验证：定向测试 1/1；`test:impact` desktop direct 1/1；`bun run check` 通过。
- 评审与集成：待 PR/CI。
- 未运行与风险：真实 Desktop UI 未授权；残余风险为 jsdom 与 Electron iframe 加载时序差异，测试只验证组件消息分发合同。
- 发布：未授权发布；仅更新当前版本 fragment。
