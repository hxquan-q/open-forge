---
id: TASK-0638
type: task
status: ready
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
base_commit:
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

## Given / When / Then

1. 已授权 Code 回合观察普通窗口并点击/输入/滚动：可通过 UIA 节点完成且无须截图。引用含快照版本和节点，绑定当前调用所有者和窗口实例；失效、窗口变动或无法确认目标时拒绝。窗口列表和明确的聚焦动作不构成额外授权步骤。
2. 控件没有合适的 Pattern、自绘或采集受限：明确提示重新观察或截图兜底；只有确定没有产生副作用且能验证实时命中才可回退。已尝试的 Pattern 超时或结果未知不得自动再点。
3. 节点数、深度、值和采集成本受限；操作/焦点改变后旧观察不可复用。截图排除保留、坐标使用截图本地坐标，考虑显示原点、DPI 和过时引用。

## 验证

- Native 合同 `bun run --cwd apps/desktop test:computer-use-native`：假 UIA/Win32/Input 连续快照→元素操作→失效，密码/自绘/超时、未知结果不回退。定向 Vitest 和打包合同覆盖顶层 object schema、结果与错误、工具暴露和原有截图。
- 依赖脚本重新生成后端资源清单，不提交运行时资源；`bun run check`。真实桌面/模型和大范围测试需要另行授权。
- 工程验证待执行；人工验收和发布未执行。
