<!-- Copyright The Open Forge contributors. -->
# 电脑操作（Windows x64）

## 使用

Windows x64 完整安装包自带运行后端，不需要安装或配置 Python、winhands 或 MCP。新会话默认关闭，重新打开已有会话时会保留上次选择。

1. 打开单智能体 Code 会话，在输入框右下角开启「电脑操作」。Work、团队会话和后端不可用的环境不显示开关。
2. 在输入框直接发送任务，例如「打开记事本，输入 `Hello`，先不要保存」。如果没有打开目标应用，可以让 AI 先观察桌面再打开它。
3. 界面变化后，AI 应重新观察，而不是沿用旧位置。关闭开关影响尚未开始的消息；要中止正在执行的任务，请点聊天的「停止」。

## 桌面控制

- 操作针对整个 Windows 虚拟桌面，不绑定单一窗口，也不区分前台/后台权限档；可以操作已打开的任意应用，或先通过桌面输入打开应用。
- 开启后屏幕内容可能随任务发送给模型。只在确定桌面没有不希望模型看到的内容时使用；本功能不逐动作弹窗。
- 物理输入期间 Vetta 会临时让位；需要时可从普通托盘或任务栏找回，使用聊天停止。上一次停止未确认时，不让另一轮接手。
- 应用启动时会尝试找回旧版本留下的匹配窗口，失败不丢弃记录。新功能不会隐藏目标应用。
- 工具操作本机真实桌面，不是操作系统沙箱或独立虚拟桌面。

## 开发与验证

在主仓中：

```bash
bun run --cwd apps/desktop prepare:computer-use
bun run --cwd apps/desktop test:computer-use-native
bun run --cwd apps/desktop verify:computer-use
```

资源写入 `apps/desktop/resources/computer-use/`，依赖下载缓存位于同级 `computer-use-downloads/`，均不提交。开发启动和 Windows 打包会自动准备资源；Windows 打包必须通过哈希与完整性验证，不能静默产出缺少后端的安装包。运行时完全不联网安装依赖。

`verify:computer-use` 只验证随包解释器、依赖导入、私有 MCP 握手、非法输入拒绝和停止回执，不观察真实桌面或注入输入。真实桌面兼容性、DPI/多显示器、具体软件和完整安装体验需由用户另行验收。

依赖锁与原始来源哈希在 `native/computer-use/dependencies.json`；许可随 `Resources/computer-use/licenses/` 及原样 wheel 的 dist-info 文件分发。架构见 [ADR-0154](../../../docs/adr/0154-windows-computer-use-bundled-backend.md)。
