---
id: BUG-0205
type: bug
status: verifying
priority: P2
owner: root
requirement:
plan:
source: ci-failure
related_requirement: []
related_plan: []
related_tasks: [TASK-0553]
related_issues: []
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# McpAppSurface 沙盒 ready 测试存在 effect 挂载竞态

## 用户流程

- Given：开发者或 CI 运行桌面测试。
- When：`McpAppSurface.test.tsx` 的 opaque-origin proxy 用例执行。
- Then：测试结果应只取决于组件行为，不受 React effect 挂载时序影响。

## 实际行为

Ubuntu CI 偶发断言 `postMessage` 从未调用；同一代码本地可通过。

## 期望行为

测试先证明 message listener 已挂载，再验证非法 origin 拒绝与合法 ready 接受。

## 环境与失败证据

- PR #31 Ubuntu affected unit tests：`uses an opaque-origin outer proxy...` 断言 `expected "Mock" to be called at least once`。
- 组件在 `useEffect` 中注册 `window.message` listener；`findByTitle` 只证明 iframe 已渲染，不证明 effect 已完成。

## 最小复现

1. iframe 已渲染但 effect 尚未注册 listener。
2. 测试立即派发合法 ready message。
3. listener 错过唯一事件，`postMessage` 永不调用。

## 影响

桌面全量/影响面测试在 Linux 高并发下偶红，掩盖真实回归并阻塞无关 PR。

## 根因证据

测试只派发一次合法 ready；组件 listener 注册发生在 effect，jsdom 下该时序不受 `findByTitle` 保证。

## 回归测试

TASK-0553 调整同一用例：重复派发合法 ready 直到 listener 响应，再清空 mock 验证非法 origin 不响应。

## 修复与验证

- 修复：合法 ready 事件在断言窗口内重复派发，确保 effect 注册后可被接收；listener 就绪后清空 mock，再验证攻击 origin 不触发响应。
- 测试：`McpAppSurface.test.tsx` 1/1；`test:impact` desktop direct 1/1。
- 检查：`bun run check` 通过。
- 未运行及原因：真实 Desktop UI 未授权。
