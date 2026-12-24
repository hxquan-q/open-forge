---
id: TASK-0647
type: task
status: verifying
priority: P2
owner: Desktop
requirement: REQ-0033
source: user-request
related_requirement: [REQ-0033]
related_plan: [PLAN-0031]
related_tasks: [TASK-0641, TASK-0643, TASK-0645]
related_issues: []
related_bugs: []
execution: serial
branch: main
worktree: unassigned（主工作区串行）
base_commit: 2d94c8740949235f67f480f8569d248675f67570
read_paths: [apps/desktop]
write_paths: [apps/desktop, docs/adr, project/tasks, .github/release-notes]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-17
updated: 2026-12-17
---
<!-- Copyright The Open Forge contributors. -->

# Windows 电脑操作：悬浮状态栏拖动与切换停靠位置

## 合同

- 来源与目标：用户要求电脑操作浮条可拖动、可切换停靠位置，并在会话/进程重启后保持；这是新增功能，不是缺陷修复，浮条原先固定右上角是设计如此。
- 输入 → 输出：现有固定 `top-right` 的 `ComputerStatusWindow`（`apps/desktop/src/main/computer-use/status-window.ts`）→ 四角锚点（`top-left` / `top-right` / `bottom-right` / `bottom-left`，默认 `top-right`），浮条正文区域可拖动，松手按窗口中心吸附到当前显示器工作区最近角落并内缩 12px；新增「切换停靠位置」按钮在四角间顺时针循环；锚点落盘到独立偏好文件。
- 做：角落锚点几何（纯函数）、偏好存储（独立文件 + 版本化配置 + 原子写 + 坏数据回退）、HTML 拖动区域与 i18n 按钮、IPC 新增 `cycle-anchor` 通道与 View 字段、拖动结束 `moved` 吸附、host 装配、测试、文档与发布说明碎片。
- 不做：任意坐标自由定位、跨显示器绝对坐标持久化、浮条尺寸/布局重设计、遮挡判断逻辑修改（`point_blocked_by_vetta` 安全边界保持原样）、内核域改动。
- 并发结论：串行，共享 `apps/desktop/src/main/computer-use`、`shared/computer-use-status.ts` 与 `preload/computer-status.ts`，无拆分收益，不建独立 Worktree。

## Given / When / Then

- Given 浮条首次显示或重启后，When 主进程创建窗口，Then 按偏好锚点定位到当前显示器工作区对应角落、内缩 12px；无偏好或数据损坏时回退 `top-right`；窗口保持 `focusable: false`、`showInactive()`，不抢焦点。
- Given 浮条显示中，When 用户拖动到屏幕任意位置并松手，Then 主进程读取窗口当前 bounds，经 `getDisplayMatching` 取所在显示器工作区，按窗口中心吸附到最近角落并落盘新锚点，View 的当前位置标注同步刷新。
- Given 浮条显示中，When 用户点「切换停靠位置」，Then 依次按 `top-right → bottom-right → bottom-left → top-left → top-right` 循环移动并落盘；按钮 `aria-label` / `title` 经 i18n 标注当前位置；过期 `version` 或非本窗口 mainFrame 的切换消息被忽略。
- Given 拖动/切换改变位置后，When 用户点停止/返回聊天，Then 既有停止确认与返回聊天语义不变；被浮条遮挡的落点仍返回 `point_blocked_by_vetta`。

## 实现要点

