---
id: TASK-0645
type: task
status: verifying
priority: P1
owner: desktop
requirement: REQ-0033
plan: PLAN-0031
source: user-request-2026-12-16
related_requirement: [REQ-0033]
related_plan: [PLAN-0031]
related_tasks: [TASK-0643, TASK-0644]
related_issues: []
related_bugs: []
execution: serial
branch: main
worktree: unassigned（主工作区串行）
base_commit: 959976b83
read_paths: [apps/desktop, packages/coding-agent, docs/adr, project, .github/release-notes]
write_paths: [apps/desktop, packages/coding-agent, docs/adr, project/tasks, .github/release-notes]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-16
updated: 2026-12-16
---
<!-- Copyright The Open Forge contributors. -->

# Windows 电脑操作：去掉固定节奏限制与只读查询不让位

## 合同

- 来源与目标：用户确认方向——Computer Use 提供可观察、可停止、动作前核对目标状态的桌面工具，不替 Agent 决定何时观察、思考多久、失败后怎么继续；固定超时、固定步数、固定失败次数不应自动中断正常任务。
- 输入 → 输出：Desktop 执行器、原生 worker、Coding Agent 回合策略、状态浮条与文档 → 去除 30 秒连续输入到期、90 秒观察引用年龄失效、动作预算/失败/未知结果计数自动停止；纯 UIA 只读查询不触发主窗口让位与浮条；显式停止/召回、授权、目标/焦点/观察校验、未知结果先观察与停止确认回执保持。
- 做 / 不做：只改 Computer Use 执行、策略、状态、原生引用校验、相关测试/文档/ADR/发布碎片与任务记录；不改危险快捷键拦截清单、密码值保护、UIA 图标名称逻辑、真实桌面/客户端；不做 Git 写操作。
- Given / When / Then：Given 模型观察后等待超过原期限；When 对同一仍有效目标继续输入；Then 不返回 `input_yield_expired`，动作前仍按实时窗口/焦点/引用校验。Given 超过原动作预算、重复失败或未知结果次数；When 取得新的合法目标与观察后继续；Then 仍可执行且调用次数不触发自动停止，无自动重试/重放。Given 用户停止或召回；When 尝试新输入；Then 立即拒绝派发并保持停止确认语义。Given 只调用 `computer_snapshot` / `computer_list_windows`；Then 不最小化主窗口、不显示浮条、不让位；首次截图 (`computer_observe`) 或输入时再准备停止入口。
- 保留：会话级开启（不跨重启）、动作前目标与焦点校验、观察引用有效性、用户显式停止、停止确认回执、结果未知时不能盲目重放或猜着继续的即时安全要求、不自动重试/补偿/恢复。
- 验证：先写旧实现可失败的回归测试；运行 Desktop/Coding Agent 定向 Vitest 与原生 `test:computer-use-native`、`prepare:computer-use` 资源同步和定向静态检查；不运行 impact、全量测试、完整 `bun run check` 或真实桌面/客户端。
- 人工验收：用户重启开发客户端加载新主进程/原生 worker 后，按 `apps/desktop/docs/computer-use.md` 的实机复测场景确认观察等待、继续操作、只读查询不让位与停止接管。

## 交付

- 实际修改与验证：
  - 先红后绿：旧实现下 Desktop `execution/display` 5 项失败、Coding Agent `progress/session-extension` 8 项失败、原生 `test_executor/test_uia_snapshot` 2 项年龄期限用例失败，分别复现了 30 秒输入到期、90 秒引用失效、计数自动停止与只读查询触发让位；修复后以下定向验证通过。
  - Desktop：`bun ../../scripts/quality/run-vitest.mjs --run src/main/computer-use src/main/ipc/computer-use.test.ts`（`apps/desktop`）11 文件 56 项通过；`bun ../../scripts/quality/run-vitest.mjs --run src/main/agent-runtime/model-call-frame-contract.test.ts` 1 文件 14 项通过。
  - Coding Agent：`bun scripts/quality/run-vitest.mjs --run packages/coding-agent/src/features/computer-use/computer-use-progress.test.ts packages/coding-agent/src/features/computer-use/computer-use-session-extension.test.ts packages/coding-agent/src/features/computer-use/computer-use-contract.test.ts` 3 文件 34 项通过。
  - 原生/协议：`bun run --cwd apps/desktop prepare:computer-use` 从事实源重建并核验 335 个随包文件；`bun run --cwd apps/desktop test:computer-use-native` 68 项通过；`bun run --cwd apps/desktop verify:computer-use` 通过（不访问桌面）。
  - 静态检查：`bun run check:quick -- <本次 23 个文件>` 的 Biome 无修改；`bun run check` 中 lint、Desktop/CLI/Docs/Mobile 类型、项目索引、包边界、架构等通过，但总门禁 exit 1，剩余失败均为未修改的既有项——`project/tasks/TASK-0642-missing-usage-context.md` 分支元数据、10 个既有文件缺少声明头、`packages/coding-agent/test/compaction.test.ts:193` 的 TS4104。`node scripts/quality/check-project-indexes.mjs` 通过。
  - 核心改动：去掉 Desktop `input_yield` 计时器/目标锁定、`observedFocus` 年龄检查与只读 UIA 查询的首次状态准备；去掉原生截图/UIA 快照/键盘目标的年龄失效，保留实时状态与焦点校验；去掉 Coding Agent 的拒绝/重复失败/未知结果/动作预算计数和对应停止码/指导文案，保留显式停止、授权与 `observation_required` 即时安全门；状态浮条删除失效的过期/目标变化文案与分支。
- 评审与集成：串行主工作区实施，自审最终 diff，无独立审查。用户未授权 Git 写操作，本次未提交、未推送、未切换分支；既有改动原样保留。
- 未运行与风险：按用户限制未运行 impact、test:changed、全量测试、`verify:ui:*`、真实桌面、运行中的客户端或真实模型；完整 `bun run check` 已执行但被上述既有项阻断，不宣称通过。去掉固定计数后模型可能持续尝试，需用户通过停止入口接管；结果未知后仍要求成功 `computer_snapshot`/`computer_observe` 才再发输入，`computer_list_windows` 不算目标观察。真实桌面行为需用户重启开发客户端加载新主进程与原生 worker 后按文档实机复测。
- 发布：已写入 `.github/release-notes/fragments/v0.1.6/task-0645-computer-use-pacing.md`（当前 manifest `0.1.5` 已发布，`v0.1.6` 为开发中下一版），并修正未发布的 `computer-use-engineering-optimization.md` 旧自动停止描述；`apps/desktop/docs/computer-use.md` 与 ADR-0154 已同步。未执行发布、tag、CI 或推送。
