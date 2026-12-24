<!-- Copyright The Open Forge contributors. -->
## 其他

- 修复两处测试基础设施问题：plugin-vite 的 React 共享合同测试改为选取实际暴露的产物块，不再误选引导块；runtime-node 的远端 POSIX 路径测试改用系统临时目录夹具，Windows 上不再因缺少 `/tmp` 而提前失败。
