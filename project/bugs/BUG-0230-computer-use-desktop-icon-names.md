---
id: BUG-0230
type: bug
status: verifying
priority: P2
owner: apps/desktop
requirement: REQ-0033
plan: PLAN-0031
source: user-request-2026-12-16
related_requirement: [REQ-0033]
related_plan: [PLAN-0031]
related_tasks: [TASK-0644]
related_issues: []
created: 2026-12-16
updated: 2026-12-16
---
<!-- Copyright The Open Forge contributors. -->

# Windows 电脑操作桌面图标名称被误过滤为 `[unnamed]`

## 用户流程

- Given：Windows 11 x64，Explorer 桌面图标视图，Vetta 已授权当前会话的「电脑操作」。
- When：AI 调用 `computer_snapshot window="desktop"`，桌面 `SHELLDLL_DefView` 下的 `ListItemControl` 具有 `Name`，但 `IsPassword` 属性不可用。
- Then：快照显示图标名称（如 `pwsl`）用于定位；密码控件仍隐藏名称；可操作元素编号与 UIA 动作权限不因显示名称而放宽。

## 实际行为

同一台 Windows 实测：使用仓库 `apps/desktop/resources/computer-use/runtime/python.exe` 与随包 UIA 后端，根窗口类为 `SHELLDLL_DefView`，枚举到 47 个 `ListItemControl`，47 个图标的 `Name` 都有值（快捷方式为 `pwsl`），`GetPropertyValueEx(IsPassword=30019, True)` 全部为不可用/NotSupported。原测试会话的 `computer_snapshot window="desktop"` 却把 47 个图标全部输出为 `list item "" [unnamed]`。

## 期望行为

仅当本次观察目标经 `shell_handle("desktop")`、窗口实例/目标校验和目标字段确认根为 `SHELLDLL_DefView`，且节点是 `ListItemControl` 时，`IsPassword` 不可用或未提供仍读取并显示 `Name`。明确返回 `True` 时继续不读取、不显示名称；其他窗口、任务栏、普通列表、输入框仍保持 `IsPassword` 不明确就不显示名称的保守规则。只修显示，不改变读取输入值、分配可操作元素编号、UIA 动作、快照引用失效和前台校验。

## 环境与失败证据

- 应用版本、提交、操作系统与相关工具版本：Windows x64；主仓 `3adb8e3d41cf4d49cf10de8b7d7d9db4c77ab707`（分支 `chenxvhua`）；随包 Python/UIA 后端为仓库 `apps/desktop/resources/computer-use/` 生成产物。
- 失败测试/CI 用例与命令（若适用）：新增回归用例 `test_confirmed_desktop_list_item_shows_its_name_when_is_password_is_unavailable`，在旧实现上 `pwsl` 与不可用哨兵两个子场景均失败，实际输出 `list item "" [unnamed]`。
- CI run URL 与脱敏后的关键输出（若适用）：不适用，本次为本地可控 OS/UIA 边界测试，未操作真实桌面。
- 基线对照或重跑结果：旧实现目标用例 2 个子场景失败；修复后同一命令 14 项通过（详见 TASK-0644）。

## 最小复现

1. 在已确认的桌面目标下，`SHELLDLL_DefView` 下存在一个 `Name="pwsl"` 的 `ListItemControl`，其 `IsPassword` 属性不可用（非布尔值）。
2. 调用 `computer_snapshot window="desktop"`。
3. 观察返回的 UIA 列表文本。

## 影响

AI 无法从桌面 UIA 控件列表按名称定位快捷方式，只能依赖截图坐标，降低无图/纯文本模型的可操作性与定位稳定性。该修复不扩大权限。

## 根因证据

- `apps/desktop/native/computer-use/uia_snapshot.py`：`WindowsUia.describe()` 仅在 `IsPassword is False` 时读取 `control.Name`；属性不可用归一为 `None`，名称被置空。
- `UiSnapshots.observe()` 以 `data.protected is False` 同时决定名称显示与可操作元素编号，导致 `protected=None` 的桌面列表项只能显示 `[unnamed]`。
- 已确认的桌面图标视图结构：`shell_handle("desktop")` 返回 `SHELLDLL_DefView` 窗口，其下列表项控件类型为 `ListItemControl`；未增加未经验证的进程或容器类条件。

## 回归测试

- `test_uia_snapshot.py`：已确认桌面目标下 `ListItemControl` 名称为 `pwsl`、`IsPassword` 未提供/不可用时显示名称且不分配数字编号；同一桌面场景 `IsPassword=True` 不读取 `Name`、不泄漏名称并显示 `[protected]`；前台普通窗口、任务栏、桌面壳回退根类（非 `SHELLDLL_DefView`）的 `ListItemControl` 在 `IsPassword` 未提供时仍显示 `[unnamed]`。
- 既有 `test_uia_snapshot.py` 元素引用失效、密码控件不访问名称/值、代际预算与 `test_server.py` 任务栏/桌面快照合同继续运行并通过。

## 修复与验证

- 修复：`uia_snapshot.py` 的 `UiSnapshots` 在每次观察前以 `shell_handle("desktop")`、窗口身份/目标校验和目标 `className=SHELLDLL_DefView` 确认桌面图标视图，且仅对根下 `ListItemControl` 在 `describe()` 中读取 `Name`；`Element.name_display_only` 只用于名称显示，不参与可操作编号与动作；`IsPassword=True` 仍在读取 `Name` 前返回保护状态。目标类为其他窗口/任务栏/壳回退时继续保守隐藏。
- 测试：旧实现定向 `test_uia_snapshot.py` 红（`pwsl` 与不可用哨兵两个子场景输出 `list item "" [unnamed]`）；修复后同一文件 14 项通过；仓库入口 `bun run --cwd apps/desktop test:computer-use-native` 67 项全部通过（覆盖现有引用失效、密码控件、任务栏/桌面快照合同）。
- 检查：`bun run --cwd apps/desktop prepare:computer-use` 重建并校验 335 个资源文件，worker 源/生成副本/manifest 的 `uia_snapshot.py` SHA-256 一致；`bun run --cwd apps/desktop verify:computer-use` 通过（仅运行时导入、私有 MCP 握手、非法输入拒绝和停止，不访问桌面）。`check:quick` 的 Python/Markdown 不在 Biome 范围（匹配 0 文件）；本次相关守卫（项目索引、发布碎片格式等）通过，`check:quick` exit 1 仅由分支既有、非本次改动的 `TASK-0642` 分支元数据和 10 个文件缺少声明头守卫导致，未修改这些文件。单独 `check-project-indexes` 与 `release-notes --check` 均 exit 0（后者对已发布 `v0.1.5` 输出的既有建议不阻断）。
- 未运行及原因：未运行真实桌面实机、impact/全量测试和完整 `bun run check`；用户本次明确限定只做定向测试和必要静态检查，且未授权操作运行中的客户端或真实桌面。
