---
id: TASK-0632
type: task
status: done
priority: P2
owner: packages/plugins/presets/eform-craft
requirement: REQ-0032
source: user-request-2026-12-09
related_requirement: [REQ-0032]
related_plan: []
related_tasks: [TASK-0480, TASK-0122, TASK-0622, TASK-0623, TASK-0630, TASK-0631]
related_issues: []
related_bugs: []
execution: serial
branch: unassigned
worktree: unassigned（用户授权的当前 chenxvhua 主检出串行）
base_commit: 3592fdc46
read_paths: [packages/plugins/presets/eform-craft, packages/plugins/presets/eform-demo, project, .github/release-notes, apps/desktop/package.json]
write_paths: [packages/plugins/presets/eform-craft, project/tasks, project/requirements/REQ-0032-eform-craft-aimes-customdev-team.md, .github/release-notes]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-09
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# eform 空目录项目根冷启动询问合同

## 合同

- 来源与目标：REQ-0032；用户实机测试发现（2026-12-09）：Code 会话声明的项目根为空目录（非 Git 仓库）时，正式 eform 主控没有询问用户，而是自行改用父目录下远端相同的既有检出（customerdev，基线冻结在 36 天前）顶替声明项目根，导致审计平台文档与代码不可见、开发成员按 Skill 指向找不到接入事实后自建集成抽象并猜测平台表名；同期 demo 预置多次测试从未出现该问题，因其主控/工作流已明确「已配置目标仓库但目录为空 → 源码待准备，由成员准备源码，不因此要求切换项目」。本任务把 demo 的处理方式移植为正式 eform 的冷启动合同。归属 Open-Forge-only；仅改正式 eform，demo 零改动。
- 实现选择：主控 Prompt「开始与协作」补空目录判定与询问义务；Team workflow 环境预检补同一合同（优先按 project-config 远端地址克隆/拉取到声明项目根，其次用户指定其他路径/已就绪检出；不由主控亲自克隆，批准后写入任务书交责任成员；用户未选择前不派实现任务）；共享操作合同 Git 节插入「源码待准备」条目（不改用远端相同检出顶替声明项目根；被指定复用的检出先核对分支与基线并记录）；README 衔接句与验收案例新增「空目录冷启动」。不新增 SDK/宿主机制，不动权限与 API 版本。
- 做 / 不做：只改正式 eform 主控 Prompt、工作流预检段、共享合同 Git 节、README、验收案例与合同测试及记录/发布文件；不改其他成员 Prompt、领域 Skills、demo 任意文件、SDK/Schema/宿主，不修改 AIMES 业务工程，不执行真实克隆/拉取或模型调用。
- Given 声明项目根是空目录或尚未初始化 Git 且 project-config 指向 CustomDev 远端；When 主控开始环境预检；Then 判为「源码待准备」并先询问用户：优先「按 project-config 的仓库地址克隆/拉取到声明的项目根」，其次「改用用户指定的其他路径或已就绪检出」；不得未经用户选择就改用其他路径的既有检出顶替当前项目根，即使远端地址相同。
- Given 用户批准克隆/拉取；When 主控派工；Then 源码准备由责任成员在获准后执行，主控不亲自克隆；源码就绪后才继续预检与其余阶段；用户未选择前不派实现任务。
- Given 用户指定复用某个既有检出；When 成员进入该检出；Then 先核对其分支与基线状态并记录，再进入同步；不因复用跳过「同步最新 dev」合同。
- Given 远端不可达或缺克隆授权；When 成员执行源码准备；Then 报告阻塞如实说明，不冒充已同步，不冒充声明项目根已就绪。
- 验证：先改合同测试新标记在旧正文上失败（红 1/27），再实现跑 eform-craft 定向合同 27/27、包内 tsc、实际 build 及 ZIP 内三文件新合同 14 标记按文件核对；check:quick 通过；git diff --check 干净；demo 目录零改动。impact/全量/完整 root check 不主动执行。
- 人工验收：隔离授权 Code 会话以空目录项目根发起已授权表单任务，主控应先给出含克隆选项的询问而不是改用其他检出；静态合同不证明真实模型遵循。

