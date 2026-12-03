## 修复

- 修复 Desktop 记忆控制面并发/重复打开 SQLite worker 导致首次访问 `/memory` 偶发 `database is locked` 的问题，记忆列表首屏直接进入空态。
