---
id: BUG-0227
type: bug
status: verifying
priority: P1
owner: packages/runtime-node
source: user-request
related_requirement: []
related_plan: []
related_tasks: []
related_issues: []
created: 2026-12-04
updated: 2026-12-04
---
<!-- Copyright The Open Forge contributors. -->

# `doc_to_pdf` 在 Windows 上报告转换成功但输出 PDF 从未落盘

## 用户流程

- Given：Windows + Microsoft Office（Word COM 可用）环境，agent 在会话中处理 .doc 附件。
- When：agent 调用 `doc_to_pdf` 转换文档为 PDF，随后按返回的输出路径读取文件。
- Then：工具应等待 Word 真正写出 PDF，文件存在且非空时才返回成功；失败时如实报错。

## 实际行为

工具返回 "Successfully converted to PDF using Microsoft Office (Windows)." 并给出输出路径，但该路径的 PDF 文件从未写盘。2026-12-04 两个独立项目（120402/120403）实测各连续复现 2 次：4 次调用全部返回成功文案，`extract_text_from_pdf` 按返回路径读取全部报 ENOENT，`Test-Path` 确认 False；同日另一模型对照轮同文件解析仅 2m14s，命中轮整轮膨胀至 28m31s。agent 被迫接管并尝试 Word COM 导出，在残留进程/锁状态中 `SaveAs2`/`ExportAsFixedFormat` 反复挂死（120–180s 看门狗、多次强制结束 WINWORD），形成级联。

## 期望行为

转换命令成功返回后校验输出文件真实存在且非空，不满足时返回失败并附诊断信息（后端、输出路径、目录状态），绝不返回与文件系统不一致的成功结果。

## 环境与失败证据

- Windows 10/11 + Microsoft Office（Word COM 手动 `Documents.Open` + 文本导出正常），Vetta 开发态客户端（`~/.openforge-dev`）。
- 会话轨迹：`~/.openforge-dev/agent/sessions/--D--Coding-WorkSpace-Practice-xiaoai-120403--`（14:36:57 调用与后续 ENOENT）与 `--D--Coding-WorkSpace-Practice-xiaoai-120402--`（对照轮）。
- 复现测试：`packages/runtime-node/test/coding-suite/doc-to-pdf-operations.test.ts` 中「输出 PDF 未真实落盘时必须失败」（见回归测试）。

## 最小复现

1. 用桩 `CommandProcessPort` 让 `powershell -Command <SaveAs2 脚本>` 返回 `{ code: 0 }`（模拟 Word 退出码 0 但实际未写出文件）。
2. 调用 `createNodeDocToPdfOperations(...).convert(input, output, { type: "msoffice", label: "Microsoft Office (Windows)" })`。
3. 旧实现 resolves 为输出路径且工具层返回成功文案；修复后必须 rejects 并在错误消息中包含输出路径。

## 影响

下游 agent 在"转换已完成"的错误前提下继续工作，引发连环排障与后续 COM 挂死级联，单轮任务耗时从基线约 13 分钟膨胀至 28.5 分钟，并污染交付统计。

## 根因证据

`packages/runtime-node/src/coding/host/doc-to-pdf-operations.ts`：Windows 分支 `SaveAs2` 经 `spawn powershell` 执行后，`runChecked` 仅校验退出码即 `return outputPath`（第 94–108 行）；工具层 `doc-to-pdf-tool.ts:108` 只拼成功文案。任何"退出码 0 但文件未写出"的 Word 端异常（如受保护视图拦截、首次运行对话框改写保存目标）都被静默吞掉。连带隐患：PowerShell 调用未带 `-NoProfile -NonInteractive`（用户 profile 会注入转换子进程）；60s 看门狗只杀 powershell 进程树，COM 拉起的 WINWORD 是独立进程、超时/失败后残留，正是同日下午后续 COM 调用反复挂死的级联源头。

## 回归测试

`doc-to-pdf-operations.test.ts`：stub 进程返回成功、文件未落盘 → 旧实现 resolves，修复后 rejects 且消息含输出路径；另覆盖零字节输出拒绝、macOS WPS/Linux WPS 产物校验、目录缺失诊断、`-NoProfile -NonInteractive` 参数、win32 失败后清理自拉起 WINWORD、用户 Word 在场时不清理。

## 修复与验证

- 修复：见 `doc-to-pdf-operations.ts`（产物校验 + `-NoProfile -NonInteractive` + 进程卫生）。
- 测试：见回归测试。
- 检查：定向 vitest + `bun run check:quick`（改动文件）。
- 未运行及原因：impact/全量测试与完整 `bun run check` 按仓库规则未主动执行，由用户决定；真实 Word COM 环境的行为验证未自动化（需实机 Office，缺陷报告验收标准由用户按报告执行）。
