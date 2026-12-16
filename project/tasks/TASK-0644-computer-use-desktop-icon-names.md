---
id: TASK-0644
type: task
status: verifying
priority: P2
owner: desktop
requirement: REQ-0033
plan: PLAN-0031
source: user-request-2026-12-16
related_requirement: [REQ-0033]
related_plan: [PLAN-0031]
related_tasks: []
related_issues: []
related_bugs: [BUG-0230]
execution: serial
branch: main
worktree: unassigned（主工作区串行）
base_commit: 3adb8e3d41cf4d49cf10de8b7d7d9db4c77ab707
read_paths: [apps/desktop, project, .github/release-notes]
write_paths: [apps/desktop, project, .github/release-notes]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-16
updated: 2026-12-16
---
<!-- Copyright The Open Forge contributors. -->

# Windows 电脑操作桌面图标名称显示修复

## 合同

- 来源与目标：`BUG-0230`；修复已确认桌面图标视图下 `ListItemControl` 因 `IsPassword` 不可用而被显示为 `[unnamed]` 的问题，只恢复名称显示。
- 输入 → 输出：`UiSnapshots.observe()` 的观察目标/控件树 → 仅在确认的桌面图标视图中读取并显示桌面列表项名称；其余目标保持原保守规则。
- 做 / 不做：只改 `uia_snapshot.py` 和原生测试、同步生成的随包资源与发布碎片/管理记录；不改输入值读取、可操作元素编号分配、UIA 动作、快照引用失效、前台校验、30 秒输入许可、`input_yield_expired`、PowerShell 补全及其他逻辑，不手改生成目录。
- Given / When / Then：桌面目标经 `shell_handle("desktop")`、窗口身份/目标校验和目标 `className=SHELLDLL_DefView` 确认，节点为根下 `ListItemControl`；When `IsPassword` 不可用/未提供；Then 显示 `Name`；When `IsPassword=True`；Then 不读取/不显示名称并保持保护标记。
- 保留：其他窗口、任务栏、普通列表、输入框的 `IsPassword` 不明确不显示名称；可操作编号仍只在 `protected is False` 分配；密码值不读取。
- 验证：先写旧实现可失败的回归，再修复；运行随包 Python 定向测试、仓库 `test:computer-use-native` 入口、`prepare:computer-use` 资源重建同步与资源核验；静态检查按用户限制仅做必要定向项，不跑 impact/全量/完整 check。
- 人工验收：用户重启/重建开发客户端后加载新原生 worker，在无害桌面观察 `window="desktop"`，确认 `pwsl` 等图标显示名称；不要操作运行中的客户端或真实桌面由 AI 执行。

## 交付

- 实际修改与验证：修改 `apps/desktop/native/computer-use/uia_snapshot.py`（桌面图标视图确认、`ListItemControl` 名称读取、显示专用标记）、`test_uia_snapshot.py`（新增 3 个回归/边界用例并让旧 FakeUia 兼容三参 describe）、`test_server.py`（BlockingUia 签名兼容）；未手改生成资源，按仓库脚本 `prepare:computer-use` 从事实源重建并核验 335 个文件，worker 源/副本哈希一致；`verify:computer-use` 通过（不访问桌面）。
- 回归与基线：先写旧实现失败用例，随包 Python 定向 `test_uia_snapshot.py` 旧实现 2 个子场景失败（输出 `list item "" [unnamed]`），修复后 14 项通过；仓库入口 `bun run --cwd apps/desktop test:computer-use-native` 67 项全部通过。断言覆盖桌面 `pwsl` 显示且无数字编号、桌面 `IsPassword=True` 不读取/不泄漏名称并显示 `[protected]`、前台普通窗口/任务栏/桌面壳回退根类仍 `[unnamed]`，以及既有元素引用、密码控件、任务栏/桌面快照合同。
- 静态检查：`bun run check:quick -- <本次 10 个文件>` 执行，Biome 匹配 0 文件；本次相关的项目索引、发布碎片格式等守卫通过，exit 1 仅来自分支既有的 `TASK-0642` 分支元数据与其他 10 个文件缺少声明头守卫（非本次修改，原样保留；已发布 `v0.1.5` 说明只输出非阻断建议）。单独 `check-project-indexes` 与 `release-notes --check` 均 exit 0；`verify:computer-use` 通过。
- 评审与集成：串行主工作区，自审 diff；无独立审查。用户未授权 Git 写操作，未提交、未推送。分支既有的 `packages/ai`、`packages/coding-agent`、`packages/runtime-*`、`BUG-0229`、`TASK-0642` 等改动与本任务无关，本次未修改这些文件。
- 未运行与风险：未运行真实桌面/实机验收、impact、全量测试或完整 `bun run check`（用户明确限制）；真实桌面 `pwsl` 图标显示需用户重启开发客户端加载新 worker 后验收。
- 发布：已写入 `.github/release-notes/fragments/v0.1.6/bug-0230-computer-use-desktop-icon-names.md`（当前 manifest 0.1.5 已发布，v0.1.6 为开发中下一版）；未执行发布、tag 或推送。
