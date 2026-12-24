<!-- Copyright The Open Forge contributors. -->
## 修复

- 修复 Windows 电脑操作观察桌面时图标名称被显示为 `[unnamed]` 的问题：已确认的桌面图标列表项在系统不提供 `IsPassword` 属性时也会读取并显示名称（如快捷方式名），密码保护的控件仍完全隐藏名称且不读取；其他窗口、任务栏、普通列表保持原规则，可操作元素与权限边界不变。
