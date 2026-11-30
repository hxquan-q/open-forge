<!-- Copyright The Open Forge contributors. -->
## 修复

- 修复 Windows 自动化测试在完整桌面影响面下被统一 45 分钟时限误杀的问题，提升跨平台验证结果的完整性。
- 修复 Linux 远程命令取消时进程组终止失效的问题，避免 dev server 等子进程被遗留为孤儿。
