---
id: TASK-0584
type: task
status: in_progress
priority: P0
owner: apps/desktop
requirement: []
source: desktop-baseline-e2e
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0583]
related_issues: []
related_bugs: [BUG-0218]
execution: serial
branch: task/TASK-0584-startup-safe-storage-block
worktree: 主工作区串行
base_commit: 74f587b42
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/src/main/models/model-settings-service.ts
  - apps/desktop/src/main/models/model-settings-service.test.ts
  - apps/desktop/src/main/credentials/electron-safe-storage-cryptography.ts
write_paths:
  - apps/desktop/src/main/models/model-settings-service.ts
  - apps/desktop/src/main/models/model-settings-service.test.ts
  - project/bugs/BUG-0218-desktop-startup-safe-storage-keychain-block.md
  - project/bugs/README.md
  - project/tasks/TASK-0584-startup-safe-storage-block.md
  - project/tasks/TASK-0583-desktop-baseline-hidden-paint.md
  - project/tasks/README.md
  - .github/release-notes/fragments/v0.1.6/task-0584-startup-safe-storage-block.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Desktop 启动 safeStorage 阻塞修复

## 合同

- 来源与目标：TASK-0583 的真实 baseline 暴露 dev-dist renderer 不加载；最小 probe 证明隔离 HOME 下仅 `safeStorage.isEncryptionAvailable()` 即可阻塞主进程。修复空模型配置启动时无谓触碰 safeStorage 的问题。
- 输入 → 输出：空 `models.json` 或只有 env/cmd 外部密钥引用的配置 → legacy 迁移探测不调用凭据后端 `isAvailable()`；已有 `credentialRef` 的真实读取仍可因解密需要初始化后端。存在明文 legacy API Key → 仍按原逻辑迁移进安全凭据库。
- 做 / 不做：只修模型设置启动迁移的 lazy 初始化与回归测试；不改 safeStorage 加密格式、不绕过真实凭据读取、不改变 isolated baseline 的 HOME 隔离策略。
- Given / When / Then：配置无待迁移明文 key 且无 credentialRef 解密需求 → 读取模型配置时 `isAvailable` 调用次数为 0；配置有明文 key → 调用迁移并写入 credentialRef；后端暂不可用时不缓存跳过结果，恢复后会重试迁移。
- 验证：先补失败单测，再实现；运行 Desktop 定向、影响面、完整 `bun run check`，并用真实 macOS dev-dist baseline 验证 `did-finish-load`/renderer paint 日志恢复。

## 交付

- 实际修改与验证：legacy 明文 API Key 迁移改为先扫描配置，只有确实存在待加密明文时才调用 `isAvailable()`；env/cmd 外部密钥引用无需初始化安全凭据库即可完成规范化。定向 `model-settings-service` 14/14 通过；影响面 461/461 通过；完整 `bun run check` 通过。真实 macOS dev-dist baseline（3 runs、sessions=0、startup timeout 20s、idle 1s）26 秒完成，3/3 使用 `log-marker:content-frame-visible`，contentPaint 全为 painted，startup p50/p95 1087/1251ms，leftoverProcessCount 全 0；手工隔离启动同时确认 `did-finish-load`、boot/content paint 与 renderer startup phase 日志恢复。
- 发布：未授权。
