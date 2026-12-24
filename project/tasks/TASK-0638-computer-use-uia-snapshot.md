---
id: TASK-0638
type: task
status: verifying
priority: P1
owner: desktop
requirement: REQ-0033
plan: PLAN-0031
source: user-request-2026-12-15
related_requirement: [REQ-0033]
related_plan: [PLAN-0031]
related_tasks: [TASK-0637]
related_issues: []
related_bugs: []
execution: serial
branch:
worktree:
base_commit: 287d13a6b
read_paths: [apps/desktop, packages/coding-agent, project, docs/adr]
write_paths: [apps/desktop, packages/coding-agent, project, docs/adr, .github/release-notes]
exclusive_paths: [apps/desktop/src/main/computer-use, apps/desktop/native/computer-use, packages/coding-agent/src/features/computer-use]
depends_on: [TASK-0637]
conflicts_with: []
integration_status: pending
created: 2026-12-15
updated: 2026-12-15
---
<!-- Copyright The Open Forge contributors. -->

# Windows UIA 快照、元素动作与截图兜底

## 目标与范围

Open-Forge-only。阶段一验证完再开始，不并行改共享工具/宿主合同。UIA 默认文字快照，按明确窗口和最新快照引用操作；现有截图/坐标保留自绘界面的兜底。复用随包裁剪原语与现有私有协议，不改生成的 vendor 文件，不加剪贴板、区域截图、后台输入或新依赖。观察数据对模型是待处理内容，不是授权；不返回密码字段值，Vetta 自身从 UIA 路径排除。

采用逐节点有界读属性，复用随包 UIA 和纯格式化原语；不直接调用会预取整个子树和 Value 的 vendor `Desk`。元素路径只使用确定的 Pattern；不支持时由调用方另取截图，已尝试的动作返回不确定结果时不自动再点。Win32 激活不能确认时如实返回失败，不模拟激活绕过。保持阶段一使用的本地检出与写域串行，不创建 Worktree。

## Given / When / Then

1. 已授权 Code 回合观察普通窗口并点击/输入/滚动：可通过 UIA 节点完成且无须截图。引用含快照版本和节点，绑定当前调用所有者和窗口实例；失效、窗口变动或无法确认目标时拒绝。窗口列表和明确的聚焦动作不构成额外授权步骤。
2. 控件没有合适的 Pattern、自绘或采集受限：明确提示重新观察或截图兜底；只有确定没有产生副作用且能验证实时命中才可回退。已尝试的 Pattern 超时或结果未知不得自动再点。
3. 节点数、深度、值和采集成本受限；操作/焦点改变后旧观察不可复用。截图排除保留、坐标使用截图本地坐标，考虑显示原点、DPI 和过时引用。

## 验证

- Native 合同 `bun run --cwd apps/desktop test:computer-use-native`：假 UIA/Win32/Input 连续快照→元素操作→失效，密码/自绘/超时、未知结果不回退。定向 Vitest 和打包合同覆盖顶层 object schema、结果与错误、工具暴露和原有截图。
- 依赖脚本重新生成后端资源清单，不提交运行时资源；`bun run check`。真实桌面/模型和大范围测试需要另行授权。
- 验证证据：Desktop 定向 58/58，Coding Agent 与 Runtime 定向 19/19，原生 48/48，资源打包 6/6，完整 `bun run check` 通过。私有后端离线重建并通过依赖、握手、拒绝和停止烟测；没有操作真实桌面。
- 独立审查补齐：同线程创建、异常清理和释放 COM；用可用的 UIA2 配置查询超时；Pattern 查询后复查实时节点；将过期引用、未支持 Pattern 和结果未知区分；物理坐标事件在同一输入批次中定位并发送，部分发送保留按键释放记录。采集预算不能硬中断任意第三方 COM 调用，停止没有确认仍失败关闭。
- 实机验收：Windows x64 重启开发版，在单 Agent Code 会话开启「电脑操作」，请 AI 打开记事本并填写不保存；观察真实应用是否走 UIA，遇到自绘控件能否切换到截图；在回合中按聊天停止并确认后续使用。实际应用兼容性、首帧排除和耗时仍以实机结果为准；未运行影响测试、全量测试或发布。
