---
id: BUG-0218
type: bug
status: verifying
severity: P0
owner: apps/desktop
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Desktop 启动时空配置也触发 safeStorage 钥匙串阻塞

## 实际

隔离 macOS dev-dist Desktop 启动后 renderer 进程存在，但没有 `did-finish-load`、startup phase 或 paint 日志；主进程采样显示事件循环停在 macOS `SecItemAdd` / Security authorization 同步等待中。即使 `models.json` 为空、没有任何待迁移明文 API Key，启动初始化也会调用 `safeStorage.isEncryptionAvailable()`，在隔离 HOME/钥匙串下触发钥匙串条目创建授权并卡死。

## 期望

空配置或无待迁移凭据时不触碰 safeStorage；只有确实存在需要迁入安全凭据库的明文 API Key 时才初始化加密后端。renderer preload 的同步 IPC 不被无关钥匙串授权卡死，Desktop 能完成 `did-finish-load` 与启动绘制信号。

## 复现

1. 用隔离 `HOME`、`VETTA_HOME` 与 `--user-data-dir` 启动 dev-dist Desktop。
2. 观察主进程日志停在窗口创建后，renderer 无加载完成日志。
3. 采样主进程可见 Security/`SecItemAdd` 授权等待；最小 Electron probe 中仅调用 `safeStorage.isEncryptionAvailable()` 也会在隔离 HOME 下挂起。

## 回归

- `apps/desktop/src/main/models/model-settings-service.test.ts`：空配置不初始化安全凭据后端。
- `apps/desktop/src/main/models/model-settings-service.test.ts`：env/cmd 外部密钥引用不初始化安全凭据后端，仍完成既有规范化。
