---
id: TASK-0639
type: task
status: verifying
priority: P1
owner: desktop
requirement: REQ-0033
plan: PLAN-0031
source: user-request-2026-12-15
related_requirement: [REQ-0033]
related_plan: [PLAN-0031]
related_tasks: [TASK-0638]
related_issues: []
related_bugs: []
execution: serial
branch:
worktree: unassigned
base_commit: 4ccf2d720
read_paths: [apps/desktop, packages, project, docs/adr]
write_paths: [apps/desktop, packages, project, docs/adr, .github/release-notes]
exclusive_paths: [apps/desktop/src/main/computer-use, apps/desktop/native/computer-use, packages/coding-agent/src/features/computer-use]
depends_on: [TASK-0638]
conflicts_with: []
integration_status: pending
created: 2026-12-15
updated: 2026-12-15
---
<!-- Copyright The Open Forge contributors. -->

# Windows 电脑操作：原生启动、任务栏与连续输入

## 合同

Open-Forge-only。以 TASK-0638 已提交实现为输入，复用现有 Desktop 主进程仲裁、私有 worker 与模型工具投影；沿共享写域在用户现有 `chenxvhua` 检出串行，不创建或切换 Worktree。每批先补红测，再实现并定向验证，前一批通过才推进。

1. Given Vetta 在前台且模型已观察到快捷方式，When 在一个调用内双击，Then 原生发送同一批鼠标事件，校验窗口出现才报告打开；不得使用 Shell 或修改阈值补做。宿主限制电脑操作路径的非 GUI 代跑，普通 Code 会话的 Shell 用途仍可用，不把提示词或行为约束当 OS 沙箱。
2. Given Vetta 在前台，When 明确观察桌面或任务栏搜索，Then UIA 优先、截图兜底；键盘仅发往已核验目标。连续输入同一窗口只最小化一次到任务栏；用户召回、失焦、失效、超时和停止时拒绝后续注入，仅恢复本次让位拥有的窗口。
3. Given 无副作用查询、无图像 Provider 或结果不确定，When 模型观察与执行，Then 保留仍有效引用，过期/无安全焦点/UIA 不支持/结果未知分别反馈。截图为工具图片而非文件；假 Provider 证明发图与省略反馈，输入回执不冒充目标核验。

保留默认关闭、单 Agent Code 授权、跨会话互斥和停止确认、旧隐藏记录兼容恢复。不做剪贴板、区域截图、后台输入或系统级 Shell 沙箱。优先在原协议和所有者内增量实现；不另建 Shell/脚本操作路径或平行后端，生命周期从逐动作显隐收归宿主限时管理。

## 验证与交付

- 定向原生 Win32/UIA/Input 和 Vitest 宿主/Provider 合同；先用现有实现验证缺口，不用 Shell 代跑桌面流程。资源通过仓库脚本重生成，最后执行 `bun run check`。
- 不执行真实桌面/真实模型、impact/changed、全量测试或发布。工程证据与 Windows 实机验收分开；实机复测步骤在用户文档与交付中给出。

## 工程证据

- 第一批：旧版拒绝 `count: 2`，假 Provider 在 GUI 失败后仍成功派发 Shell、写文件和 MCP；修复后一次原生双击、部分发送释放确认、非 GUI 工具不派发以及新一轮普通 Code Shell 恢复均通过。
- 第二批：旧版没有 `desktop`/`taskbar` 观察目标，且连续输入不能使用同一焦点；修复后通过从 Vetta 前台进入任务栏搜索、发键前核对焦点、30 秒超时、任务栏召回与聊天停止。自审追加同底层回合续接、任务栏 Vetta 控件和系统窗口管理组合键的负向回归。
- 第三批：旧版列窗使截图失效、失联只回报普通后端失败、无图模型被引导去用文件 OCR；修复后假 Responses 传输确认当前 PNG 原样进入支持图片的请求，文本模型、禁图和已省略场景收到 UIA 指引。原生、宿主与协议合同区分预检失败、输入已发出和动作结果未知。
- 最终定向：原生假 Win32/UIA 54/54（资源清单由仓库脚本生成）；资源打包 6/6；Desktop computer-use/IPC 36/36；Coding Agent 与图片策略 43/43；Runtime 引擎与 Responses 图片 21/21。
- 完整 `bun run check` 退出 0（lint、类型与守卫）；保留已发布 v0.1.5 说明的非阻断提示和本机 Claude 符号链接提示。未运行安装包/真实 Electron、独立私有后端烟测、真实模型、impact/changed 或全量测试。
- 发布说明暂存 v0.1.6（当前 Desktop manifest 仍为已发布 v0.1.5，不改旧正文）。未合并、不推远端或发版。自审以可见动作、工具派发和 Provider 请求体为证据，实际 Windows 外壳版本、焦点竞态、多屏与模型理解仍待 [实机复测](../../apps/desktop/docs/computer-use.md#windows-实机复测)。
