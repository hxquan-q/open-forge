<!-- Copyright The Open Forge contributors. -->
## 修复

- 稳定会话历史回填自动化测试：等待 canonical 历史真实落入 store，避免高负载 CI 下依赖脆弱的微任务/计时器顺序。
