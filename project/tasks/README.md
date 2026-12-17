<!-- Copyright The Open Forge contributors. -->
# Tasks

Task 是可独立验证和回滚的工作项；状态、范围与交付证据以原 Task 文件为准。先按下面的命令定位，协调多个任务时才读焦点表。

## 按需读取

在仓库根执行，替换示例 ID 或主题：

```powershell
rg --files project/tasks -g 'TASK-0421-*.md'
rg -l -i '主题关键词' project/tasks -g 'TASK-*.md'
rg -n '^status: (draft|ready|in_progress|blocked|verifying)$' project/tasks -g 'TASK-*.md'
```

只打开命中的 Task 及本次相关来源；续接时核对 diff 与已有验证。需要历史时查询原文件，路径和 ID 不变；旧协调摘要可查 `git log -p -- project/tasks/README.md`，不复制历史状态到新台账。

## 建立与维护 Task

- 关联已有 REQ、BUG 或 ISSUE；没有来源时按 [记录路由](../CONVENTIONS.md#记录路由选择哪种文档)建立最小组合。
- 局部串行维护用 [轻量范本](templates/task-light.md)；并行、迁移或复杂行为用 [完整模板](templates/task.md)。元数据照旧，正文只写实际相关合同。
- 新编号扫描本目录全部 `TASK-*.md`，包括未提交文件；焦点表不是编号全集。
- 实施前将合同、`in_progress` 与焦点行落盘；具体准入见 [管理规范](../CONVENTIONS.md#实施前记录)。范围或验证变化回写原 Task。
- 焦点表保留未关闭任务的 ID、状态、Plan 与短链接；完成/归档时移出，重新开启时补回。结果和日志留原 Task。此表与 frontmatter 同步，由 `check-project-indexes.mjs` 校验；控制器仍使用本文件更新状态。
- 需要并行/集成时读 [协作流程](../collaboration/development-workflow.md)；串行任务无需展开 Worktree 操作。完成状态按 [交付合同](../../.agents/skills/open-forge-task-intake/references/delivery.md)判断。

## 当前执行焦点

仅用于跨任务协调；单任务用上面的查询定位。选入条目不代表获得实施或发布授权。

| Task ID | 状态 | Plan | 任务（详情见原记录） |
|---|---|---|---|
| `TASK-0647` | `verifying` | PLAN-0031 | [Windows 电脑操作：悬浮状态栏拖动与切换停靠位置](TASK-0647-computer-use-status-window-anchor.md)：角落锚点、拖动吸附、按钮切换与偏好持久化；定向 13 文件 72 项通过，待审查与实机验收。 |
| `TASK-0646` | `verifying` | — | [Provider 失败、持久化及观测合同](TASK-0646-provider-failure-diagnostics.md)：共享诊断合同、失败落盘与版本化附件；定向测试通过，完整检查仅剩既有项，待用户验收。 |
| `TASK-0645` | `verifying` | PLAN-0031 | [Windows 电脑操作：去掉固定节奏限制与只读查询不让位](TASK-0645-computer-use-pacing-intervention.md)：移除 30 秒/90 秒过期与预算、失败计数自动停止，纯 UIA 查询不触发让位；定向测试通过，根门禁仅被既有项阻断，待实机验收。 |
| `TASK-0644` | `verifying` | PLAN-0031 | [Windows 电脑操作桌面图标名称显示修复](TASK-0644-computer-use-desktop-icon-names.md)：桌面 `ListItemControl` 在 `IsPassword` 不可用时显示名称，其余目标保持保守规则；定向测试通过，待用户验收。 |
| `TASK-0643` | `verifying` | PLAN-0031 | [Windows 电脑操作：按回合让位与返回聊天](TASK-0643-computer-use-turn-yield.md)：所见即所得续接定向 130 项通过，根门禁有存量阻塞，待 Windows 实机验收。 |
| `TASK-0642` | `verifying` | — | [缺失 usage 的上下文估算](TASK-0642-missing-usage-context.md)：旧红新绿，77 项定向测试通过；未跑完整门禁或实机。 |
| `TASK-0641` | `verifying` | PLAN-0031 | [Windows 电脑操作：悬浮状态与停止接管](TASK-0641-computer-use-takeover.md)：定向 91 项及静态检查通过，待 Windows 实机验收。 |
| `TASK-0640` | `verifying` | PLAN-0034 | [Code 项目可视化配置与 JSON 导入导出](TASK-0640-code-project-visual-config.md) |
| `TASK-0639` | `verifying` | PLAN-0031 | [Windows 电脑操作：原生启动、任务栏与连续输入](TASK-0639-computer-use-native-flows.md)：三批定向通过，实机验收待用户。 |
| `TASK-0638` | `verifying` | PLAN-0031 | [Windows UIA 快照、元素动作与截图兜底](TASK-0638-computer-use-uia-snapshot.md)：原生 48/48、打包 6/6、Desktop 58/58、Coding Agent 与 Runtime 19/19、完整 check 通过；实机验收待用户。 |
| `TASK-0637` | `verifying` | PLAN-0031 | [单 Agent Code 会话电脑操作的可信开关与停止](TASK-0637-computer-use-session-authority.md)：Desktop 86/86、Coding Agent 与 Runtime 19/19、原生 32/32、完整 check 通过；实机验收待用户。 |
| `TASK-0636` | `done` | — | [eform 正式团队 v2：原型门禁前移与硬化改造](TASK-0636-eform-craft-v2-prototype-gate.md)：需求交可部署原型 → 部署自动部署 → 用户验收硬门禁（退回循环）→ 硬化前置澄清 → 在原型上换数据层 → 完整测试 → 极简执行单；Git 写操作归部署、菜单只注册一次；preset 0.3.0，合同 40/40、类型/构建/制品/根 check 通过；用户 2026-12-14 实跑验收通过。 |
| `TASK-0634` | `done` | — | [插件正文相对链接落地为绝对路径](TASK-0634-plugin-prompt-resource-links.md)：BUG-0228；先红后绿 28/28、类型与 quick 通过；121003 实跑中两段团队主控用绝对路径直接 Read 到 `operating-contract.md`，18 段会话无全盘搜索，验收通过。 |
| `TASK-0633` | `done` | — | [eform 主控环境勘察与源码准备边界](TASK-0633-eform-main-agent-source-prep-boundary.md)：空目录克隆/拉取改由主控在获准后亲自执行、只到源码就绪，需求/开发/测试/部署仍归成员（除成员明确请求）；合同 27/27、类型与 quick 通过；用户 2026-12-14 实跑验收通过 |
| `TASK-0632` | `done` | — | [eform 空目录项目根冷启动询问](TASK-0632-eform-empty-project-root-cold-start.md)：项目根为空目录/未初始化 Git 时主控先询问（优先按配置克隆到项目根），不自行改用其他路径既有检出顶替；合同 27/27、类型/构建/制品及 quick 通过，demo 不动；用户 2026-12-14 实跑验收通过。执行主体已由 TASK-0633 修正为主控。 |
| `TASK-0631` | `done` | — | [eform 电子签 Skill 固化统一样板](TASK-0631-eform-signature-template-contract.md)：手写签名板 + 配对用户账号密码服务端核验 + 值变清空重签；合同 26/26、类型/构建/制品及 quick 通过，demo 不动；用户 2026-12-14 实跑验收通过 |
| `TASK-0630` | `done` | — | [eform 操作审计 Skill 整编审计平台合同](TASK-0630-eform-audit-platform-contract-skill.md)：正式 eform 按 CustomDev 既有审计平台接入合同更新（注册/开关/成败留痕/独立事务/枚举/批量明细）；合同 26/26、类型/构建/制品及 quick 通过，demo 不动；用户 2026-12-14 实跑验收通过 |
| `TASK-0629` | `done` | — | [AP 手册默认触发与团队按需参考](TASK-0629-ap-skill-team-scope.md)：三份手册与中英文技能说明已同步，合同 9/9；2026-12-14 存量门禁解除后 quick 复验 exit 0，碎片归 v0.1.6，收尾 done；真实模型行为验收另定。 |
| `TASK-0628` | `blocked` | — | [Team 完成通知回声修复](TASK-0628-team-notification-echo-fix.md)：BUG-0225；旧红新绿，Desktop 147/147 + domain 96/96，完整 check 仅被用户选择保留的豁免/发布记录阻断，本地候选待验收。 |
| `TASK-0627` | `done` | — | [eform 二开表列前缀规范](TASK-0627-eform-custom-table-column-prefix.md)：新表/新增列含公共列统一 t_custom_、存量保留；26/26、类型/构建/制品通过；2026-12-14 存量门禁解除后 quick 复验 exit 0，碎片在 v0.1.6，收尾 done。 |
| `TASK-0626` | `done` | — | [eform 正反向 SQL 强制配套](TASK-0626-eform-paired-rollback-sql.md)：规范/配套角色与卡已改，24/24、类型/构建/制品通过；2026-12-14 存量门禁解除后 quick 复验 exit 0，碎片在 v0.1.6，收尾 done，业务项目/demo 不动。 |
| `TASK-0625` | `done` | — | [eform 正式全栈部署信息卡](TASK-0625-eform-fullstack-deployment-card.md)：数据库/前后端替换/重启/菜单按钮权限完整卡；22/22、类型/构建/制品及 quick 通过，demo 不动；用户 2026-12-14 实跑验收通过 |
| `TASK-0624` | `done` | — | [eform 字段类型两步判定](TASK-0624-eform-field-type-two-step-classification.md)：正式需求/原型已采用实体优先两步法；19/19、类型/构建/制品及 quick 通过，demo 无改动；用户 2026-12-14 实跑验收通过 |
| `TASK-0623` | `done` | — | [eform 主控职责与三种接手条件](TASK-0623-eform-coordinator-takeover-boundaries.md)：默认不代做，三种条件下接手；合同 17/17、类型/构建/制品及 quick 通过；用户 2026-12-14 实跑验收通过 |
| `TASK-0622` | `done` | PLAN-0033 | [AIMES 表单演示 Code Team](TASK-0622-aimes-form-demo-team.md)：120207 复盘收紧职责——开发只静态自审（DB 只读允许）、Git 写操作归部署、部署免制品复验并采信配置值；121003 的 CT 检验记录由 demo 团队跑通（提交 c6cee23 → 合入 dev 445f7f1 → 构建覆盖共享目录 → 菜单 id=553），用户确认运行效果符合预期。 |
| `TASK-0621` | `verifying` | — | [仓库个人路径引用盘点与可移植性修复](TASK-0621-portable-repository-references.md)：Code 审计完整报告、历史探针和脱敏输出已入仓并定向复核；用户自行以 xquan 为基线运行 impact；控制器配置按 BUG-0224 暂缓。 |
| `TASK-0620` | `done` | — | [历史任务台账收口](TASK-0620-task-ledger-closure.md)：同步 TASK-0600 至 TASK-0610 已合并状态。 |
| `TASK-0619` | `done` | — | [Cloud 边界扫描测试降噪](TASK-0619-cloud-boundary-scan.md)：异步调度全量源码扫描，消除并发超时噪声。 |
| `TASK-0618` | `done` | — | [流式输出滑动跟随底部](TASK-0618-streaming-scroll-glide.md)：回复增长时平滑滑到底，不再一行一跳。 |
| `TASK-0617` | `done` | — | [启动器入口进行中会话数角标](TASK-0617-command-menu-trigger-count.md)：侧栏启动器按路径去重显示进行中和刚完成会话数。 |
| `TASK-0616` | `done` | — | [启动器全部已读](TASK-0616-command-menu-mark-all-read.md)：一次清理跑完未看的会话，运行或等待处理的会话不受影响。 |
| `TASK-0615` | `done` | — | [内置浏览器闲置视图自动休眠](TASK-0615-browser-view-idle-eviction.md)：不可见闲置后释放 WebContentsView，重开按地址懒恢复。 |
| `TASK-0614` | `done` | — | [回复操作行时间位置修正](TASK-0614-assistant-action-time-order.md)：时间排在复制和 Token 用量之后。 |
| `TASK-0613` | `done` | — | [按钮组悬停分隔线与玻璃高光反馈](TASK-0613-button-group-visual-feedback.md)：深色玻璃高光减淡，悬停隐藏两侧分隔线。 |
| `TASK-0612` | `done` | — | [启动器选中底色即时切换](TASK-0612-command-menu-selection-feedback.md)：方向键或鼠标切换时直接绘制当前行选中底。 |
| `TASK-0611` | `done` | — | [后台进程收编为后台任务](TASK-0611-background-process-adoption.md)：命令退出后遗留进程可观察、恢复并终止。 |
| `TASK-0610` | `done` | — | [Ctrl+Tab 返回上一会话](TASK-0610-previous-session-shortcut.md)：复用启动器落点，在最近会话间快速往返。 |
| `TASK-0609` | `done` | — | [新会话首发切走恢复](TASK-0609-new-session-send-recovery.md)：首发途中切走释放全局忙碌态并恢复原草稿。 |
| `TASK-0608` | `done` | — | [Bun CI 依赖缓存损坏恢复](TASK-0608-bun-cache-recovery.md)：失败后清理缓存并强制完整重装。 |
| `TASK-0607` | `done` | — | [启动器方向键边界 UX 修正](TASK-0607-command-menu-arrow-boundary.md)：到顶到底停住而不是回绕。 |
| `TASK-0606` | `done` | — | [plugin-cli 市场最低版本示例修正](TASK-0606-plugin-cli-min-version.md)：停止使用上游 `0.55.0` 作为 Open Forge 示例版本。 |
| `TASK-0605` | `done` | — | [UI 设计插件 Node 缺失提示路径](TASK-0605-ui-design-node-hint.md)：修正为当前「应用环境」设置入口。 |
| `TASK-0604` | `done` | — | [conversation-file-lock 心跳测试加固](TASK-0604-lock-heartbeat-harness.md)：拆掉压缩毫秒时序竞争，独立验证心跳刷新与 stale 回收。 |
| `TASK-0603` | `done` | — | [发布说明暂存碎片校验](TASK-0603-release-fragment-check.md)：让未来版本碎片格式错误进入当前质量门禁。 |
| `TASK-0602` | `done` | — | [edit 保留混合换行原文](TASK-0602-edit-mixed-line-endings.md)：修复混合 LF/CRLF 文件未命中行被统一改写。 |
| `TASK-0601` | `done` | — | [edit 模糊替换保留原文](TASK-0601-fuzzy-replace-origin.md)：修正模糊匹配替换改写无关内容及混合计数不一致。 |
| `TASK-0600` | `done` | — | [edit 精确文本 replaceAll](TASK-0600-edit-replace-all.md)：跟进上游实现单文件全部出现处一次替换。 |
| `TASK-0599` | `done` | — | [自定义 Provider 凭据引用缺失判定](TASK-0599-custom-provider-credential-ref.md)：避免 CLI 对未注入 credentialRef 的 provider 使用免密占位串。 |
| `TASK-0598` | `done` | — | [Terminal 交互 PTY 基准趋势比较](TASK-0598-terminal-interactive-trend.md)：同机同夹具比较交互 shell 报告并产出 verdict。 |
| `TASK-0597` | `verifying` | — | [Terminal 交互 shell PTY 基准](TASK-0597-terminal-interactive-pty-bench.md)：覆盖真实 shell 命令写入、token 输出与退出边界。 |
| `TASK-0596` | `done` | — | [Terminal fanout/真实 PTY 基准趋势比较](TASK-0596-terminal-session-trend.md)：同机同夹具比较输出合批与真实 PTY 洪水报告并产出 verdict。 |
| `TASK-0595` | `done` | — | [Terminal 真实 PTY 输出洪水基准](TASK-0595-terminal-pty-flood-bench.md)：覆盖真实终端分块到主进程合批的字节完整性与事件循环延迟。 |
| `TASK-0594` | `done` | — | [Terminal 输出事件合批 fanout 基准](TASK-0594-terminal-fanout-bench.md)：量化输出洪水下 data 事件压缩、字节完整性与退出 flush。 |
| `TASK-0593` | `done` | — | [Terminal 输出事件合批性能优化](TASK-0593-terminal-output-batching.md)：合并高频小块输出，降低 renderer IPC 事件风暴。 |
| `TASK-0592` | `done` | — | [Desktop 记忆模式保存失败反馈修复](TASK-0592-desktop-memory-mode-save-feedback.md)：模式切换保留已配置预算，保存失败/自动缺模型显示可见错误。 |
| `TASK-0591` | `verifying` | — | [Terminal 输出洪水基准趋势比较](TASK-0591-terminal-output-trend.md)：校验同机同夹具并输出 flood/replay 性能 verdict。 |
| `TASK-0590` | `verifying` | — | [Terminal 输出洪水尾部缓冲性能优化](TASK-0590-terminal-output-ring-buffer.md)：建立输出 flood 基准并把尾部缓冲溢出改成摊销常量时间。 |
| `TASK-0589` | `done` | — | [Desktop 记忆控制面并发打开数据库锁修复](TASK-0589-desktop-memory-control-concurrent-open.md)：记忆控制面复用进程内 store lease，避免首次/并发列表触发 database is locked。 |
| `TASK-0588` | `verifying` | — | [Packaged Desktop 首条开发任务落地 E2E 覆盖](TASK-0588-packaged-first-task-e2e.md)：本地确定性模型下验证首条 prompt 到响应/文件落地。 |
| `TASK-0587` | `done` | — | [Desktop 创建智能体空简介回归修复](TASK-0587-desktop-agent-create-empty-description.md)：修复空白创建覆盖默认简介并让卡片不再误报配置缺失。 |
| `TASK-0586` | `done` | — | [Desktop 记忆模式控件不可点击布局修复](TASK-0586-desktop-memory-mode-layout.md)：让记忆页根节点占满内容区，恢复模式切换点击。 |
| `TASK-0585` | `done` | — | [Packaged Desktop Host MessagePort E2E 覆盖](TASK-0585-packaged-host-port-e2e.md)：真实 packaged renderer 验证 Host 端口握手到达协议层。 |
| `TASK-0584` | `in_progress` | — | [Desktop 启动 safeStorage 阻塞修复](TASK-0584-startup-safe-storage-block.md)：空模型配置不再无谓触发 macOS 钥匙串授权。 |
| `TASK-0583` | `verifying` | — | [Desktop baseline 隐藏窗口绘制信号识别](TASK-0583-desktop-baseline-hidden-paint.md)：识别 hidden-skipped renderer 日志，恢复准确启动测量。 |
| `TASK-0582` | `verifying` | — | [Desktop 启动与内存趋势比较](TASK-0582-desktop-resource-trend.md)：比较同机同负载启动耗时与内存 p50 并输出机器可读 verdict。 |
| `TASK-0581` | `verifying` | — | [Desktop 扫描冷热趋势比较](TASK-0581-desktop-scan-trend.md)：比较同负载 warm 扫描样本并输出机器可读 verdict。 |
| `TASK-0580` | `verifying` | — | [Desktop 记忆/打包评审修补](TASK-0580-desktop-memory-packaging-review-followups.md)：修复记忆注册表启动阻断、SQLite prebuild 异平台裁剪与 packaged 记忆库运行验证。 |
| `TASK-0575` | `verifying` | — | [Desktop 日常使用 QA 修复切片](TASK-0575-desktop-daily-use-qa-fixes.md)：修复 Fresh 走查发现的记忆 SQLite 驱动解析/目录自愈、dev 版本号回退、模型设置保存失败反馈与评审修补问题。 |
| `TASK-0564` | `done` | — | [vetta-ui-design macOS 临时目录 realpath 修复](TASK-0564-vetta-design-macos-temp-realpath.md)：统一 Vite 测试 fixture 路径表示，解除 macOS CI 误红。 |
| `TASK-0566` | `done` | — | [SSH deadline 测试确定性修复](TASK-0566-ssh-deadline-test-deterministic.md)：固定同步 deadline 计算窗口时钟，消除 macOS CI 1ms 误红。 |
| `TASK-0567` | `done` | — | [自主发布 harness Git 配置隔离](TASK-0567-agent-release-test-gitconfig-isolation.md)：消除宿主机 URL rewrite 对发布器测试的污染。 |
| `TASK-0568` | `verifying` | — | [会话历史增量读取性能基准](TASK-0568-session-history-benchmark.md)：量化长会话列表、整读、缓存与追加读取。 |
| `TASK-0569` | `verifying` | — | [打包 Desktop Host 端口修复](TASK-0569-desktop-host-port-dom-adapter.md)：修复实机新会话 Host 端口与空会话目录失败。 |
| `TASK-0570` | `verifying` | — | [添加项目菜单项文案回归覆盖](TASK-0570-add-project-menu-regression.md)：防止菜单内“新建项目”入口丢失。 |
| `TASK-0571` | `verifying` | — | [Markdown 渲染基准浏览器回退](TASK-0571-markdown-bench-browser-fallback.md)：缺少捆绑 Chromium 时自动使用系统 Chrome。 |
| `TASK-0572` | `done` | — | [Markdown 基准浏览器回退评审修补](TASK-0572-markdown-bench-browser-review.md)：聚合缺失诊断并保持显式通道语义。 |
| `TASK-0573` | `verifying` | — | [Markdown 基准正确性 Oracle](TASK-0573-markdown-bench-oracle.md)：性能结果必须与一次性渲染 oracle 同报。 |
| `TASK-0574` | `done` | — | [扫描基线冷热拆分](TASK-0574-scan-cold-hot-baseline.md)：区分首轮冷缓存与后续热缓存性能样本。 |
| `TASK-0577` | `done` | — | [侧栏拖拽手柄双击恢复默认宽度](TASK-0577-resize-handle-reset.md)：提供低学习成本的面板宽度恢复路径。 |
| `TASK-0578` | `verifying` | — | [会话历史基准趋势比较](TASK-0578-session-history-trend.md)：用基线对比输出机器可读改进/回归 verdict。 |
| `TASK-0579` | `verifying` | — | [Markdown 渲染基准趋势比较](TASK-0579-markdown-render-trend.md)：用同场景基线对比输出机器可读改进/回归 verdict。 |
| `TASK-0565` | `done` | — | [项目侧栏添加入口文案修正](TASK-0565-add-project-entry-copy.md)：入口按钮改为“添加项目”，菜单内“新建项目”保持不动。 |
| `TASK-0563` | `verifying` | — | [Release 沙盒豁免变量收口](TASK-0563-release-sandbox-warning.md)：移除过期一次性豁免对正式发布的降级和误导文案。 |
| `TASK-0562` | `verifying` | — | [Release 文档硬化](TASK-0562-release-doc-hardening.md)：修正发布凭据边界、动态平台数量与任务登记。 |
| `TASK-0561` | `verifying` | — | [Release 评审合同修补](TASK-0561-release-review-contract-repair.md)：修正任务登记、runbook 与部分凭据缺失覆盖。 |
| `TASK-0560` | `verifying` | — | [Release 平台范围文档与测试补强](TASK-0560-release-docs-test-followup.md)：修正三平台文档承诺并覆盖无 macOS 凭据矩阵。 |
| `TASK-0548` | `verifying` | — | [批量队列状态面板本地化、单遍统计与视觉 token 收口](TASK-0548-batch-queue-status-polish.md)：英文界面去硬编码中文，计数单遍聚合，失败/等待状态改语义 token。 |
| `TASK-0556` | `done` | — | [命令退出 flush 事件循环让渡修复](TASK-0556-exit-flush-eventloop-yield.md)：保留退出边界输出，并在后台任务完成前等待输出文件 flush 闭合。 |
| `TASK-0559` | `verifying` | — | [Desktop release 平台范围收口](TASK-0559-release-platform-scope.md)：默认只发布 Windows/macOS，Linux 改为手动显式 opt-in。 |
| `TASK-0558` | `done` | — | [Windows affected tests 超时预算修复](TASK-0558-windows-affected-test-timeout.md)：Windows matrix job 使用独立 90 分钟预算，避免完整桌面影响面被 45 分钟误杀。 |
| `TASK-0557` | `done` | — | [会话历史回填测试同步修复](TASK-0557-session-history-backfill-test-sync.md)：用显式轮询等待 canonical 历史落 store，消除微任务/计时器顺序偶红。 |
| `TASK-0553` | `verifying` | — | [McpAppSurface ready 测试竞态修复](TASK-0553-mcp-app-ready-test-flake.md)：先同步 listener 就绪再验证 origin 拒绝，消除 effect 挂载偶红。 |
| `TASK-0551` | `verifying` | — | [本地观测 append 热路径优化](TASK-0551-observability-append-performance.md)：移除稳态全量扫描/排序，保留精确容量淘汰语义。 |
| `TASK-0549` | `verifying` | — | [Bash 终端卡片后台任务状态本地化收口](TASK-0549-bash-terminal-i18n-polish.md)：英文界面去硬编码中文，保留现有终端卡片语义。 |
| `TASK-0555` | `done` | — | [命令退出 flush 宽限期修正](TASK-0555-command-exit-flush-grace.md)：扩大 close 宽限预算，兼顾高负载 CI 输出保留与 daemon 有界返回。 |
| `TASK-0554` | `done` | — | [远程命令测试超时预算修复](TASK-0554-remote-command-test-timeout.md)：测试超时与 20 秒命令预算对齐，消除 macOS CI 高负载误红。 |
| `TASK-0552` | `verifying` | — | [命令工具退出边界输出保留修复](TASK-0552-command-output-flush.md)：修复 exit/close 竞态导致短输出丢失，保持 daemon 管道有界返回。 |
| `TASK-0550` | `verifying` | — | [macOS installed-package-root 路径比较](TASK-0550-macos-installed-package-root-test.md)：测试按 realpath 比较同一路径，消除 macOS `/var` 符号链接误红。 |
| `TASK-0547` | `verifying` | PLAN-0032 | [预设认领缺口收口](TASK-0547-preset-claim-gaps.md)：改写移植上游 69edb1958 余量——成员解析排除自建、认领可信度分级与去重。 |
| `TASK-0546` | `verifying` | PLAN-0032 | [Kimi 预设分国际站与国内站](TASK-0546-kimi-preset-global-cn-split.md)：改写移植上游 5fd12b81f——拆 Kimi (Global)/(China) 两预设共享目录。 |
| `TASK-0545` | `verifying` | PLAN-0032 | [输入预测两件套](TASK-0545-inline-prompt-suggestion.md)：手工合并上游 ec42f4d02+e1d4baa74——第一条预测内联进输入框（Tab 填入/Esc 放弃）、开关移入个性化。 |
| `TASK-0544` | `verifying` | PLAN-0032 | [Windows 窗口 chrome 按钮组](TASK-0544-windows-chrome-button-group.md)：手工合并上游 069cad7fa+4b7cb3a17+4e0914d70——Windows 上玻璃按钮组按扁平画、常驻按钮组改幽灵外观。 |
| `TASK-0543` | `verifying` | PLAN-0032 | [性能三件套改写移植](TASK-0543-upstream-perf-trio-adaptation.md)：手工合并上游 502fe4dc5+770602579+ac62b5c2d——团队时间线对象复用、会话文件增量解析、大文件虚拟化预览。 |
| `TASK-0542` | `verifying` | PLAN-0032 | [体验类移植批：Mermaid 图表操作与输入栏细节打磨](TASK-0542-mermaid-toolbar-input-polish.md)：手工合并上游 d2d267722+3686687a6+a73f1524d+b8bd42467+da7a476a5+e9b6945f8+fef618780+808d86ecd+807d43b81——Mermaid 操作收进顶栏、深色灰画布、导出白底、输入框不跳高、用量环 tooltip portal、输入栏描边压淡。 |
| `TASK-0539` | `verifying` | PLAN-0032 | [设计画廊 iframe 性能移植](TASK-0539-design-gallery-iframe-budget.md)：手工合并上游 d99e32377+57e3136a1+867179b27——风格墙与设计资源 Dialog 悬停停留 160ms 才挂 demo iframe。 |
| `TASK-0541` | `verifying` | PLAN-0032 | [Windows 两项修复：设计引擎跨盘画布空白 + 界面字体显式指定](TASK-0541-windows-crossdrive-and-font-fixes.md)：0.6.32 增量；手工合并上游 59f124232+168a38bb2。 |
| `TASK-0538` | `verifying` | PLAN-0032 | [计算/渲染性能移植批](TASK-0538-compute-render-performance.md)：手工合并上游 01ceb15c1+566455dae+15b901f49+82f7ab230——编辑订阅收窄、导航索引缓存、大 Markdown 渐进渲染、设置空闲预取。 |
| `TASK-0536` | `verifying` | PLAN-0032 | [上游功能错误四项修复](TASK-0536-upstream-functional-bug-fixes.md)：基线外增量；手工合并上游 245f0dc4f+057b22c1d+50d6f5f86+29e678a97——预设对齐失败回退、团队换模型快照只进不退、预设请求头保留、csh/tcsh 登录 shell。 |
| `TASK-0535` | `verifying` | PLAN-0032 | [发布说明进入更新 feed，更新弹窗渲染 Markdown](TASK-0535-release-notes-into-update-feed.md)：基线外增量；上游 e4af417d9 批次按 fork 实际适配——修复打包从未携带发布说明的断链，弹窗纯文本改 Markdown 渲染。 |
| `TASK-0532` | `verifying` | PLAN-0032 | [导出诊断包改为引导弹窗并让用户选择保存位置](TASK-0532-diagnostics-export-dialog.md)：基线外增量；手工合并上游 2c376e998+925ce0cdc，main 编排按本地 IPC 薄层边界拆 diagnostics-export.ts。 |
| `TASK-0533` | `verifying` | PLAN-0032 | [主窗口导航拦截精细化：自身导航放行、外部链接转系统浏览器](TASK-0533-main-window-navigation-refine.md)：基线外增量；手工合并上游 9741f73ae，TASK-0309 全量拦截细化为白名单语义。 |
| `TASK-0534` | `verifying` | PLAN-0032 | [右下角提示不再被打开的弹窗遮住](TASK-0534-toaster-portal-above-dialogs.md)：基线外增量；手工合并上游 39f3bdc88，Toaster 改 portal 到 body。 |
| `TASK-0531` | `verifying` | PLAN-0032 | [删除遗留且从未开启过的 PostHog 与 Sentry 接入](TASK-0531-telemetry-dead-code-removal.md)：基线外增量；手工合并上游 4a3dc19e0+21f04ae88，搬迁 text-redaction/diagnostics 后整体移除遥测死代码。 |
| `TASK-0530` | `verifying` | PLAN-0032 | [cli-host 恢复会话时显式 --model 优先](TASK-0530-cli-model-resume-precedence.md)：基线外增量；手工合并上游 8e6d9dfe2，IM 改模型重启后旧对话立即改用新模型。 |
| `TASK-0529` | `verifying` | PLAN-0032 | [会话打开失败反馈闭环（上游 issue #91）](TASK-0529-session-open-failure-feedback-loop.md)：基线外增量；手工合并上游 223a8c6a3+972c6cdcb+a1cb2d2fb，无模型时旧会话可看历史、失败跨页 toast。 |
| `TASK-0528` | `verifying` | PLAN-0032 | [Git 面板改用 useMeta 固定上栏](TASK-0528-git-tab-usemeta-consumer.md)：PLAN-0032 P9 闭环；手工合并上游 d753d869f，useMeta 首个真实消费者，依赖 TASK-0527。 |
| `TASK-0527` | `verifying` | PLAN-0032 | [活动面板插件 useMeta 按工作空间声明可用性与固定上栏](TASK-0527-activity-tab-usemeta-by-workspace.md)：PLAN-0032 P9 收尾；上游 62b2749f8 与本地 6c9e717ea 合并设计，Plugin API 升 2.15.0。 |
| `TASK-0526` | `verifying` | PLAN-0032 | [工作空间分组切片③：破坏性移除档+全局搜索空间标注](TASK-0526-space-destructive-removal-search-annotation.md)：ADR-0156 决策 3/4；上游 RemoveSpaceDialog/space-removal/commandSpaceItem 参照适配，删除编排走 BUG-0191 收口。 |
| `TASK-0525` | `verifying` | PLAN-0032 | [工作空间分组切片②b：侧栏过滤+右键移动菜单+归属写入](TASK-0525-spaces-sidebar-filter-move-menu.md)：ADR-0156 决策 1/2；上游 useProjectsPanelModel/useMoveSpaceMenu 参照适配，删 team 归属键分支。 |
| `TASK-0524` | `verifying` | PLAN-0032 | [工作空间分组切片②a：设置页工作空间标签页+非破坏移除+弹层设置入口](TASK-0524-spaces-settings-tab.md)：TASK-0523 后续；上游 SpacesSettings/SpacesSettingsView 参照适配，移除只做非破坏档。 |
| `TASK-0523` | `verifying` | PLAN-0032 | [工作空间分组切片①：空间状态核心+归因+底栏切换器+快捷键](TASK-0523-spaces-core-and-switcher.md)：PLAN-0032 P9；ADR-0156 落地；上游 d6f9906c4 参照适配，删 team 归属。 |
| `TASK-0520` | `verifying` | PLAN-0032 | [自动化详情面板 UI 对齐上游](TASK-0520-automation-detail-ui-alignment.md)：TASK-0519 渲染层遗留——调度七档编辑、skipped/missed 原因、打开聊天。 |
| `TASK-0522` | `verifying` | PLAN-0032 | [设置页快捷键录入器改用键帽展示](TASK-0522-shortcut-recorder-keycaps.md)：PLAN-0032 P2 收尾；上游 11a71308b 移植遗漏补齐。 |
| `TASK-0521` | `verifying` | PLAN-0032 | [自动化侧栏会话组 + 右键创建入口 + 绑定会话删除提示](TASK-0521-automation-sidebar-groups.md)：PLAN-0032 P9a 后续；上游 865d97823/f940900be/b67141f40 参照适配。 |
| `TASK-0519` | `verifying` | PLAN-0032 | [自动化数据模型 v2 后端](TASK-0519-automation-model-v2-backend.md)：PLAN-0032 P9a；ADR-0155 落地——判别联合调度、runTarget、迁移、执行器重写，保留权限分层。 |
| `TASK-0517` | `verifying` | PLAN-0032 | [定时任务失败轮次不再记成成功](TASK-0517-scheduled-task-failure-status.md)：BUG-0198；上游 c83d5c220 等价行为合入（D4 核对结论）。 |
| `TASK-0518` | `verifying` | PLAN-0032 | [Git 插件补登宿主 theme-ui 共享声明](TASK-0518-git-plugin-host-theme-ui-shared.md)：TASK-0516 终审遗漏修正；vite.config.ts 补 `hostThemeUi: true`，mf-manifest 已登记 singleton 共享。 |
| `TASK-0516` | `verifying` | PLAN-0032 | [Git 变更面板平铺与宿主控件打磨](TASK-0516-git-panel-flat-polish.md)：PLAN-0032 P8 基线外增量；手工合并上游 73305d477+994d3d88d+3239d8e23+060b589a1+4b169ab54+055c3a5fa 终端状态，保留本地分叉。 |
| `TASK-0515` | `verifying` | PLAN-0032 | [顶栏分支状态与提交气泡](TASK-0515-header-status-action.md)：PLAN-0032 P8④；手工合并上游 fb5539dcf+f04c041c4+66ca7d7d8；87/87 + check 全绿，verifier_0515 pass，待用户实机目视。 |
| `TASK-0514` | `verifying` | PLAN-0032 | [提交图操作](TASK-0514-commit-graph-actions.md)：PLAN-0032 P8②；手工合并上游 2dd10fc5b，保留本地 fork 详情面板与 div 行形态；74/74 + check 全绿，verifier_0514 pass，待用户实机目视。 |
| `TASK-0513` | `verifying` | — | [团队会话删除改完成时判定](TASK-0513-team-delete-completion-time.md)：BUG-0191 收口修正；ref 镜像完成时判定 + 编排测试三用例；30/30 + 88/88 + check 全绿，verifier_0513 pass，待实机验收。 |
| `TASK-0512` | `verifying` | PLAN-0032 | [Git 活动面板按钮组](TASK-0512-git-panel-button-group.md)：PLAN-0032 P8③；手工合并上游 54fb4d5a9+d25fa3cc8+aeae24785，保留本地 diffStat 与内联 preflight；verifier 复查 pass、check 全绿，待用户实机目视。 |
| `TASK-0511` | `verifying` | PLAN-0032 | [代码块与表格统一外框](TASK-0511-markdown-unified-frame.md)：PLAN-0032 P8①；手工合并上游 29ba5969b+4866771a5，保留本地流式渲染预算与隔离合同；verifier 复查 pass、check 全绿，待用户实机目视。 |
| `TASK-0510` | `verifying` | PLAN-0032 | [顶栏按钮组（registerHeaderAction + 拖动排序 + 更多菜单）](TASK-0510-header-actions-plugin.md)：PLAN-0032 P7；升 Plugin API 2.14.0；conflicts_with TASK-0509，需协调集成顺序。 |
| `TASK-0509` | `verifying` | PLAN-0032 | [本机用量页（app-monitor + chart.js）](TASK-0509-usage-page-app-monitor.md)：PLAN-0032 P6；聚合落位 `app-monitor/`（非 `main/usage/`）+ `settings/components/usage/` 独占；已集成 main，待人工验收。 |
| `TASK-0508` | `verifying` | PLAN-0032 | [Work 右栏按容器宽度切换布局 + 窄屏抽屉入口 + CollapsePanel 分节](TASK-0508-work-right-panel-layout.md)：PLAN-0032 P5b；并行 worktree，仅 `WorkWorkspacePanel.tsx` 独占，待派工。 |
| `TASK-0505` | `verifying` | PLAN-0032 | [通用「列表 + 详情」分屏布局与本地面板第一批](TASK-0505-list-detail-layout-and-first-panels.md)：PLAN-0032 P4；P4a~P4c 已集成 main，P4d WeKnora 由 TASK-0506 承接收口；待用户实机走查。 |
| `TASK-0507` | `verifying` | PLAN-0032 | [Allstar 页头「打开项目/新建会话」迁入 ButtonGroup](TASK-0507-allstar-header-button-group.md)：PLAN-0032 P5a；并行 worktree，仅 `AllstarDevHomePageView.tsx` 独占，待派工。 |
| `TASK-0506` | `verifying` | PLAN-0032 | [WeKnora 接入 SplitDetailLayout，平铺 props 收 view model](TASK-0506-weknora-split-detail-and-view-model.md)：PLAN-0032 P4d；最大回归面（68 个测试文件），并行 worktree，`weknora/` 整目录独占，待派工。 |
| `TASK-0492` | `done` | — | [版块会话行接入三项操作菜单](TASK-0492-allstar-session-row-menu.md)：BUG-0194，抽 `AllstarSessionRow`（标题按钮 + `···` 菜单：重命名/在文件夹打开/删除），20/20 + 4/4 + `check:quick` 全绿；用户 2026-12-14 真机走查菜单展开且不导航、「打开会话数据目录」落到会话 JSONL，验收通过。 |
| `TASK-0491` | `done` | — | [版块首页卡片放大 125% 并拉开左右间距](TASK-0491-allstar-home-card-density.md)：REQ-0030，列宽 13rem→16.25rem、`gap-x` 12→32px，契约测试 18/18 + `check:quick` 全绿；用户 2026-12-14 截图实测卡宽 271 逻辑px、间距 32 逻辑px、4 列吻合 `auto-fill` 公式，验收通过。 |
| `TASK-0490` | `done` | — | [Allstar 版块首页未撑满内容区宽度](TASK-0490-allstar-home-width-fill.md)：BUG-0193，页面根补 `w-full`（与 `min-w-0` 并存），定向测试 22/22 + `check:quick` 全绿；用户 2026-12-14 截图实测网格右缘贴内容区、页头右簇对齐，验收通过。 |
| `TASK-0489` | `verifying` | — | [普通会话删除失败反馈与副作用顺序](TASK-0489-session-delete-failure-feedback.md)：BUG-0191 已修复——删除编排收口 panel model，失败 Toast+保留标记/路由，清理移后，完成时判定活动会话；红 12→绿 27/27 + 邻近回归 30/30 + `bun run check` 全绿；待独立复查与实机验收。 |
| `TASK-0488` | `done` | — | [文件路径策略拒绝结构化错误](TASK-0488-file-policy-error-result.md)：BUG-0190，红4→绿4文件75/75，独立审查无阻断；用户 2026-11-18 实机验收通过；候选仍 integration pending（未合 dev）。 |
| `TASK-0487` | `done` | — | [Provider逐事件取消监听配对释放](TASK-0487-provider-abort-listener-cleanup.md)：BUG-0189，红监听35≠1→绿5文件83/83，独立审查无阻断；2026-11-18 工程核对 `nextAttemptStep` 具名回调+finally 配对释放且定向 36/36，经用户同意按工程合同验收；候选仍 integration pending。 |
| `TASK-0486` | `verifying` | — | [自适应流水线 P2 委任机制](TASK-0486-delegation-mechanism.md)：REQ-0034；两提交 30a3dadb0+b0b04534a 定向全绿；件4降级（LLM 读域描述）；待实机验收+用户自跑 impact/完整 check；serial。 |
| `TASK-0483` | `verifying` | — | [Code 会话热追踪开关](TASK-0483-session-hot-tracking-toggle.md)：默认开、runtimeId 内存态、生产消费同源；定向 52/52、impact 1328/1329（1 例 session-switch 存疑待分诊）；完整 check 按用户指示跳过；serial，本地 Task 分支，不动团队域与远程 Git。 |
| `TASK-0482` | `done` | PLAN-0031 | [Windows 电脑操作](TASK-0482-windows-computer-use.md)：BUG-0186 已补回执/观察的前台窗口与 IME 只读反馈；先红后绿、原生 31/31、资源同步核验通过；用户 2026-11-18 实机验收通过（含全桌面操作与停止/找回）；候选仍 integration pending，未发布安装包。 |
| `TASK-0481` | `done` | PLAN-0027 | [已有会话增量模式更新](TASK-0481-session-event-mode.md)：11-17续修F09测试合同，红5→绿4文件22/22，独立审查无本项阻断；完整check受既有类型/声明头/过期waiver阻断，本地Task候选；用户 2026-12-14 实机验收通过。 |
| `TASK-0480` | `done` | — | [eform-craft AIMES CustomDev 五角色团队改造](TASK-0480-eform-craft-customdev-team.md)：REQ-0032；五角色/19 Skills 完成，合同 14/14、包内 tsc、定向 Biome/守卫通过；构建包 41 文件与源码清单一致；用户 2026-11-18 实机验收通过；候选仍 integration pending，未发布。 |
| `TASK-0470` | `done` | PLAN-0029 | [会话标题与建议子域迁移](TASK-0470-session-title-host-domain.md) |
| `TASK-0471` | `done` | PLAN-0029 | [会话 plan-mode 子域迁移](TASK-0471-session-plan-mode-host-domain.md) |
| `TASK-0472` | `done` | PLAN-0029 | [会话执行模式与全局设置子域迁移](TASK-0472-session-execution-host-domain.md) |
| `TASK-0474` | `done` | PLAN-0029 | [会话目录子域迁移](TASK-0474-session-catalog-host-domain.md) |
| `TASK-0475` | `done` | PLAN-0029 | [会话生命周期控制与删除子域迁移](TASK-0475-session-lifecycle-host-domain.md) |
| `TASK-0465` | `done` | PLAN-0029 | [会话流领域迁移调查与切片规划](TASK-0465-session-stream-migration-investigation.md) |
| `TASK-0464` | `done` | PLAN-0029 | [Host utilityProcess 承载（Phase 3 第二步）](TASK-0464-host-utility-process.md) |
| `TASK-0463` | `done` | PLAN-0029 | [Host MessagePort transport（Phase 3 第一步）](TASK-0463-host-messageport-transport.md) |
| `TASK-0462` | `done` | PLAN-0029 | [MCP 无凭证子域迁移到 Host 合同](TASK-0462-mcp-noncredential-host-domain.md) |
| `TASK-0461` | `done` | PLAN-0029 | [模型探测与余额通道迁移到 Host 合同](TASK-0461-models-probe-host-domain.md) |
| `TASK-0460` | `done` | — | [weknora AC-20 时序用例偶发修复](TASK-0460-weknora-ac20-flake-fix.md) |
| `TASK-0459` | `done` | PLAN-0029 | [模型配置域迁移到 Host 合同](TASK-0459-models-config-host-domain.md) |
| `TASK-0458` | `done` | PLAN-0029 | [模型预设目录迁移到 Host 合同](TASK-0458-models-preset-catalog-host-domain.md) |
| `TASK-0457` | `done` | — | [docs-site MDX frontmatter 修复](TASK-0457-docs-site-mdx-frontmatter-fix.md) |
| `TASK-0456` | `done` | — | [autonomy 文档同步推送后候选核验](TASK-0456-autonomy-docs-candidate-verify-sync.md) |
| `TASK-0455` | `done` | PLAN-0029 | [requirement-run 条款级证据关联](TASK-0455-requirement-run-clause-evidence.md) |
| `TASK-0454` | `done` | PLAN-0029 | [评审独立：只读候选与独立上下文](TASK-0454-controller-review-isolation.md) |
| `TASK-0453` | `verifying` | PLAN-0029 | [host-protocol 骨架、进程内 Host 与“设置”领域试点](TASK-0453-host-protocol-in-process-host-pilot.md) |
| `TASK-0452` | `done` | PLAN-0029 | [真实 adapter 端到端验收任务](TASK-0452-controller-real-adapter-e2e.md) |
| `TASK-0451` | `done` | PLAN-0029 | [候选提交与 CI 证据绑定](TASK-0451-controller-candidate-ci-review-binding.md) |
| `TASK-0450` | `done` | PLAN-0029 | [研发控制器集成目标配置化](TASK-0450-controller-integration-target-config.md) |
| `TASK-0449` | `done` | PLAN-0029 | [Desktop 包边界小修与仓库地图补全](TASK-0449-desktop-boundary-small-fixes.md) |
| `TASK-0448` | `in_progress` | PLAN-0029 | [Desktop 分进程资源基线测量脚本与基线记录](TASK-0448-desktop-resource-baseline-script.md) |
| `TASK-0446` | `done` | — | [Use portable local temp fixtures for remote POSIX path tests (BUG-0181)](TASK-0446-runtime-node-remote-path-tests-use-posix-tmp.md) |
| `TASK-0445` | `done` | — | [Select the exposed chunk in the plugin-vite shared React test (BUG-0180)](TASK-0445-plugin-vite-test-selects-bootstrap-chunk.md) |
| `TASK-0444` | `verifying` | PLAN-0014 | [Scripts 面板补齐中英文案与插值合同（BUG-0081）](TASK-0444-scripts-panel-locale-contract.md) |
| `TASK-0443` | `verifying` | — | [Normalize Windows TEMP aliases for agent Git snapshots (BUG-0179)](TASK-0443-windows-temp-short-path-git-root-check.md) |
| `TASK-0442` | `verifying` | PLAN-0028 | [Ignore stale AI edit targets on file-panel mount (BUG-0178)](TASK-0442-stale-edit-target-replayed-on-panel-mount.md) |
| `TASK-0441` | `verifying` | — | [Desktop fallback executable paths match packaged identity (BUG-0111)](TASK-0441-desktop-executable-fallback-paths.md) |
| `TASK-0440` | `verifying` | PLAN-0014 | [提示音事件接入桌面渲染层（BUG-0080）](TASK-0440-notification-sound-event-wiring.md) |
| `TASK-0439` | `verifying` | PLAN-0028 | [Team 首发 handoff 失败不再自动重发（BUG-0177）](TASK-0439-handoff-failure-loop.md) |
| `TASK-0438` | `verifying` | PLAN-0028 | [Team 工作区校验纳入开发册（BUG-0176）](TASK-0438-team-workspace-dev-book.md) |
| `TASK-0437` | `verifying` | PLAN-0028 | [CREATE 返回透传会话档位（BUG-0174）](TASK-0437-create-returns-profile.md) |
| `TASK-0436` | `done` | PLAN-0028 | [文件页签卸载不再回拉面板宽度（BUG-0175）](TASK-0436-unmount-preview-width.md) |
| `TASK-0435` | `verifying` | PLAN-0028 | [编辑目标按来源身份过滤（BUG-0173 / F03）](TASK-0435-edit-target-cross-workspace.md) |
| `TASK-0434` | `verifying` | PLAN-0028 | [LLM 行为热追踪收敛为 code 模式独有（REQ-0030 / 报告 §11.3）](TASK-0434-hot-tracking-code-only.md) |
| `TASK-0433` | `verifying` | PLAN-0028 | [新建 code 会话恢复四页签默认（BUG-0172）](TASK-0433-new-session-tab-defaults.md) |
| `TASK-0432` | `verifying` | PLAN-0028 | [新建 code 会话意图驱动布局初始化（BUG-0171）](TASK-0432-coding-create-intent.md) |
| `TASK-0431` | `done` | PLAN-0028 | [终端条目完成结算与聊天闸门解耦（BUG-0170）](TASK-0431-terminal-entry-stuck-running.md)<br>chenxvhua 补充（状态 `done`；Plan `PLAN-0028`）：2026-11-18 批次收尾——用户实跑 impact（相对 xquan 全量差异）47/49 包绿，两处失败包零改动且反证为本机环境；完整 check exit 0；`verifying` → `done`，候选 integration pending。 |
| `TASK-0430` | `done` | PLAN-0028 | [coding 增量行侧栏漏过滤修复（BUG-0169）](TASK-0430-incremental-coding-sidebar-leak.md)<br>chenxvhua 补充（状态 `done`；Plan `PLAN-0028`）：2026-11-18 批次收尾——impact 47/49 包绿（失败包零改动，环境所致）、完整 check exit 0，本任务实机不适用；`verifying` → `done`，候选 integration pending。 |
| `TASK-0429` | `verifying` | PLAN-0028 | [同一 AI 文件再次编辑跟回内嵌预览（BUG-0168）](TASK-0429-ai-file-edit-refollow.md) |
| `TASK-0428` | `verifying` | PLAN-0028 | [开发册项目闭环：候选与补拉以版块册为事实源（BUG-0167）](TASK-0428-allstar-book-project-closure.md) |
| `TASK-0427` | `done` | PLAN-0028 | [修复终端输出摘要内存保留（BUG-0166）](TASK-0427-terminal-output-retention.md) |
| `TASK-0426` | `verifying` | PLAN-0028 | [修复 Git 页签分支名解析（BUG-0165）](TASK-0426-git-branch-status-parse.md) |
| `TASK-0425` | `verifying` | PLAN-0027 | [Code 模式会话独立、初始化与 LLM 热跟踪总体检测](TASK-0425-code-mode-comprehensive-audit.md) |
| `TASK-0423` | `in_progress` | PLAN-0027 | [M1 版块壳：/allstar 专属路由、项目空间、会话管理与配置 v1](TASK-0423-allstar-dev-section-shell.md) |
| `TASK-0419` | `verifying` | — | [后台终态与新会话列表刷新合并为一次](TASK-0419-weknora-background-refresh-coalesce.md) |
| `TASK-0418` | `verifying` | — | [SSH 握手预算不再被建连前时钟吃掉](TASK-0418-ssh2-handshake-budget-floor.md) |
| `TASK-0417` | `verifying` | — | [Worktree 准备沿用控制器运行时](TASK-0417-agent-prepare-controller-runtime.md) |
| `TASK-0416` | `verifying` | — | [控制器进程测试的取消、收尾与独立建库夹具](TASK-0416-agent-test-fixture-lifecycle.md) |
| `TASK-0415` | `verifying` | — | [候选差异批量读取与安全分类语义保持](TASK-0415-agent-git-change-batching.md) |
| `TASK-0414` | `verifying` | — | [市场流程测试的 manifest 网络隔离](TASK-0414-marketplace-test-network-isolation.md) |
| `TASK-0413` | `done` | — | [CLI Runtime 合同测试的记忆包源码解析](TASK-0413-cli-runtime-source-resolution.md) |
| `TASK-0412` | `done` | — | [Desktop 交付失败基线复核与组合门禁](TASK-0412-desktop-delivery-baseline.md) |
| `TASK-0410` | `verifying` | PLAN-0026 | [共享资源 gate 的可取消、有界、公平准入与 OCR 接线](TASK-0410-shared-resource-admission.md) |
| `TASK-0409` | `verifying` | PLAN-0025 | [设计方向选择与质量检查闭环](TASK-0409-design-direction-quality.md) |
| `TASK-0408` | `verifying` | PLAN-0025 | [设计画布真实图片搜索、导入与来源追溯](TASK-0408-design-real-image-assets.md) |
| `TASK-0407` | `verifying` | PLAN-0025 | [设计画布首屏、卡顿与闪白修复](TASK-0407-design-canvas-stability.md) |
| `TASK-0406` | `verifying` | PLAN-0025 | [MCP 候选服务启动失败后的退避重试](TASK-0406-mcp-candidate-retry.md) |
| `TASK-0405` | `in_progress` | — | [发布未签名的 Open Forge 0.1.3](TASK-0405-release-0-1-3-unsigned.md) |
| `TASK-0404` | `in_progress` | — | [GitHub 到 Codeup 单向同步与云效构建测试](TASK-0404-yunxiao-sync-and-ci.md) |
| `TASK-0392` | `verifying` | PLAN-0006 | [内置浏览器与 Agent 联动及标签栏性能](TASK-0392-browser-agent-tabs.md) |
| `TASK-0391` | `verifying` | — | [新增 macOS 测试包手动构建工作流](TASK-0391-desktop-macos-test-workflow.md) |
| `TASK-0390` | `verifying` | PLAN-0021 | [记忆交付后复核修复与正常入口闭环](TASK-0390-memory-postreview-fix-loop.md) |
| `TASK-0389` | `draft` | PLAN-0021 | [可选多跳关系或概要检索消融实验](TASK-0389-memory-graph-ablation.md) |
| `TASK-0387` | `draft` | PLAN-0021 | [项目记忆的可选迁移包与副本隔离](TASK-0387-memory-project-archive.md) |
| `TASK-0386` | `draft` | PLAN-0021 | [IM 记忆身份选择与 legacy 兼容适配](TASK-0386-memory-im-identity-adapter.md) |
| `TASK-0385` | `draft` | PLAN-0021 | [CLI 显式策略与跨会话记忆接入](TASK-0385-memory-cli-host-integration.md) |
| `TASK-0384` | `draft` | PLAN-0021 | [经验晋升、软衰减与可重建摘要](TASK-0384-memory-experience-evolution.md) |
| `TASK-0383` | `draft` | PLAN-0021 | [迟到更正、历史已知视图与冲突状态](TASK-0383-memory-bitemporal-queries.md) |
| `TASK-0366` | `verifying` | PLAN-0006 | [注入 guest 的垫片对 deps 实参可见](TASK-0366-browser-guest-name-helper-scope.md) |
| `TASK-0365` | `verifying` | PLAN-0006 | [点选在指针按下时打开元素旁的批注](TASK-0365-browser-picker-pointerdown.md) |
| `TASK-0362` | `verifying` | — | [内置浏览器占位洞平移后原生视图跟着走](TASK-0362-browser-view-bounds-follow-layout.md) |
| `TASK-0361` | `verifying` | — | [项目迁移包：OFAR v2 + cwd 重写导入 + 产物打包（REQ-0026 / ADR-0147）](TASK-0361-project-migration-archive.md) |
| `TASK-0360` | `verifying` | PLAN-0006 | [浏览器元素 Shift+点击多选](TASK-0360-browser-element-multi-select.md) |
| `TASK-0359` | `verifying` | PLAN-0020 | [Windows远程输入类型初始化幂等](TASK-0359-native-input-type-idempotency.md) |
| `TASK-0358` | `verifying` | PLAN-0020 | [Desktop测试日志与真实数据根隔离](TASK-0358-desktop-test-log-isolation.md) |
| `TASK-0357` | `verifying` | PLAN-0020 | [HostedRoute能力注册与模块重载一致性](TASK-0357-hosted-route-provider-lifecycle.md) |
| `TASK-0356` | `verifying` | PLAN-0020 | [插件Hook派发与渲染端代次生命周期对齐](TASK-0356-plugin-hook-generation-lifecycle.md) |
| `TASK-0355` | `verifying` | PLAN-0020 | [启动paint与超时分流及阶段观测](TASK-0355-startup-paint-observation.md) |
| `TASK-0354` | `verifying` | PLAN-0020 | [远端会话资源加载去重与有界等待](TASK-0354-remote-resource-initialization.md) |
| `TASK-0353` | `verifying` | PLAN-0020 | [消息历史与live合并身份去重及可读诊断](TASK-0353-conversation-identity-reconciliation.md) |
| `TASK-0352` | `verifying` | PLAN-0020 | [Windows沙箱制品完整性与运行时定位](TASK-0352-windows-sandbox-artifact-repair.md)：恢复固定受控 release 供应链，钉死 hash/commit 并做能力探针。 |
| `TASK-0351` | `verifying` | PLAN-0006 | [点选元素后与 Agent 对话并改页面](TASK-0351-browser-element-agent-edit.md) |
| `TASK-0349` | `verifying` | — | [完善会话管理闭环：项目会话导出、导入后即时可见与反馈体验](TASK-0349-session-management-export-import.md) |
| `TASK-0341` | `verifying` | — | [浏览器运行时探测缓存与并发去重](TASK-0341-browser-runtime-probe-cache.md) |
| `TASK-0339` | `verifying` | — | [browser_tab 可纠正错误与有界止损](TASK-0339-browser-tab-correctable-errors-stop-loss.md) |
| `TASK-0329` | `blocked` | PLAN-0019 | [GitHub 与 CI 只读信号采集](TASK-0329-readonly-signal-collection.md) |
| `TASK-0321` | `verifying` | — | [预算受限下收敛 CI 触发面](TASK-0321-ci-budget-trigger-slimming.md) |
| `TASK-0319` | `done` | — | [侧边栏入口改名：「能力」→「技能与连接器」，「设计」→「原型设计」](TASK-0319-sidebar-nav-labels.md)：用户 2026-12-14 dev 实例目视两个新名称生效、点击仍进原页面，验收通过。 |
| `TASK-0318` | `verifying` | — | [桌面端「智能客服」直连 WeKnora](TASK-0318-weknora-customer-service.md) |
| `TASK-0308` | `verifying` | — | [doctor 双出口：openforge doctor 子命令与诊断包解析记录（REQ-0016 A2）](TASK-0308-doctor-cli-and-diagnostics-export.md) |
| `TASK-0307` | `verifying` | — | [受管编码工具 inspect() 解析记录与缓存侧 version 标记（REQ-0016 A1）](TASK-0307-managed-tool-inspect-and-version-marker.md) |
| `TASK-0306` | `done` | — | [模型设置页脚显示运行时真实配置路径（BUG-0130）](TASK-0306-models-config-path-footer.md)：用户 2026-12-14 dev 实例目视页脚显示真实 `models.json` 绝对路径，验收通过（注释层旧字样清理另窗口）。 |
| `TASK-0303` | `verifying` | — | [BUG-0128 归因修订（DSH 定案）与仓库根完整性标签全树重置](TASK-0303-bug0128-attribution-revision-and-root-reclaim.md) |
| `TASK-0302` | `verifying` | — | [dev 启动前自愈 Electron 二进制的 Low 完整性标签（保留 Chromium 沙箱）](TASK-0302-dev-electron-integrity-label-self-heal.md) |
| `TASK-0301` | `verifying` | — | [dev 启动器对 GPU 沙箱 FATAL 自动回退一次](TASK-0301-dev-gpu-sandbox-auto-fallback.md) |
| `TASK-0287` | `verifying` | — | [session-interrupt 健康判据识别「主控等子代理」，消除长任务全程误报](TASK-0287-interrupt-health-subagent-wait.md) |
| `TASK-0286` | `done` | — | [team 链 IPC 错误接入 describeError 翻译层，消灭 [object Object]](TASK-0286-team-ipc-error-translation.md) |
| `TASK-0285` | `verifying` | — | [团队会话 send 路径对 runtime 损坏态自愈或给出可读恢复指引](TASK-0285-team-send-self-heal.md) |
| `TASK-0284` | `verifying` | — | [收尾重配对 runtime 未加载的成员会话幂等化](TASK-0284-team-reconfig-idempotent-dispose.md) |
| `TASK-0282` | `verifying` | — | [远端资源读取观测：计数与累计耗时（零行为变更）](TASK-0282-remote-resource-read-observability.md) |
| `TASK-0281` | `verifying` | — | [插件 Hook 派发的双侧结构化取证（零行为变更）](TASK-0281-plugin-hook-bilateral-diagnostics.md) |
| `TASK-0280` | `verifying` | — | [消息列表重复 key 的结构化诊断（零行为变更）](TASK-0280-conversation-key-diagnostics.md) |
| `TASK-0279` | `verifying` | — | [续跑条忙碌期间不可点：在途锁、忙碌文案与主进程真值门控](TASK-0279-resume-bar-busy-gating.md) |
| `TASK-0278` | `verifying` | — | [握手失败后的 Client 销毁不再让 error 逃逸为全局未捕获异常](TASK-0278-ssh-handshake-error-guard.md) |
| `TASK-0277` | `verifying` | — | [技能展示读取不再把远端绝对路径当本机路径](TASK-0277-remote-skill-presentation-read.md) |
| `TASK-0276` | `verifying` | — | [终端 owner 与事件订阅的生命周期监听器成组解绑](TASK-0276-terminal-lifecycle-listener-release.md) |
| `TASK-0275` | `verifying` | — | [report-canvas 展示描述改用 Schema 支持的 canvas 枚举](TASK-0275-report-canvas-canvas-enum.md) |
| `TASK-0273` | `done` | — | [eform-craft 三版块团队化（REQ-0015 实施）](TASK-0273-eform-team-preset.md) |
| `TASK-0272` | `done` | — | [eform-craft 电子表单还原预置插件（REQ-0014 一期实施）](TASK-0272-eform-craft-preset.md) |
| `TASK-0271` | `verifying` | — | [ac-blackbox 自测中通道失效降级路径（技能合同补漏）](TASK-0271-ac-blackbox-channel-failure-degradation.md) |
| `TASK-0270` | `verifying` | PLAN-0003 | [修复文档站生产访问与搜索链路](TASK-0270-docs-site-runtime-routing-search.md) |
| `TASK-0269` | `ready` | PLAN-0014 | [重进运行中会话的排队消息显示（对照上游 61072cbb3，defer 至依赖收口）](TASK-0269-reentry-queued-messages.md) |
| `TASK-0268` | `ready` | PLAN-0014 | [自动压缩改为回复内步骤（同步上游 0.5.64，defer 至依赖收口）](TASK-0268-compaction-in-reply-step.md) |
| `TASK-0267` | `verifying` | PLAN-0014 | [模型拉取参数回填与选择体验（同步上游 0.5.63）](TASK-0267-model-pull-param-backfill.md) |
| `TASK-0266` | `verifying` | PLAN-0014 | [Responses/Codex 传输方式设置（同步上游 0.5.62 传输面）](TASK-0266-responses-transport-setting.md) |
| `TASK-0265` | `verifying` | PLAN-0014 | [插件模型图像输入能力保留（对照上游 c8fa6fbe2）](TASK-0265-plugin-model-image-capability.md) |
| `TASK-0264` | `verifying` | PLAN-0014 | [流式回复写完后末尾短语立即恢复全亮（同步上游 22293f956）](TASK-0264-streaming-tail-phrase-restore.md) |
| `TASK-0263` | `done` | PLAN-0014 | [网关流内瞬时错误标记可重试（同步上游 0.5.62）](TASK-0263-gateway-stream-transient-retry.md) |
| `TASK-0262` | `verifying` | — | [压缩提交前排空在途追加并刷新版本，消除与事件循环的版本竞态](TASK-0262-compaction-version-race.md) |
| `TASK-0261` | `verifying` | — | [续跑条改用 runtime session id：拆开门控与宿主调用的语义](TASK-0261-resume-bar-runtime-id-seam.md) |
| `TASK-0260` | `verifying` | — | [团队会话删除改为删除优先：清理失败降级记录、不再掀翻删除](TASK-0260-team-session-delete-robust-cleanup.md) |
| `TASK-0259` | `done` | — | [品牌档位相关测试断言改为引用品牌事实源](TASK-0259-brand-profile-test-assertion.md)<br>chenxvhua 补充（状态 `done`；Plan `—`）：2026-11-18 静态核查确认 `DESKTOP_BRAND.displayName` 断言在树、文件不钉档位；纯测试修复无人工验收入口，收口；未重跑测试，候选 integration pending。 |
| `TASK-0252` | `done` | — | [Desktop i18n 组合词归一与防回退门禁](TASK-0252-desktop-i18n-brand-composition-guard.md)<br>chenxvhua 补充（状态 `done`；Plan `—`）：2026-11-18 静态核查确认 `legacyProductNames` 顺序、句末句号边界规则与全量 locale 守卫（递归遍历 `resources.ts` 15 命名空间 × zh/en，`main-resources` 为真子集）均成立；界面语序未目验，候选 integration pending。 |
| `TASK-0251` | `done` | — | [系统插件文案与导出产物使用宿主品牌](TASK-0251-system-plugin-brand-copy.md)<br>chenxvhua 补充（状态 `done`；Plan `—`）：2026-11-18 静态核查确认宿主 i18n 出口套用 `replaceDesktopBrandText`、名单唯一来源品牌事实源；`mockup/render.ts` 水印与 plugin-cli 文案按决策保留，候选 integration pending。 |
| `TASK-0250` | `done` | — | [runtime-node 用户可见报错与工具描述去遗留品牌名](TASK-0250-runtime-user-visible-brand-strings.md)<br>chenxvhua 补充（状态 `done`；Plan `—`）：2026-11-18 静态核查确认报错/描述文案全改、`runtime-node` 内 `\bVetta\b` 仅 5 处且均为冻结标识与注释；勘误：兜底路径已由 TASK-0441 指向 OpenForge（该 Task 仍 verifying），候选 integration pending。 |
| `TASK-0249` | `in_progress` | — | [agent 身份行与 CLI 指引按品牌档位渲染](TASK-0249-agent-identity-and-cli-guidance-brand.md) |
| `TASK-0248` | `verifying` | — | [dev:electron 启动前校验并自愈 Electron 二进制](TASK-0248-electron-binary-dev-guard.md) |
| `TASK-0241` | `done` | — | [修复团队会话失败终态的同步渲染循环（BUG-0101）](TASK-0241-team-error-state-update-loop.md)：测量循环已修（155 例 + 实机红→绿）；用户 2026-12-14 决定收尾，再遇崩溃另开新 Bug。 |
| `TASK-0240` | `verifying` | — | [SSH 远程项目文件传输（上传/下载）](TASK-0240-ssh-file-transfer.md) |
| `TASK-0239` | `verifying` | — | [updater 检查错误分类：无 feed 配置与 feed 404 降为「配置不可用」结论](TASK-0239-updater-expected-check-errors.md) |
| `TASK-0238` | `verifying` | — | [Windows CLI shim 目标占用降级：内容等价静默跳过、真差异有界重试 + warn 降级](TASK-0238-cli-shim-eperm-degrade.md) |
| `TASK-0237` | `verifying` | — | [allstar-coding 补 fs.read/fs.write 权限声明：fence-log 追加与 state.md 兜底恢复可用](TASK-0237-allstar-fence-fs-permissions.md) |
| `TASK-0236` | `done` | — | [诊断日志统一抛值序列化：新增 describeError 并接入三处丢信息站点](TASK-0236-log-error-serialization.md) |
| `TASK-0235` | `done` | — | [会话文件锁协议强化：退避放宽、持有期心跳、超时携带持有者信息](TASK-0235-conversation-file-lock-hardening.md) |
| `TASK-0234` | `done` | — | [内置浏览器导航 API 迁移到 `navigationHistory`](TASK-0234-webcontents-navigation-history.md) |
| `TASK-0233` | `verifying` | — | [代理设置文本提交加有效性门](TASK-0233-proxy-invalid-commit-gate.md) |
| `TASK-0232` | `verifying` | — | [assertCapability 区分「未被认领」与「能力被拒」两类错误](TASK-0232-delete-capability-error-split.md) |
| `TASK-0231` | `verifying` | — | [异步上下文投递瞬态拒绝时记录降级为 next-turn 投递](TASK-0231-continuation-context-preserve.md) |
| `TASK-0230` | `done` | — | [transformMessages 尾部孤儿 tool_calls 补合成结果](TASK-0230-transform-tool-calls-tail-flush.md) |
| `TASK-0229` | `verifying` | — | [内置浏览器 detached view 上限 + LRU 驱逐](TASK-0229-browser-view-lru-eviction.md) |
| `TASK-0228` | `verifying` | — | [team 成员 runtime 恢复按成员隔离失败：成功保留、失败留旧条目、自身半成品回收](TASK-0228-team-member-restore-isolation.md) |
| `TASK-0227` | `verifying` | — | [recovery_required 的入坞恢复：存首因 + 下一次 admission 经 resumeSession 原地收敛](TASK-0227-session-recovery-admission.md) |
| `TASK-0226` | `done` | — | [team 历史会话安全删除](TASK-0226-team-session-degraded-delete.md)：11-16 实现配置/恢复独立删除及历史管理入口，真实存储/租约/并发回归通过；11-18 用户指示收口（`4fb65a823` 已入 chenxvhua、定向 9 文件 71/71、黑盒未遇问题）；完整 check 既有阻断非本路径，未集成。 |
| `TASK-0225` | `verifying` | — | [内置浏览器拖拽穿透：Electron 无 per-view ignore-mouse，穿透期改由隐藏 view 让位](TASK-0225-browser-view-passthrough-target.md) |
| `TASK-0224` | `verifying` | — | [dev 与打包默认品牌口径切换为外部分发（Allstr ai / 小爱ai）](TASK-0224-brand-profile-default-distribution.md) |
| `TASK-0223` | `verifying` | — | [给流式停滞加专用重试上限：死 provider 连接不再烧满 30 分钟瞬态预算](TASK-0223-turn-terminal-stall-bound.md) |
| `TASK-0222` | `verifying` | — | [受控投影判等只看文本可承载身份：修复 team 输入框引用文件后与用户抢键盘](TASK-0222-team-composer-token-input-fight.md) |
| `TASK-0221` | `verifying` | — | [消除 render 日志的 React flushSync 生命周期 DEV 噪音，并移除第一方 flushSync](TASK-0221-renderer-flushsync-dev-noise.md) |
| `TASK-0220` | `verifying` | — | [修复 BUG-0082：ac-fence 黑盒白名单复合命令绕过与读域 .. 穿越](TASK-0220-ac-fence-blackbox-bypass-fix.md) |
| `TASK-0219` | `verifying` | — | [allstar-coding 黑盒环节升级：能力探测 → 三态分流 → 自测（可选）→ 用户核验](TASK-0219-blackbox-selftest-iteration.md) |
| `TASK-0218` | `verifying` | — | [Browser 能力判断与缺失会话恢复指引](TASK-0218-browser-capability-evidence.md) |
| `TASK-0197` | `in_progress` | PLAN-0015 | [Harness 能力吸收批次隔离工作树](TASK-0197-harness-absorption-batch.md) |
| `TASK-0195` | `blocked` | PLAN-0015 | [保留兼容模型请求前缀的摘要生成](TASK-0195-prefix-preserving-compaction.md) |
| `TASK-0184` | `verifying` | — | [修复 docs-site 构建的 Turbopack 报错](TASK-0184-docs-site-build-repair.md) |
| `TASK-0183` | `verifying` | — | [修复 packaged E2E 的 CI 连续红](TASK-0183-packaged-e2e-ci-repair.md) |
| `TASK-0169` | `verifying` | PLAN-0014 | [SSH 配置失效与实时连接状态](TASK-0169-ssh-connection-lifecycle.md) |
| `TASK-0166` | `verifying` | PLAN-0014 | [SSH helper 可恢复失败与首次可用测量](TASK-0166-ssh-helper-recovery-measurement.md) |
| `TASK-0165` | `verifying` | — | [修复 ssh2 新主机交互认证：握手预算与 KI 口令回退](TASK-0165-ssh2-interactive-auth-budget.md)<br>chenxvhua 补充（状态 `verifying`；Plan `—`）：主树实现已提交 925868a08；工程复验通过，人工功能验收待完成，批次推送见 TASK-0171。 |
| `TASK-0153` | `verifying` | PLAN-0014 | [SSH 本地进程组取消的选择性适配](TASK-0153-ssh-selective-transport.md) |
| `TASK-0130` | `verifying` | — | [托管 runtime 的 zip 解压改走内置解压器，不再依赖外部 tar](TASK-0130-runtime-zip-extract-without-tar.md)<br>chenxvhua 补充（状态 `verifying`；Plan `—`）：修复 BUG-0046：runtime zip 解压改走内置 safe-zip-extract，不再依赖外部 tar；已集成（`9d6981fac`），定向回归 9/1skip 通过，待人工 dev 冒烟复装 Node runtime。 |
| `TASK-0127` | `done` | — | [修改声明头存量缺失一次性 sweep](TASK-0127-modified-file-notices-sweep.md)<br>chenxvhua 补充（状态 `done`；Plan `—`）：归档前提（内核域文件与机器生成产物越界）已不成立，撤销归档后清零尾量 7 条——`dependents.md` 改 `renderDependents()` 生成器补头、其余 6 个文件各插一行声明头；651 条基线全部修复并删除 `modified-file-notices.txt`，`check-guards` 切纯审计硬门禁，`WAIVER-0002` 置 `resolved`；实测 `missing=0 unclassified=0`、`waived=0 new=0`，候选 integration pending（未推远程）。 |
| `TASK-0125` | `blocked` | PLAN-0013 | [团队编排效率回归实测：rebase 上游 + 阶段 1 后同任务量化对比](TASK-0125-team-orchestration-rebaseline.md)<br>chenxvhua 补充（状态 `blocked`；Plan ``PLAN-0013``）：rebase 上游+阶段 1 后同任务复跑量化对比（Verification 收口）；depends_on TASK-0122，需 commit 887017560 与真实 ~45min 团队会话复跑。 |
| `TASK-0107` | `verifying` | PLAN-0010 | [后台进程统一健康/重启/记账契约 + unresponsive 栈采样](TASK-0107-background-process-health-contract.md)<br>chenxvhua 补充（状态 `verifying`；Plan ``PLAN-0010``）：后台进程统一健康记账（ProcessRoleContract + crash/restart/pid 归因入 perf 快照与诊断包）+ unresponsive JS 栈采样已落地并过定向测试；缺真实 Desktop 上 kill sidecar/模拟 unresponsive 的冒烟证据。 |
| `TASK-0050` | `verifying` | PLAN-0002 | [transcript 窗口化第 2 步：beforeEntry 游标分页](TASK-0050-transcript-cursor-pagination.md)<br>chenxvhua 补充（状态 `verifying`；Plan ``PLAN-0002``）：transcript 窗口化第 2 步（`beforeEntry` 游标分页）三阶段全落地：Main 页合同、viewer 增量订阅、renderer 窗口化（上滚翻页/尾页刷新/整窗重置/导出排空）+ 乐观气泡尾对齐；缺真实 Desktop 大历史冒烟。 |
| `TASK-0048` | `done` | PLAN-0003 | [公开文档站品牌、正文与发现入口迁移](TASK-0048-docs-site-brand-migration.md)<br>chenxvhua 补充（状态 `done`；Plan `PLAN-0003`）：2026-11-18 状态对齐——三片交付早已落树，`logoPath` 已指 `open-forge-icon.png`（旧图已删）、站点代码层 `docs.openvetta.com` 0 命中，前文两处待定项均已消解；未部署、未重跑 build，候选 integration pending。 |
| `TASK-0047` | `verifying` | PLAN-0003 | [仓库文档与协作入口品牌迁移](TASK-0047-repository-docs-brand-migration.md)<br>chenxvhua 补充（状态 `verifying`；Plan `PLAN-0003`）：第八片：中英根入口与文档导航重写，继承宣传/社区入口清理，旧草案与 15 份素材独立归档；35 项站点测试、10 项 impact、113 页构建、6 项 HTTP、299 个引用和完整 check 通过；main 串行本地提交，待用户审阅。 |
| `TASK-0042` | `verifying` | PLAN-0002 | [powerMonitor 定向清理：suspend/lock-screen 免费收缩点](TASK-0042-powermonitor-suspend-trim.md)<br>chenxvhua 补充（状态 `verifying`；Plan `PLAN-0002`）：suspend/lock-screen 一次性 working-set trim + 前后峰谷观测已落地（7 例定向+impact 绿）；随 TASK-0196 批次推 dev（ca6c9df9d）合入 main；实机峰谷差待用户验收——2026-10-08 用户选择自行实测（不由 Agent 触发真实电源事件），步骤与日志字段清单（`power working-set trim` 的 `reason/trimmed/beforeKb/afterKb/deltaKb`、`power event observed` 的 `workingSetKb`，落点 `<vettaHome>/desktop-app/logs/`）已写入 Task，待回贴读数。 |

### chenxvhua 分支新增任务记录

| Task ID | 状态 | Plan | 任务（详情见原记录） |
|---|---|---|---|
| `TASK-0479` | `done` | PLAN-0030 | [Code 项目 AI 工作区隔离与 Memory/Journal 迁移](TASK-0479-code-project-ai-workspace-isolation.md)：11-17 配置优先窄续修，红2→绿3文件50/50、生成一致性通过、独立审查无阻断；用户 2026-11-18 实机验收通过；候选仍 integration pending（未合 dev）。 |
| `TASK-0478` | `verifying` | PLAN-0027 | [显式调用候选项按会话模式显示](TASK-0478-invocation-candidates-mode-visibility.md)：REQ-0030/TASK-0423/TASK-0424；`/` Skill/连接器与 `@` Agent 候选仅作用户层模式筛选，缺省两档可见，实际工具调用不变；定向测试、SDK 合同测试与完整 check 通过；impact 因未修改的 vetta-ui-design HMR fixture 失败退出，待用户实机验收；serial，main 主检出。 |
| `TASK-0447` | `done` | PLAN-0027 | [Allstar 自主开发改为标准侧栏导航项](TASK-0447-allstar-sidebar-standard-nav-item.md)：REQ-0030；默认排在原型设计后，接入置顶/更多/拖拽布局并将容量提升至 6；定向 40/40+1/1、影响面过，用户实机确认默认位置（2026-11-02）；完整 check 仅被既有 WAIVER-0006/0007 阻断；`5e3a3774f` 已推 origin/chenxvhua；serial，main 主检出。 |
| `TASK-0424` | `done` | PLAN-0027 | [Agent/团队所属模式](TASK-0424-agent-team-mode-attribution.md)：清单 mode + 严格单向档位过滤（未标注默认归 work 档）交付并验收；含 f19ead604 文档校验修复；遗留：用户自建 agent 的模式编辑入口（backlog）、ISSUE-0036 定位重合讨论。 |
| `TASK-0422` | `done` | PLAN-0027 | [「Allstar自主开发」版块入口](TASK-0422-allstar-dev-section-entry.md)：代码模式独立入口、新会话默认文档与研究档、右栏随会话轴；`c5700985d` 已推 origin/chenxvhua，工程验证与用户实机验收通过。 |
| `TASK-0411` | `done` | PLAN-0026 | [子代理准入与收尾观测](TASK-0411-subagent-admission-observation.md)；ddf02a580 已集成本地 main，49例全包/108例相关与集成后完整check通过，独立审查闭环；内部诊断验收不需实机，组合门禁存量失败与未推送事实见PLAN-0026。 |
| `TASK-0403` | `done` | PLAN-0024 | 已集成 main，见 Task 集成记录。 |
| `TASK-0402` | `done` | PLAN-0024 | 已集成 main，见 Task 集成记录。 |
| `TASK-0397` | `done` | PLAN-0024 | 已集成 main，见 Task 集成记录。 |
| `TASK-0396` | `done` | PLAN-0024 | 已集成 main，见 Task 集成记录。 |
| `TASK-0395` | `done` | PLAN-0024 | 已集成 main，见 Task 集成记录。 |
| `TASK-0394` | `done` | PLAN-0024 | RESEARCH-0043 固定版本证据已回读；coordination-only。 |
| `TASK-0388` | `done` | PLAN-0021 | [记忆连续流程、质量对照与发布门槛](TASK-0388-memory-evaluation-harness.md)；确定性评测基座（3 场景×5 臂×延迟×成本）+连续用户流程 3 例落地，VERIFY-0021；真实质量保留未验证。 |
| `TASK-0382` | `done` | PLAN-0021 | [混合检索、融合排名与注入预算](TASK-0382-memory-hybrid-retrieval-context.md)；RRF 双路融合+注入预算（pin 占额/scope 保底）落地，定向 16 例全绿；参数为待评测初值。 |
| `TASK-0381` | `done` | PLAN-0021 | [本地 embedding 资源与版本化向量存储](TASK-0381-memory-local-embedding.md)；窗口B交付并集成：适配端口+版本化向量存储+持久任务（真实模型推理未授权保持未验证）。 |
| `TASK-0380` | `done` | PLAN-0021 | [受预算约束的自动抽取与事实合并](TASK-0380-memory-automatic-extraction.md)；决策层落地（预算账本/错误分类/建议校验去重），定向 7 例全绿；真实 Provider 未授权不跑。 |
| `TASK-0379` | `done` | PLAN-0021 | [增量捕获、持久队列与崩溃对账](TASK-0379-memory-durable-capture-queue.md)；持久 jobs 队列（幂等/lease/过期回收/高水位/纪元复检）+捕获过滤 Observer，定向 10 例与完整 check 全绿。 |
| `TASK-0378` | `done` | PLAN-0021 | [旧记忆导入、Markdown 导出与回滚](TASK-0378-memory-legacy-import-export.md)；MEMORY.md 幂等导入（hash 键/撤销不重生）+版本化导出+展示组件，定向 12 例与完整 check 全绿。 |
| `TASK-0377` | `done` | PLAN-0021 | [记忆查看、纠正、遗忘与设置界面](TASK-0377-memory-desktop-control-ui.md)；/memory 页面（模式/范围/搜索/详情/纠正/忘记）+zh/en i18n，定向 6 例与完整 check 全绿；实机验收待用户。 |
| `TASK-0376` | `done` | PLAN-0021 | [Desktop 记忆管理 IPC 与权限控制](TASK-0376-memory-desktop-control-api.md)；shared 合同+主进程服务+IPC+preload 接线（分页/搜索/详情/更正/遗忘/模式），定向 7 例全绿。 |
| `TASK-0375` | `done` | PLAN-0021 | [Desktop 正常会话接线与有界上下文注入](TASK-0375-memory-desktop-session-wiring.md)；memoryPolicy 透传+组合装配+证据注入（有界/来源/数据框架）落地，策略关闭零变化，定向 20 例与完整 check 全绿。 |
| `TASK-0374` | `done` | PLAN-0021 | [显式记住、检索、更正与遗忘工具](TASK-0374-memory-explicit-tools.md)；memory_remember/recall/get/correct/forget 五工具落地（宿主绑定 scope、expectedRevision 冲突、家族遗忘），定向 1633 例全绿。 |
| `TASK-0373` | `done` | PLAN-0021 | [全版本遗忘与防重抽取撤销屏障](TASK-0373-memory-erasure-barrier.md)；事务性家族清除+来源抑制+epoch 重检合同+无正文审计落地，576+38 例与完整 check 全绿。 |
| `TASK-0372` | `done` | PLAN-0021 | [有作用域的词法与中文短词检索](TASK-0372-memory-lexical-retrieval.md)；trigram FTS+短词 instr 回退+字面量转义落地（先 scope/时间过滤后匹配），572 例与完整 check 全绿。 |
| `TASK-0371` | `done` | PLAN-0021 | [SQLite 事实修订存储与资源生命周期](TASK-0371-memory-sqlite-revision-store.md)；@vetta/runtime-node/memory 落地（worker 存储+迁移+lease 池+staging 工具），563 例与完整 check 全绿。 |
| `TASK-0370` | `done` | PLAN-0021 | [稳定项目记忆身份与 Worktree 关联](TASK-0370-memory-project-identity.md)；身份解析器+JSON 注册表落地（alias 规范化、Worktree 候选/确认、移动/复制映射），13 例与完整 check 全绿。 |
| `TASK-0369` | `done` | PLAN-0021 | [记忆协议包与新旧策略合同](TASK-0369-memory-runtime-contracts.md)；@vetta/runtime-memory 合同包 + memoryPolicy 会话边界校验 + ADR-0149/0150 落地，完整 check 全绿。 |
| `TASK-0368` | `done` | PLAN-0021 | [SQLite 驱动与多运行时隔离门禁](TASK-0368-memory-sqlite-native-probe.md)；窗口B交付并集成：probe 全矩阵三运行时×12检查全过（win32-x64），跨平台待环境复验。 |
| `TASK-0367` | `done` | PLAN-0021 | [记忆入口与 legacy rollover 兼容基线](TASK-0367-memory-entry-compatibility-baseline.md)；VERIFY-0020 三宿主启用矩阵与 6 条兼容基线交付，工程验证全绿，人工验收不适用。 |
| `TASK-0350` | `done` | — | 最近14天日志只读调查完成：55份运行日志+8份辅助日志，RESEARCH-0035与脱敏指纹附表已落盘；优先沙箱制品核查、消息身份、远端资源及启动测量，区分历史修复与测试污染；文档索引/合同/发布说明检查通过，无产品修复；coordination-only。 |
| `TASK-0342` | `done` | — | 验收批次收口（用户决策）：26 个 Task 从 `verifying` 闭合为 `done`（安全与设计插件 0309–0317、PLAN-0019 自主开发 0322–0328/0330–0332/0334、上游 UI 同步 0335–0338、浏览器/预览线 0339/0340），`BUG-0134`/`BUG-0135` 同步关闭；纯台账改动，`bun run check` 校验索引一致性。 |
| `TASK-0340` | `done` | — | BUG-0135：HTML 预览改走 `vetta-file://` 恢复目录语义、取消 `opacity-0` 门槛、合并目录事件并按被引用资源刷新；工程验证通过，实现 `1f555175b` 已推送 origin/dev，待真实 Desktop 人工验收；serial，main 主工作区串行。 2026-10-21 用户验收闭合。 |
| `TASK-0338` | `done` | PLAN-0014 | 自定义 MCP 连接器弹窗去线留白重构，保留工具清单与 idleTimeout；实现 `b53a6fd98` 已集成 main，定向 14 例、impact 与完整 check 通过；记录 `2fcc7d9e7` 已推送 origin/dev 并核对远端；serial。 2026-10-21 用户验收闭合。 |
| `TASK-0337` | `done` | PLAN-0014 | 项目详情页去线留白、指令预览/编辑与 CLAUDE.md+AGENTS.md 双读；实现 `39d28557c` 已集成 main，定向 41 例、impact 与完整 check 通过；记录 `2fcc7d9e7` 已推送 origin/dev 并核对远端；serial。 2026-10-21 用户验收闭合。 |
| `TASK-0336` | `done` | PLAN-0014 | 已完成消息默认折叠、虚线「已完成」头与展开时间线；实现 `47b51ac8c` 已集成 main，定向 16 例、impact 与完整 check 通过；记录 `2fcc7d9e7` 已推送 origin/dev 并核对远端；serial。 2026-10-21 用户验收闭合。 |
| `TASK-0335` | `done` | PLAN-0014 | mono 主题配色对齐上游 `313be5324` 并补 token 覆盖测试；实现 `b0c2148f0` 已集成 main，定向 2 例、impact 与完整 check 通过；记录 `2fcc7d9e7` 已推送 origin/dev 并核对远端；serial。 2026-10-21 用户验收闭合。 |
| `TASK-0334` | `done` | PLAN-0019 | Requirement Run Phase 1 已实施并本地验证：coverage schema/runner/CLI、19 例定向、116 例 agents、31 例记录检查与完整 check 通过；实现 `54e080673`、记录 `c1b45985d` 已推送 origin/dev 并核对远端；待独立评审与人工验收；serial。 2026-10-21 用户验收闭合。 |
| `TASK-0333` | `done` | PLAN-0019 | 干净副本累计批次 46/46 包、quality 635 例及完整 check 通过；8dcd7a3d2 已 fast-forward 推送 origin/dev 并核对远端；原 temp 保留；serial。 |
| `TASK-0332` | `done` | PLAN-0019 | 图谱调查与当前会话协作已接入 intake；29 例、quick/guards 通过，原生新上下文只读审查已实际派发回收；Claude 端与完整开发流程待使用验收；serial。 2026-10-21 用户验收闭合。 |
| `TASK-0331` | `done` | PLAN-0019 | 单任务失败修复续接与合并重验已接通；WSL2 受控 Git/进程验证，真实模型与 CI/UI 验收延期；serial。 2026-10-21 用户验收闭合。 |
| `TASK-0330` | `done` | PLAN-0019 | WSL2 完整独立副本、Bun 1.3.14 / Node 22.23.3 与 Linux 依赖已准备；107 例通过、software ready，模型/发布关闭，真实隔离未验；serial。 2026-10-21 用户验收闭合。 |
| `TASK-0328` | `done` | PLAN-0019 | UI 接线与合同测试已实现：显式授权、六主题运行证据、独立视觉评审、清理与绑定；真实 UI 验收延期；serial。 2026-10-21 用户验收闭合。 |
| `TASK-0327` | `done` | PLAN-0019 | 有界队列编排已随 94560c460 集成 main；TASK-0333 组合 46/46 包通过并回填集成元数据，真实外部循环仍待验收；serial。 2026-10-21 用户验收闭合。 |
| `TASK-0326` | `done` | PLAN-0019 | 角色合同已随 ecfe01f17 集成 main；TASK-0333 组合 46/46 包通过并回填集成元数据，真实模型仍待验收；serial。 2026-10-21 用户验收闭合。 |
| `TASK-0325` | `done` | PLAN-0019 | 基线与发布时钟修复：制品 14、合同 137、Desktop 29 例通过；已集成 main `80ad98655`，组合 test:changed 46/46 包通过，合并前完整 check exit 0；实际环境与适配差距见 VERIFY-0019。 2026-10-21 用户验收闭合。 |
| `TASK-0324` | `done` | PLAN-0019 | 反馈、三日期经验候选、用量摘要、发布幂等与灰度/清理恢复；已集成 main `80ad98655`，组合 test:changed 46/46 包通过，真实环境仍关闭。 2026-10-21 用户验收闭合。 |
| `TASK-0323` | `done` | PLAN-0019 | 调度、签名人工闸门、最终合并重验与 DESIGN 源审计；已集成 main `80ad98655`，组合 test:changed 46/46 包通过，真实 UI/部署未验收。 2026-10-21 用户验收闭合。 |
| `TASK-0322` | `done` | PLAN-0019 | 自主研发运行合同、租约、进程、评审与可信验证核心；已集成 main `80ad98655`，全量受影响测试历史超时经组合 46/46 包验证；完整范围见 PLAN-0019。 2026-10-21 用户验收闭合。 |
| `TASK-0320` | `done` | — | BUG-0131：把插件宿主失效点从 `did-start-navigation` 改为已提交的 `did-navigate`，抽出可测试导航接线；真实拦截导航后工具不再永久 loading；serial，main 主工作区串行。 |
| `TASK-0317` | `done` | — | RESEARCH-0032 积压 #16 已实施并入 main（`fb6ed3cd4`，Worker 提交 `a15ee5f82`）：CLI 子进程 userData 迁入 `<vettaHome>/tmp/<openforge-…-cli[-pid]>`（0700 创建即生效 + chmod 收紧），不再落共享 `os.tmpdir()` 可预测路径；新增 cli-user-data 模块 5 例（Windows 跳 2 个位断言）；定向、check:quick、完整 check、impact 全绿；人工验收不适用，待发布。 2026-10-21 用户验收闭合。 |
| `TASK-0316` | `done` | PLAN-0018 | F3 前置 AST 写回骨架已实施并入 main（`5fa25533f`，fork 会话执行）：src/inspector/ast-edit 六模块 + 22 例（parse/guards/locate/style/text，magic-string 保格式、动态 className 只读拒绝），新增 @babel/parser、magic-string、tailwind-merge；design-session 类型红双修按约定保留谓词版；合并后 754/754 绿；待用户实机。 2026-10-21 用户验收闭合。 |
| `TASK-0315` | `done` | PLAN-0018 | F1/F2 数据层已实施并入 main（`aec55c508`）：插桩升级 `file:line:column`（source-tagger 抽取+登记 ENGINE_FILES）、parseSourceLocator 跨代解析、元素上下文包（outerHTML/样式摘要进 SelectedElementPayload 与 vetd_notes）；附带 design-session 类型谓词修复与 0309/0315 触碰文件声明头补齐（ratchet new=0）；包内 732/732、合并后 754/754 绿、tsc 0 错；待用户实机（画布选元素看列级 locator/上下文包）。 2026-10-21 用户验收闭合。 |
| `TASK-0314` | `done` | — | RESEARCH-0032 / GHSA-mqxh（medium）已实施并入 main（`89827bfb1`，Worker 提交 `a3566d09c`）：域层 `ProjectResourceTrustPort` 三处拦截（resolve/updateSkills/指纹）+ sdk/cli 非交互默认拒绝（trust.json + `OPENFORGE_TRUST_PROJECT=1`）+ desktop 本机首解析弹窗（信任并记住/仅本次/拒绝，按路径记忆；ssh:// 拒绝）；新增 15 例全绿、受影响套件 107 例零回归、完整 check 全绿；待实机对话框目验。 2026-10-21 用户验收闭合。 |
| `TASK-0313` | `done` | — | RESEARCH-0032 / pi agent 0.75.4+0.84.4：bash spawn `windowsHide`、taskkill System32 绝对路径 + `error` 监听（修未处理 ENOENT 崩溃）已实施；定向 10 例 + 完整 check 全绿；待 Windows 实机人工验收（无黑框闪烁、中止稳定）。 2026-10-21 用户验收闭合。 |
| `TASK-0312` | `done` | — | RESEARCH-0032 / GHSA-7v5m：HTML 导出 link/image scheme 白名单（http/https/mailto/tel/ftp + C0 剥离）与 `escapeHtml` 引号转义已实施；测试从资产提取求值纯函数做行为断言；定向 8 例 + 完整 check 全绿；人工验收不适用，待发布。 2026-10-21 用户验收闭合。 |
| `TASK-0311` | `done` | — | RESEARCH-0032 / GHSA-r95r：`transactional-text-storage` 写入直接带 `mode:0o600`（chmod 兜底保留）、MCP OAuth state 补 `0o600`/目录 `0o700` 已实施；fs 调用合同断言抓创建窗口（终态断言抓不到），POSIX 位断言平台跳过；定向 18 例 + 完整 check 全绿；人工验收不适用，待发布。 2026-10-21 用户验收闭合。 |
| `TASK-0310` | `done` | — | RESEARCH-0032 / GHSA-jfgx（high）：临时扩展缓存迁出共享 `os.tmpdir()` 到 `<agentDir>/tmp/extensions`（0700 创建即生效）已实施；`ensureDirectory` 端口加可选 mode，git-update 测试改用生产路径助手消除真实 tmpdir 污染；定向 103 例 + 完整 check 全绿，impact 红归因存量（见 TASK-0313 汇总）；人工验收不适用，待发布。 2026-10-21 用户验收闭合。 |
| `TASK-0309` | `done` | PLAN-0018 | P0 安全热修七项已实施并入 main（五原子提交，插件包 711/711 绿，impact 存量红归因 BUG-0107）：zip 越界整包拒绝、安装 `--ignore-scripts`＋导入确认、vite cors:false/fs.strict＋no-cors 探测、iframe sandbox、主窗口 will-navigate、设计写队列+原子写；待用户实机验收（导入确认/画布交互/主窗口/引擎就绪）。 2026-10-21 用户验收闭合。 |
| `TASK-0305` | `done` | — | BUG-0129：vetta-ui-design engine `source-map-js` 1.2.1→1.2.2（lockfile 3 行最小 diff，registry 哈希核对）；check 全绿；#97 经晋升 PR #14 后转 fixed。 |
| `TASK-0304` | `done` | — | BUG-0129：desktop/remote-desktop `electron` 39.8.10→41.10.7（闭合 8 条 high），零源码适配；typecheck 0 错、remote-desktop 7/7、impact desktop 5035 全过（exit 1 归因 BUG-0107 存量红）、check:quick 与完整 check 全绿；经晋升 PR #14 抵达 origin/main 后 Dependabot 重扫转 fixed。用户 dev 冒烟建议保留（Chromium 142→146 未做 UI 走查）。 |
| `TASK-0300` | `done` | — | 本机 GPU 逃生开关（VETTA_DESKTOP_DISABLE_GPU=1 → --disable-gpu --no-sandbox）；用户终端验证通过（dev 实例成功启动并完成全部 BUG-0127 实测）。 |
| `TASK-0299` | `done` | PLAN-0002 | BUG-0127 路线 5 回归防线（随 BUG-0127 闭合）；2 例 + 行为 52 例 + 完整 check 全绿。 |
| `TASK-0298` | `done` | PLAN-0002 | BUG-0127 验收配套 eventLoop 指标（随 BUG-0127 闭合，实测数据已采集）；33 例 + 完整 check 全绿。 |
| `TASK-0297` | `done` | PLAN-0010 | renderer 构建 emptyOutDir（随 BUG-0127 实测闭环）；完整 check 全绿。 |
| `TASK-0296` | `done` | PLAN-0010 | ISSUE-0021 B-1 主窗口语言拆分（启动 −263 kB，随 BUG-0127 实测闭环）；完整 check 全绿。 |
| `TASK-0295` | `done` | PLAN-0010 | ISSUE-0021 B-0 主进程 catalog 收窄（随 BUG-0127 实测闭环）；bundle −206 kB；完整 check 全绿。 |
| `TASK-0294` | `done` | PLAN-0002 | BUG-0127 路线 6 帧缓存（随 BUG-0127 闭合）；243 例 + 完整 check 全绿。 |
| `TASK-0293` | `done` | PLAN-0002 | BUG-0127 路线 5 聚合守卫（随 BUG-0127 闭合）；157 例 + 完整 check 全绿。 |
| `TASK-0292` | `done` | PLAN-0002 | BUG-0127 路线 5 持久基座（随 BUG-0127 闭合）。 |
| `TASK-0291` | `done` | PLAN-0002 | BUG-0127 路线 5 投影索引化（随 BUG-0127 闭合）。 |
| `TASK-0290` | `done` | PLAN-0002 | BUG-0127 路线 6 发布合并（随 BUG-0127 闭合）。 |
| `TASK-0289` | `done` | PLAN-0002 | BUG-0127 路线 3 命令索引化（随 BUG-0127 闭合）。 |
| `TASK-0288` | `done` | PLAN-0002 | BUG-0127 修复路线 4：团队 `persist()` 指纹缓存——记住最后追加状态条目的协调文档 revision + 序列化串，热路径单次序列化比较并跳过 O(entries) 扫描，revision 变化回退精确双序列化；`remove`/`removeCached` 丢指纹；定向 5/5（红基线先行）、agent-teams 目录 235 例 + cwd 复跑 21 例、完整 check 全绿；serial，main 串行。 |
| `TASK-0283` | `done` | PLAN-0002 | BUG-0127（P0）修复路线 1：`readDocument()` 接入 `ConversationWriteCache`（字节大小失效，命中免全量 JSONL 重读），覆盖 trace ≈50% 采样热点并让每命令协调器读自动降本；回归覆盖命中免读、外部写失效、缓存热损坏仍报 CORRUPT、v1 不缓存；serial，main 串行。 |
| `TASK-0247` | `done` | — | 产品线版本统一（lockstep 0.1.3）：32 个产品面 manifest 归入 0.1.3、根清单名 `open-vetta`→`open-forge`；版本线门禁新增「统一线须与 Desktop 同版本」判负，`release:desktop:*` 发版同步改写全部统一线 manifest（白名单/必改清单/git add 三处接线），发版不再把门禁跑红；serial，main 串行。 |
| `TASK-0246` | `done` | — | 清除上游版本线残留：docs-site/runtime-knowledge 0.55.3→0.0.1，CI/模板示例版本改 0.1.x；新增 version-lines 门禁（0.5.x/0.55.x 判负）挂 check:guards，红路实测 exit 1；定向 30/30、check 与 test:quality 516/516 全绿；纯内部治理。 |
| `TASK-0245` | `done` | — | 根清单版本归入 0.1.x 商用版本线：0.55.3→0.1.3，release:desktop:* 发版同步改写根清单（白名单/git add/断言三处接线），release-notes --check 新增根↔Desktop 一致性判负；定向 41/41、完整 check 全绿；纯内部治理。 |
| `TASK-0244` | `done` | — | knip 报告可信化（coding-agent entry 死路径重写为 exports 对应源文件、ai 补 scripts 面、删两条失效豁免、补 mobile 条目）+ 删 17 个全仓零引用依赖（canvas 为误报保留）；unused deps 两节清零、hints 15→2、完整 check 全绿；纯内部治理。 |
| `TASK-0243` | `done` | — | 清理失效脚本 `scripts/session-transcripts.ts`（引用已退役的 `core/session-manager`，全库无引用方）与根目录两个 0 字节残留日志；纯内部治理。 |
| `TASK-0242` | `done` | — | 声明头门禁在 main 恒红修复：21 个已入库文件按 A/M 分类补 fork 声明头（16 `Modified` + 5 `Copyright`），基线快照收缩 1 条已修复项；门禁 `new=0`、完整 `bun run check` exit 0；纯内部治理，无用户可见变化。 |
| `TASK-0217` | `done` | PLAN-0003 | 复核并解除 TASK-0047/0048 的陈旧阻塞：两条实为尚未实施（交付记录全空），已转 ready 并补进焦点表；实测排除冻结标识后仍有 334 行、84 个文件提到旧品牌（提交 1e6e2ab4c）。 |
| `TASK-0216` | `done` | — | 分层验收（用户决策）：合同面 17 个按工程证据闭合并注明授权依据（提交 272808ea0）；行为面 53 个整理成 VERIFY-0017 交用户验收；0183/0184 因 CI 受预算阻塞单独标注。 |
| `TASK-0215` | `done` | — | BUG-0079：按实际工具生成终端能力指引，区分 MCP 检索与内置命令；定向、impact、check 通过，Desktop 全量 4909 通过；CLI 首轮 3 启动超时，整文件复跑 14/14。2026-10-10 按 VERIFY-0017 分档口径闭合：模型案例在授权模型 glm-5.3-flash 真实回合成立——网络诊断三命令实测执行、无「没有终端」误判、部分失败如实解释；MCP 字面子场景受限于 profile 未配 MCP 服务器（环境余量）。 |
| `TASK-0214` | `done` | — | 台账收口：闭合 7 个内部任务（0179/0180/0209–0213，均无用户可观察行为变化且既定标准已实际执行通过），其余 72 个 verifying 保留交用户验收；并记录两处台账缺口（16 个 verifying 不在焦点表、看似内部但缺证据的候选未闭合）。 |
| `TASK-0213` | `done` | PLAN-0016 | 仓库侧发布门禁：`v*` tag 的删除与改写 ruleset 已落地（id 24519581，管理员 bypass，不影响打 tag）；`desktop-test` 已创建；两个环境的 required reviewers 被平台以 422 拒绝（计划不支持），故可用人工门为 tag ruleset 加本地 publish。完整 check 全绿（提交 5fc62a929）。 |
| `TASK-0212` | `done` | PLAN-0016 | 发布说明碎片化已交付：每任务写 `fragments/v<版本>/<slug>.md`，`--assemble` 汇编、`--check` 校验一致性；无碎片为纯 no-op（实现中实测到一次清空，已恢复并加回归测试）；test:quality 506 项与完整 check 全绿（提交 a70bba348）。 |
| `TASK-0211` | `done` | PLAN-0016 | 发版人工门与仓库设置清单成文：实测 desktop-production 无 protection rules、desktop-test 未创建、rulesets 为空、main 未保护，已把人工门位置与待配项写进 runbook，阶段结论回填 PLAN-0016；完整 check 全绿（提交 ed4c31afb）。 |
| `TASK-0210` | `done` | PLAN-0016 | 清理上游锁步发版残留：删除根 `version:patch/minor/major/set` 四条未受守卫脚本，补断言禁止其回归；`scripts/sync-versions.js` 因受守卫的 `release.mjs` 仍调用而保留；test:quality 498 项与完整 check 全绿（提交 29e429b21）。 |
| `TASK-0209` | `done` | PLAN-0016 | 发布状态可判定：日期只在 publish 写入（已写入当天日期），`release-notes.mjs --check` 断言文件名/标题/manifest 版本一致、无 tag 时必须为「待定」、已发布与 tag 逐字一致；政策入 delivery 规则与 release-notes README；test:quality 497 项与完整 check 全绿（提交 53f674121）。 |
| `TASK-0208` | `done` | — | 集成 origin/chenxvhua 的 allstar-coding v0.4（ac-fence 事中拦截层）。2026-10-09 按 VERIFY-0017 分档口径闭合：合并 `8935058fd` + 记录 `c058ca693` 经 `git branch -r --contains` 确认为 `origin/dev` 祖先（门禁与推送早已完成，原「待门禁与推送」是过期副本）；判定器 98 例全绿、block reason 可读性有测试锚点；真实越权会话需真实模型回合，受 ISSUE-0031 客观阻塞。 |
| `TASK-0207` | `done` | PLAN-0006 | 修复 BUG-0078：`browser_tab` 的 `elementRef` 同时接受 snapshot 打印的编码串与对象，校验前解码为对象 ref，对外 Schema 也公布两种形式；定向 14 项/impact 119 项/desktop 12 项/check 全绿；2026-10-07 隔离实例 + 真实模型实测 snapshot→原样回传编码串 click→返回 `click ok`、页内按钮文案变更与新增节点可见（VERIFY-0017 组一）。 |
| `TASK-0206` | `done` | PLAN-0014 | feed/attach 第二片：`SessionFacade.attach` 一次同步步骤内订阅 + 运行中回合重放 + 历史快照（`SessionAttachment`），保留本仓 4096 有界回放，不引入上游无界回合缓冲；红绿/定向 10/10/impact 115 项/完整 check 全绿；无直接 UI，消费端随 IPC/desktop 后续片验收。 |
| `TASK-0205` | `done` | PLAN-0014 | feed/attach 底座第一片：快照暴露运行中回合身份（currentTurnId）+ 重放缓冲收录本轮工具事件（保留 4096 有界）；红绿/impact/完整 check 绿；工具状态切回即时可见待实机验收，currentTurnId 消费随 IPC/desktop 后续片。 |
| `TASK-0204` | `done` | PLAN-0014 | 会话事件合同清退死类型（message.final/toolcall.args，查证无生产者）+ 生产者登记表（23 类型 satisfies 穷尽）+ 墓碑守卫入 check:guards；定向/impact/完整 check 全绿，行为零变化；内部治理按完成标准收口。 |
| `TASK-0203` | `done` | — | 同步 cli-host 四个文件的精确工具清单断言到 TASK-0156 目标特性契约（get_goal/create_goal/update_goal 无条件贡献）；定向/完整 cli-host（230 项）/Desktop（4906 项）/impact/完整 check 全绿，零遮蔽；内部修复按完成标准收口（提交 76109c3ed）。 |
| `TASK-0202` | `done` | — | 台账修复：已按 frontmatter 补回 03ce0c378 丢失的八行；check-project-indexes 与完整 check 通过；内部台账修复按完成标准收口。 |
| `TASK-0201` | `done` | — | 修复 BUG-0077：git preset 显式声明 Vitest+jsdom+RTL 测试栈；标准检出包级 62 例全绿（提交 235b33456）；内部修复按完成标准收口。 |
| `TASK-0200` | `done` | PLAN-0014 | 0157/0158 交付审计完成（网络/沙箱/权限面逐字对照上游全数 retain）；两项收尾已实施（af7a9f5a9 重挂修复、501a935da 隔离 e2e 补跑、25467b0d2）并推 origin/dev；2026-10-07 冷启动 null→就绪实测列表容器未卸载重挂、无抖动（VERIFY-0017 组一）。 |
| `TASK-0199` | `done` | PLAN-0014 | 会话目录回归隔离初始化；保持原超时与所有断言，TASK-0187 批次交付，已随本轮合入 main。 |
| `TASK-0198` | `done` | PLAN-0015 | 有界工具并发与独占屏障；实现 e6e05f5a3 已推 dev（a163b58b1）并合入 main（105dca3f2）；跨包 CLI 失败挂 WAIVER-0004（至 2026-10-10），待人工验收。 |
| `TASK-0196` | `done` | PLAN-0014 | 存量 Draft 批次（15 项）已全部逐项验证并推 origin/dev（0356daf39），批末合入本地 main（adeaa5294）；待人工验收。 |
| `TASK-0193` | `done` | PLAN-0014 | Git 历史特殊路径与重命名正确性；TASK-0187 批次交付，已随本轮合入 main；2026-10-07 用特殊字符/glob 同名邻居/三类重命名的真实仓库夹具在 Git 面板实测，字面路径、前后路径、不按模式误匹配均成立（VERIFY-0017 组一）。 |
| `TASK-0192` | `done` | PLAN-0014 | 开发主进程缓存覆盖实际打包输入；TASK-0187 批次交付，已随本轮合入 main；2026-10-07 真实跑 build-dev-processes CLI：基线 0/4，改已打包包 `runtime-storage/dist` 后恰好只重建 main（1/4），改未打包包 `runtime-core/dist` 后仍 0/4，产物 md5 还原（VERIFY-0017 组一）。 |
| `TASK-0191` | `done` | PLAN-0014 | 滚动记忆只保存用户停留位置；TASK-0187 批次交付，已随本轮合入 main；2026-10-08 三条子句实测（VERIFY-0017 组一续测十七）：跟随未到底时离开再返回落在尾部并继续跟随（`st=3/max=22` → `st=234/max=234` → `298/298`）、主动浏览 `st=59` 离开再返回恢复 59 且 6 秒稳定；「切换会话再回来」不恢复（`59 → 659`）属读侧既有声明语义（缓存只喂 Virtuoso 初始化输入），不由本切片引入，若期望恢复需另立条目。 |
| `TASK-0190` | `done` | PLAN-0014 | 恢复成功的回合清除错误终态；TASK-0187 批次交付，已随本轮合入 main。2026-10-08 VERIFY-0017 组一收口：用户接受「生产不可达的防御分支由单测覆盖」为验收口径——用户可见面已实测（恢复回合不残留错误横幅、最终失败保留正确原因），该分支由 running-changed-reason.test.ts 真实事件序列覆盖，且不可达有构造性证据（`AgentLoopConfig` 唯一构造点为显式字面量无注入面、承载类 `Agent` 生产源码零实例化、生产走 runAgentTurn 且 checkpoint 为宿主回调）。 |
| `TASK-0189` | `done` | PLAN-0014 | 工具调用期间回复保持进行中；TASK-0187 批次交付并合入 main；2026-10-06 真实模型回合 UI 实证（VERIFY-0017 组一）。 |
| `TASK-0188` | `done` | PLAN-0014 | 流式回复用量引用稳定性；TASK-0187 批次交付，已随本轮合入 main；2026-10-07 真实 UI 三态（空闲/流式中/结束后）读取历史回复用量逐字符一致（VERIFY-0017 组一）。 |
| `TASK-0187` | `done` | PLAN-0014 | 稳定性首批（0188–0193/0151/0199）已合入本地 main（03ce0c378）并推 origin/dev（e242e5ddf）；changed 的 CLI 失败经合并前后基线比对归属存量环境问题（BUG-0059 面），待人工验收。 |
| `TASK-0186` | `done` | — | Office 按格式加载与 PDF URL 生命周期已验证并合入本地 main（559a8d79d）；2026-10-07 隔离实例冷启动实测：未预览时解析器请求 0 条，xlsx 只加载表格路、pdf 只加载 PDF 路，PDF worker Blob URL 随预览挂载 create/随卸载 revoke（VERIFY-0017 组一）。任务「不做」项已声明不以构建字节数推算 RAM 节省，故未做 RAM 对照。 |
| `TASK-0185` | `done` | — | 队列消费用户消息被渲染到回复末尾（BUG-0068/BUG-0021 变体）已修：五处尾部落位改因果锚定；定向 96/全域 956/impact 493/check 全绿；2026-10-07 真实 UI 重开会话后排队用户原文保留在正确因果位（VERIFY-0017 组一）。 |
| `TASK-0182` | `done` | — | macOS worktree 用例路径比较已修（BUG-0065：/var 符号链接）；CI 复跑待证。 |
| `TASK-0181` | `done` | — | 本机字体偏好已实现并合入本地 main（75c5ae2df）；定向 30 项、Desktop 全包 4680 项及完整 check 通过；2026-10-07/08 实测（VERIFY-0017 组一）：固定 origin 后 dev 重启偏好保留并启动即重新应用；切明暗/配色不覆盖用户字体，重置恢复默认栈；终端字形响应以 canvas 几何量实测成立（默认 1044×210 ↔ Courier New 1043×208 ↔ 复位 1044×210）；「实例/PTY/输出保留」UI 不可达（进设置即卸载终端），只有宿主测试覆盖；2026-10-08 补证：dev 重启后 origin 级 localStorage 整体失效，向导与产品引导随之重放（丢失面比字体更宽）。2026-10-08 收口：GWT 4/5 在真实 UI 逐子句实测（五种失败态各自给出确切提示、并发去重、卸载放弃、订阅释放判别性对照、隐藏期改输入后重新 fit）；用户接受 PTY 尺寸同步以宿主测试（TerminalSurface.host.test.tsx:167）为准、打包形态观感留发布前抽检，据此闭合。 |
| `TASK-0180` | `done` | — | desktop-packaged 合同 job 补安装+Bun 装配（BUG-0064）；CI 合同 job 已绿（37059120967）。 |
| `TASK-0179` | `done` | — | desktop tsc 堆上限经包内脚本提升（BUG-0063）；CI check job 已复跑绿（37059120973）。 |
| `TASK-0178` | `done` | PLAN-0014 | P1 安全：撤销主机密钥必须拒绝；已实施提交 8b63e0d02。2026-10-09 按 VERIFY-0017 分档口径闭合：声明命令 5 文件 77 例全绿（`@revoked` 无条件拒绝与宿主拒绝均有直接断言），真实主机实测属合同第 61 行**明令禁止项**（不得访问真实主机）故无验收对象。 |
| `TASK-0177` | `done` | PLAN-0014 | SSH README 平台能力/安全边界按现行实现对齐（含 TASK-0174 落地后的真实测试入口）；纯文档任务按完成标准收口。 |
| `TASK-0176` | `done` | — | 三组串行基线与瓶颈证据已交付（VERIFY-0016：desktop 装配型、cli 进程型）；全部候选否决、默认策略不变——分析型任务按完成标准收口。 |
| `TASK-0175` | `done` | PLAN-0014 | 原子写入完整字节与失败清理合同；已实施提交 521a1eac9，toolkit 35/35 与批次门禁全绿，待人工验收。 |
| `TASK-0174` | `done` | PLAN-0014 | ssh-transport 标准测试入口 + 选择器防回退断言已落地；入口/quality/impact 实测绿，三平台 CI 证据待推送后产生。 |
| `TASK-0173` | `done` | PLAN-0014 | RPC 超时分阶段诊断已落地（VERIFY-0015 六轮对照未复现，BUG-0059 保持 investigating）；待人工验收。 |
| `TASK-0172` | `done` | PLAN-0014 | 集成后审查：新建 0173～0178 六项、细化 0168/0169、登记三个隔离复现 Bug；只完成规划。 |
| `TASK-0171` | `done` | PLAN-0014 | 主树全部已有改动与七个 Task 分支已提交/集成并推送 origin/dev；最终 41 包、483 质量测试与完整 check 通过，原 Worktree 保留。 |
| `TASK-0170` | `done` | PLAN-0014 | 来源 769f31bc3 已集成 main；保留验证历史与人工验收边界，推送见 TASK-0171。 |
| `TASK-0164` | `done` | PLAN-0004 | 主树实现已提交 a739e62b2；工程复验通过，人工功能验收待完成，批次推送见 TASK-0171。 |
| `TASK-0163` | `done` | PLAN-0014 | 模态过滤往返已在真实应用实测（纯文本模型一轮出站请求零图片 + 一条省略提示，切回图像模型答出图上的字）；工具结果图片分支由 `packages/ai` 单测覆盖。 |
| `TASK-0162` | `done` | PLAN-0014 | 知识加工提示词来源装配（真实工厂+假 Provider）测试级成立：装配守卫漏传必红、兼容可选字段（`knowledge-processing-session.ts:31/:67`）与生产显式注入（`processing-session-factory.ts:34`）均源码可指认；合同明令不访问真实 Provider，模型效果另属评估层。2026-10-09 按 VERIFY-0017 分档口径闭合。 |
| `TASK-0159` | `done` | PLAN-0014 | Windows 沙盒制品完整性：受控清单钉死、缺失/不一致默认阻断打包（仅显式降级变量放行）。2026-10-10 按 VERIFY-0017 分档口径闭合：阻断路径三证成立（判定结构 block + 抛错分支 + CLI exit=1，test:packaging 125/125）；通过路径无对象（受控 exe 尚未产出，发版时刻形态）；三选一发版政策项显式移交用户。已推 origin/dev（1c1a50b9e）。 |
| `TASK-0151` | `done` | PLAN-0014 | 配置读改写统一串行事务并随 TASK-0187 批次合入 main；8 文件/52 定向测试通过；2026-10-07 真实 UI 并发 4 写两轮、2026-10-08 快捷键页同 tick 双字段写（`shortcuts`+`quickPanel`）与 2.8 ms 内 5 连发均无丢失更新与跨字段覆盖；`projects`/`archivedProjects` 经枚举确认渲染端无 `config.set` 写者、其全部写者（ProjectService.commit、batch-task-storage）都走 `updateDesktopConfig` 事务队列，整快照入口生产无调用者 ⇒ 验收子条件全部有客观观测，按「全程自动」授权闭合（VERIFY-0017 组一续测十六）。 |
| `TASK-0150` | `done` | PLAN-0014 | 来源 222de8813 已集成 main；保留验证历史与人工验收边界，推送见 TASK-0171。 |
| `TASK-0149` | `done` | PLAN-0014 | Anthropic 兼容网关思考块校验：fixture SSE 七类合同层绿（provider-conformance 18+243、AI 全包 488）。2026-10-10 按 VERIFY-0017 分档口径闭合：「经兼容网关」行验收对象在环境中不存在（配置端点均 openai-responses，无 Anthropic 协议端点；先例同 0168 需 CI 环境）；旁证 glm 会话思考块签名链路健康。 |
| `TASK-0148` | `done` | PLAN-0014 | 来源 1020b7c59 已集成 main；保留验证历史与人工验收边界，推送见 TASK-0171。 |
| `TASK-0146` | `done` | — | 修复 plugin-vite 首次导入未收敛便关闭的挂起，保留原超时与断言。 |
| `TASK-0145` | `done` | — | 补齐 plugin-vite 的 React 测试依赖，验证当前批次后推 origin/dev。 |
| `TASK-0144` | `done` | PLAN-0004 | 113 个术语按领域分册，保留根索引与旧标题锚点。 |
| `TASK-0143` | `done` | PLAN-0004 | Claude 入口去重，保留专属提交约束并设置体积门禁。 |
| `TASK-0142` | `done` | PLAN-0004 | 根目录保守清理：废弃脚本、重复 banner、空目录与工作区品牌。 |
| `TASK-0141` | `done` | PLAN-0004 | 移除 Devin 镜像及同步路径，保留单一权威入口。 |
| `TASK-0140` | `done` | PLAN-0004 | 根规则拆分，硬边界前置与 8 KiB 常驻预算。 |
| `TASK-0139` | `done` | PLAN-0004 | 审核修复：交付判据、发布说明、规则去重与集成状态。 |
| `TASK-0138` | `done` | PLAN-0004 | 审核修复：Windows 链接占位、引用与 frontmatter 扫描覆盖。 |
| `TASK-0137` | `done` | PLAN-0004 | 开发 Skills 更名与描述统一为 Open Forge，迁移引用并验证。 |
| `TASK-0136` | `done` | PLAN-0004 | 统一开发入口与双层验收已实现；449 例及完整 check 通过。2026-10-09 用户把 2026-10-01 的「有条件通过」升级为验收闭合：条件承载方 TASK-0138/0139 均已 `done`（且自述不改变用户可观察行为，属工程面），本清单判据「真用过」已在真实 intake 会话中满足；「静态脚本不保证任意模型指令遵循」按分档口径属合同外已知限制（非待办）。未推送。 |
| `TASK-0135` | `done` | — | 会话归档（对标 Cursor agent 对话归档）：侧栏右键归档直接对话与项目会话，设置「已归档」页重组为项目/会话双分节，支持取消归档与永久删除；三批提交已落地并通过归档族 43 例与门禁。 |
| `TASK-0133` | `done` | — | 修复 BUG-0049：win32 下新增 ssh2 纯 JS 传输实现（多路复用 Client 替代 ControlMaster），含 known_hosts 校验与提示桥接；独立 Worktree。 |
| `TASK-0132` | `done` | — | 修复 BUG-0048：ResizeObserver 噪音过滤放宽 sourceId 限制覆盖 dev 形态（判定下沉 logger/renderer-console-policy.ts）；已集成（`94d07c6df`），定向回归 7 例通过；2026-10-06 dev 拖分屏冒烟实证日志无 ResizeObserver 噪音（VERIFY-0017 组一）。 |
| `TASK-0131` | `done` | — | 修复 BUG-0047：stdout pipe 断开时 console transport 熔断降级，切断 EPIPE 日志风暴；已集成（`66c7ee464`），定向回归 4 例通过；2026-10-07 真实断管实测：首条 EPIPE 后 1 ms 熔断，全程 392 行日志仅 1 条 uncaughtException，熔断后 180 行业务日志照常落文件（VERIFY-0017 组一）。 |
| `TASK-0129` | `done` | — | 数据库问数与分析：内置技能、只读汇总分析脚本与分发/画布合同已落地；临时 SQLite 追问流程、影响包测试及完整门禁通过，未作真实模型评估。 |
| `TASK-0128` | `done` | — | 对话预算审计 + BUG-0045 预压缩缓存修复：历史只追加时复用已完成摘要（isPrefireCacheValid 唯一前缀规则），定向回归、影响包与全量门禁通过；发布说明归入 v0.1.2。 |
| `TASK-0126` | `done` | `PLAN-0013` | 团队会话预算可视化（ISSUE-0028 候选 C：成员/会话级 token·回合·时长只读投影）；serial，复用 TASK-0124 投影面。 |
| `TASK-0124` | `done` | `PLAN-0013` | 团队会话阶段化进度展示；serial，依赖 TASK-0122 回合语义落地后细化设计。 |
| `TASK-0123` | `done` | `PLAN-0013` | 成员会话经会话级函数源收窄隐藏 `browser_tab`（无 WebView 后端不再广告必失败工具）；协调会话不变。2026-10-10 按 VERIFY-0017 分档口径闭合：清单行对象为确定性面（收窄/协调不收窄 20 例直接断言）；真实团队会话模型行为面如实记录为余量，ISSUE-0026 B 路径独立跟踪。 |
| `TASK-0122` | `done` | `PLAN-0013` | 团队主控「分派后让出回合」提示词引导 + `team_wait_tasks` timeout 载荷瘦身；机制级测试全绿（agent-team 85 例 + 桌面 20 例）。行为量级归 TASK-0125（另立承接、blocked）。2026-10-09 按 VERIFY-0017 分档口径闭合。 |
| `TASK-0072` | `done` | `PLAN-0006` | WebContentsView 迁移三阶段落地：main 宿主+IPC、renderer 占位矩形切换、ADR-0134；遮挡取舍已定型。2026-10-10 按 VERIFY-0017 分档口径闭合：机制面 62 例绿；用户面属观测通道客观限制（guest 为原生 WebContentsView，不在 ctx.pages()/CDP 无读数/截图必超时），用户走查步骤已记录于组三续测一。 |
| `TASK-0045` | `done` | `PLAN-0003` | CLI/IM/MCP/插件外显身份迁移完成（CLI 命令 `openforge` 直接切换、IM 预填名/Signal 设备名/MCP client 名/插件 author/产品 UA、`openforge-serv` 代号）；解锁 `TASK-0049` 复核关闭 → `TASK-0047`/`TASK-0048`。 |
| `TASK-0039` | `done` | PLAN-0002 | webview 剩余口子收口：插件 pinned 页签改为有界 LRU（非活动上限 3、驱逐可逆、不占用 warm 预算）；面板收起卸载核实为已有等价实现（retain + 回归验证）；已推 origin/dev（2de27ed59）。2026-10-08 隔离 Debug 实例上用夹具插件（4 个 pinned 页签 + 随包 content-creation = 5 候选）实测闭合：非活动驻留硬上限 3、被逐出页签以新实例透明重建而驻留者保持实例、逐出跟随激活顺序、收起后面板表面全卸载且 residency 记录保留（重开恢复同一批）。 |
| `TASK-0027` | `done` | `PLAN-0001` | Plugin Artifact Renderer 注册表；SDK 合同（TASK-0068）与 Desktop 宿主接线已落地并通过合同/集成测试收口。 |
| `TASK-0026` | `done` | `PLAN-0001` | Work 数据分析纵切落地：只读数据集剖析（runtime-node/dataset）+ `dataset_profile` 工具条件注册 + Work 数据集节与 `dataset`/`analysis` 产物来源复查。2026-10-10 按 VERIFY-0017 分档口径闭合：glm 真实 Work 回合中画像精确、清洗剔行正确、三区合计复算无误、盘上 CSV 与预览一致；Artifact 尾条受 ISSUE-0033 阻断（修复后复验）。 |
| `TASK-0025` | `done` | `PLAN-0001` | Work 本地研究纵切落地：显式 root 本地来源扫描（runtime-knowledge）+ `research_scope` 工具与引用清单（coding-agent）+ Work 来源面板「本地研究」入口与产物来源复查（Desktop）。2026-10-10 按 VERIFY-0017 分档口径闭合：glm 真实 Work 回合中逐条引用+原文、缺失来源如实标「资料未覆盖」不编造（判别性夹具）；Artifact 尾条受 ISSUE-0033 阻断（修复后按其回归探针复验），降级落盘的清单块指纹逐字合规。 |

## SSH 专项

| Task | 状态 | Plan | 当前焦点 |
|---|---|---|---|
| `TASK-0153` | `verifying` | PLAN-0014 | 来源 2e41db644 已集成 main；保留验证历史与人工验收边界，推送见 TASK-0171。 |
| `TASK-0169` | `verifying` | PLAN-0014 | P1 生命周期：探测代次+失效处置已实施（BUG-0061 修复），定向 94/94 与批次门禁全绿，待人工验收。 |
| `TASK-0166` | `verifying` | `PLAN-0014` | SSH helper 三态分类+有界恢复+共享探测+分阶段计时已落地（205 例套件、impact 与完整 check 绿）；实机计时与验收待用户。 |
| `TASK-0167` | `done` | `PLAN-0014` | 远端文件名筛选全链（cfeec25d1）；六项行为面测试级成立（`ssh-transport` 205 例 + `capability-sdk` 91 例 + 回环 23 例），Go 行为回归以「交叉编译 + 同构断言」替代（本机无 POSIX 执行环境）；真实主机在任务边界外。2026-10-09 按 VERIFY-0017 分档口径闭合。 |
| `TASK-0168` | `done` | PLAN-0014 | Windows 回环夹具（Git Bash）+ desktop 消费者解锁；五条声明命令本机全绿（59 通过 / 19 显式跳过 / 0 失败），并实测推翻 0169 的「6 例存量红」过期记载。`runtime-ssh` 22 例红归 TASK-0174；`resource-runtime.remote` 挂起根因未定位（随闭合转出为待办）。2026-10-09 按 VERIFY-0017 分档口径闭合。 |

## Task 要求

- 必须关联 `REQ` 或 `BUG` / `ISSUE`；
- 说明 owner、范围、不做什么和依赖；
- 给出可观察的完成标准；
- 指定测试层级和验证命令；
- 完成后记录实际验证结果；
- 不把多个可独立回滚的 concern 塞进一个 Task；
- Task 状态变更时同步本节焦点表，状态必须来自 Task frontmatter，不推测下一项工作。

## 协作与集成

- `depends_on`、`conflicts_with` 和 `write_paths` / `exclusive_paths` 是并发与集成顺序合同；具体 DAG 以对应 Plan/Task 文件为准，不在此重复维护路线细节。
- 并行批次启动前运行 `bun run worktree:check --all`；检查报告 scope 冲突时先缩小范围或登记冲突，再创建 Worktree。
- `bun run worktree:status` 用于确认真实 Git Worktree 状态；若与 Task frontmatter 不一致，先找 Owner 核实，不移动、覆盖或清理可能含有工作的 Worktree。
- Task 与 Project 索引检查会由 `bun run check` 执行；集成前另运行 `bun run worktree:check --task TASK-xxxx`。
