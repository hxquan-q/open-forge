<!-- Copyright The Open Forge contributors. -->
## 修复

- 修复自定义模型仅有 Desktop 凭据引用但未注入凭据时被误判为本地免密 provider 的问题，避免 CLI 直接发出必然 401 的占位凭据；同时让 `--api-key` 在模型可用性判断前生效。