- `shared/computer-use-status.ts` 成为锚点枚举唯一事实源（`COMPUTER_STATUS_ANCHORS`、`ComputerStatusAnchor`、`DEFAULT_COMPUTER_STATUS_ANCHOR`）；`ComputerStatusView` 增加 `anchor`、`dockLabel`、`cycleAnchorLabel`、`dragLabel`，通道增加 `cycleAnchor`。
- `main/computer-use/status-window-anchor.ts`：纯几何函数（四角内缩 12px 定位、按窗口中心最近角吸附、顺时针下一锚点、i18n key 映射），无 Electron 运行时依赖。
- `main/computer-use/status-window-preferences.ts`：独立文件 `<vetta-home>/computer-use/status-window-preferences.json`，typebox schema `{ schemaVersion: 1, anchor }`（`additionalProperties: false`），`createVersionedJsonConfigStore` + `atomicWriteJSONAsync`，串行写链、`load()` 同步读取确保首个窗口定位即用已存锚点，坏数据/未知版本/未知锚点或绝对坐标字段一律回退 `top-right`。
- `main/computer-use/computer-status-document.ts`：浮条 HTML 独立为 `computerStatusDocumentHtml`；`body` 设 `-webkit-app-region: drag; cursor: move`，`.actions` 与 `button` 显式 `no-drag`；状态 `<p role="status">` 保留，按钮拆为 `data-action="dock"` 与 `data-action="primary"`。
- `main/computer-use/status-window.ts`：`create()` 从偏好读取锚点并按工作区定位；`win.on("moved")` 触发 `settleAfterDrag`（`getDisplayMatching(getBounds())` + 中心最近角吸附，已在该角则不重复写盘）；`applyAnchor` 负责 `setBounds` + 推送状态 + 异步落盘；`cycleAnchor` IPC 与 `stop`/`returnToChat` 同口径校验窗口实例、mainFrame 与 `version`；`view()` 用 `mainT` 生成按钮与当前位置文案。
- `main/computer-use/host.ts`：浮条实例改为惰性获取并注入 `createStatusWindowPreferences(computerUseStatePath("status-window-preferences.json"))`；原 `computerUseStatePath` 定义提前共享。
- `preload/computer-status-controller.ts` + `preload/computer-status.ts`：把 DOM 渲染/按钮接线抽成可注入 `Document` 与 ipc 的 `bindComputerStatus`，入口 preload 仅挂 `DOMContentLoaded`；状态文本同时 `title` 拖动提示，停靠按钮设置文本、`title` 与 `aria-label` 为带当前位置的文案；主按钮语义不变。
- i18n：`zh/en main.json` 的 `computerStatus` 新增 `dock`、`cycleAnchor`（含 `{{position}}`）、`drag`、`topLeft`、`topRight`、`bottomRight`、`bottomLeft`。

## 验证记录

- 定向测试（`cd apps/desktop && bun ../../scripts/quality/run-vitest.mjs --run src/main/computer-use src/preload/computer-status.test.ts`）：13 文件 72 项全部通过。覆盖：四角定位（含负原点/多显示器）、顺时针循环、按中心最近角吸附、偏好默认值与重启保持、并发写串行、坏数据/未知版本/含绝对坐标字段回退与非法锚点拒绝、`focusable:false` 与不抢焦点、拖动松手吸附（含第二显示器负原点与原地松手不重写）、按钮循环与陈旧 `version`/foreign frame 忽略、重启后回到上次角落、停止/返回语义不变、真实浮条 HTML + preload 控制器接线、zh/en `computerStatus` 键齐全且 `cycleAnchor` 含 `{{position}}` 占位。
- 中间 `bun run check:quick -- <改动文件>`：本次改动文件 Biome 检查通过（`bun x @biomejs/biome check --error-on-warnings` 12 文件 0 error）；`check:guards` 仅有既有无关失败（TASK-0642 分支元数据、10 个未修改文件的声明头）。
- 收尾 `bun run check`：`check:lint`（5376 文件）、desktop 类型检查、docs/cli/mobile 类型、mobile-lint 通过；根 `tsgo --noEmit` 仍报既有 `packages/coding-agent/test/compaction.test.ts(193,40)` TS4104；`check:guards` 仍被既有 TASK-0642 分支元数据与 10 个未修改文件的声明头阻塞（均非本次改动）。
- 未运行及原因：按用户要求未运行 `test:impact` / 全量测试 / `verify:ui:*` / 真实桌面；真实拖拽手感、多显示器跨屏拖动与 DPI 缩放需用户实机验收。

## 交付与风险

- 发布说明碎片：`.github/release-notes/fragments/v0.1.6/computer-use-status-window-anchor.md`（当前 manifest `0.1.5` 已发布，`v0.1.6` 为下一开发版本，不汇编正文）。
- 已知边界：拖动中若横跨到另一显示器松手，以松手时 `getDisplayMatching(bounds)` 所在工作区为准吸附到该显示器角落，但持久化只记角落名，下次显示时按光标所在显示器工作区重新计算，不保留具体是哪一个显示器；极小工作区（宽高小于浮条加内缩）可能与对侧角重叠，未做特殊处理；浮条保持原尺寸，仍可能遮挡目标，遮挡拒绝逻辑未改。
- 未触碰内核域 `apps/desktop/src/renderer/domains/conversation/`；本次为新增功能，非 bug 修复。
