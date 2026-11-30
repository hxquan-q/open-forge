<!-- Copyright The Open Forge contributors. -->
## 修复

- Windows 安装包恢复内置受控沙盒组件：打包时使用固定来源、固定哈希并经过能力探测的三个沙盒可执行文件，为 Windows 上的「沙盒受限」执行模式补齐缺失组件；制品被替换或缺失时构建仍会阻断，不会静默发布无沙盒版本。
