---
id: TASK-0569
type: task
status: verifying
priority: P0
owner: apps/desktop
source: macos-packaged-desktop-manual-probe
execution: parallel
branch: task/TASK-0569-desktop-host-port
worktree: ../open-forge-wt/task-0569-desktop-host-port
base_commit: 587000995
read_paths:
  - apps/desktop/src/preload/host-transport.ts
  - apps/desktop/src/preload/host-transport.test.ts
  - packages/runtime-node/src/conversation/file-conversation-session-services.ts
  - packages/runtime-node/test/conversation/file-conversation-session-services.test.ts
write_paths:
  - apps/desktop/src/preload/host-transport.ts
  - apps/desktop/src/preload/host-transport.test.ts
  - packages/runtime-node/src/conversation/file-conversation-session-services.ts
  - packages/runtime-node/test/conversation/file-conversation-session-services.test.ts
  - project/bugs/BUG-0217-desktop-packaged-host-port-and-empty-session-list.md
  - project/tasks/TASK-0569-desktop-host-port-dom-adapter.md
  - project/tasks/README.md
  - project/bugs/README.md
  - .github/release-notes/fragments/v0.1.6/task-0569-desktop-host-port-dom-adapter.md
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391, TASK-0548, TASK-0556, TASK-0557, TASK-0558, TASK-0559, TASK-0560, TASK-0561, TASK-0563, TASK-0564, TASK-0565, TASK-0566, TASK-0567]
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# 修复打包 Desktop Host 端口与空会话目录

## 合同

- 目标：修复 macOS 实机打包应用中 Host MessagePort 握手失败、会话 hydration 卡住，以及空会话列表 modifiedAt 非整数导致 IPC 校验失败的问题。
- 做/不做：适配 Electron 打包 preload 中 DOM 风格 MessagePort；规整空会话 fallback mtime；不重构 Host 协议。
- Given 打包 preload 收到无 `.on` 的 DOM MessagePort；When 握手并调用 Host；Then 可建立 port transport/event channel。
- Given 空 native conversation 文件 mtimeMs 含小数；When 列出会话；Then modifiedAt 满足整数合同。
- 验证：先写回归测试，再运行定向、impact、完整 check。

## 验证记录

- 定向：preload host transport + runtime session services 19/19 通过。
- 影响面：desktop/runtime-node 相关测试通过，其中 runtime-node 20 个文件 104/104。
- 完整：`bun run check` 通过。