## 交付

- `agent/agents/eform.md`：开始与协作段补空目录冷启动判定与询问义务（源码待准备、优先克隆到声明项目根、顶替禁令、成员执行）。
- `agent/workflows/studio.md`：环境预检补同合同（询问选项、不由主控亲自克隆、未选择前不派实现任务）。
- `agent/operating-contract.md`：Git 节新增第 2 条「源码待准备」，原 2–7 条顺延为 3–8；含复用检出基线核对与记录义务。
- `test/acceptance-cases.md`：新增案例 6「空目录冷启动」，原 6–21 顺延为 7–22。
- `test/manifest.test.ts`：新增合同用例（主控 Prompt 7 标记、工作流 4 标记、共享合同 4 标记、验收案例 1 标记）；红基线 1 项失败/26 项通过，实现后 27/27。
- README 操作合同段补一句衔接说明。
- 包内 `bun run check`（tsc exit 0）与 `bun run build` 通过，42 runtime files；ZIP 内 `agent/agents/eform.md`、`agent/workflows/studio.md`、`agent/operating-contract.md` 分别 6/4/4 个新标记全部存在，与源码一致。未 staging 到 Desktop。
- `check:quick` exit 0；发布碎片 task-0632 已写入 `fragments/v0.1.6` 待发批次（正文未汇编，随版本推进）；`git diff --check` 通过，demo 目录 diff/status 为空。
- 未运行 impact、全量与完整 root check；未访问真实模型/Desktop 执行实机验收、未执行真实 git clone/fetch。

## 日志

- 2026-12-09：用户实机测试发现主控越权改用既有检出顶替空目录项目根，并指认 demo 处理方式可作蓝本；授权按 demo 模式移植为正式冷启动合同，本轮完成红→绿→制品核对与记录。
- 2026-12-09 复核修正：用户指出「克隆交责任成员」在五角色中没有落点，决策改为主控在获准后亲自执行克隆/拉取、只限环境勘察与准备，需求/开发/测试/部署仍归成员（除成员明确请求）；执行主体与边界以 [TASK-0633](TASK-0633-eform-main-agent-source-prep-boundary.md) 为准，本记录的「责任成员」表述不再生效。

## 2026-12-14 收尾

验收面：以空目录为项目根发起已授权表单任务时，主控先给出含克隆选项的询问，而不是改用其他路径的相同检出顶替声明项目根。这次实跑据此关闭。

记录边界：本次以「系列整体实跑通过」为验收依据，未逐条重跑本 Task 验收面上的每个分支场景；随包文本合同只能证明指令在场且自洽，模型是否遵循由这次实跑背书。

状态变更：`verifying → done`。

本次无代码改动，未重跑定向测试（原记录结果见上）；全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan` 已于 2026-12-14 由用户在本仓执行通过。未推送、未发布。

### 实跑证据（`D://Coding//WorkSpace//Practice//xiaoai//121003`，2026-12-10 ~ 12-11）

该目录下 18 段会话覆盖 v2 正式团队从阶段 0 到阶段 8 的完整链路，三张表单（清场原始记录表 / IQC 来料检验报告 18542 AC 马达 / CT 检验记录 检1110）分别走完「需求 → 原型 → 原型部署 → 用户验收 → 硬化 → 完整路线测试 → 修复复验 → 全栈构建与执行单」。提交序列（项目仓）：`c3fd339` 清场原型 → `ea94f25` 清场硬化 → `5c1a064` 文档口径 → `fc20e45` IQC 原型 → `4f5c175` IQC 硬化（46 文件）→ `c6cee23` CT 原型；dev 合入 `04ed395` / `db09ff9` / `cc88441`。

该项目以「源码待准备」进入阶段 0（12-10 12:50 首轮会话即源码准备任务）；项目根 `121003` 由主控按配置克隆并建立私有分支，全程未见改用其他路径的既有检出顶替声明项目根。
