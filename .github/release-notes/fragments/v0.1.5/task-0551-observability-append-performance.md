<!-- Copyright The Open Forge contributors. -->
## 改进

- 优化长时间会话本地诊断追踪的写入性能，容量满载后的持续追加不再反复全量扫描和排序，降低后台 CPU 开销。
