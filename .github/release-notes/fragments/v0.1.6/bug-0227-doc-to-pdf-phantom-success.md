<!-- Copyright The Open Forge contributors. -->
## 修复

- 修复 Windows 下 `doc_to_pdf` 使用 Microsoft Word 时，转换脚本可能没有执行就返回成功退出码的问题。工具仍检查 PDF 是否实际生成，失败时如实返回 Word 错误或产物缺失。
- Windows Word 转换现在统一处理输入和输出路径，`/` 和 `\` 都可用，不再需要手动改写路径后重试。

- 修复 `doc_to_pdf` 在 Windows 上把"转换命令退出码为 0"直接当成成功的假成功问题：现在转换完成后会校验输出 PDF 真实落盘且非空，文件缺失或 0 字节时如实返回失败并附输出路径与目录状态，不再让下游任务在"转换已完成"的错误前提下连环排障。同时 Windows 的 Office/WPS 转换改用 `-NoProfile -NonInteractive` 调用 PowerShell，避免用户 PowerShell 配置注入转换进程；转换失败且 Office 是本工具自行拉起（转换前检测无用户实例）时清理残留的 WINWORD/WPS 进程，用户自己打开的实例不受影响，避免残留进程导致后续转换挂死。macOS/Linux 各后端同样接受产物校验。
