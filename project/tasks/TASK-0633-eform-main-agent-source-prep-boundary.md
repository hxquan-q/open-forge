---
id: TASK-0633
type: task
status: done
priority: P2
owner: packages/plugins/presets/eform-craft
requirement: REQ-0032
source: user-review-2026-12-09
related_requirement: [REQ-0032]
related_plan: []
related_tasks: [TASK-0480, TASK-0632]
related_issues: []
related_bugs: []
execution: serial
branch: unassigned
worktree: unassigned（用户授权的当前 chenxvhua 主检出串行）
base_commit: ef1b38a8f
read_paths: [packages/plugins/presets/eform-craft, project, .github/release-notes, apps/desktop/package.json]
write_paths: [packages/plugins/presets/eform-craft, project/tasks, project/requirements/REQ-0032-eform-craft-aimes-customdev-team.md, .github/release-notes]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-09
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# eform 主控环境勘察与源码准备边界

## 合同

- 来源与目标：REQ-0032；TASK-0632 交付后用户复核指出「克隆由责任成员执行」在五角色里没有落点：developer/deployer Prompt 均无 Git 远端操作，唯一管远端 Git 的是阶段 6 的主控，团队模式空目录冷启动实际无人可执行。用户决策（2026-12-09）：允许主控亲自克隆，但只限环境勘察与准备；需求、开发、测试、部署仍归成员，除成员明确请求，严禁主控自行上手抢夺成员任务。
- 实现选择：主控 Prompt、Team workflow 预检、共享操作合同 Git 第 2 条、README、验收案例 6 统一改为「由主控在获准后亲自执行克隆/拉取，只做到源码就绪，不接手需求、开发、测试、部署等成员工作」；合同测试断言由「由责任成员执行 / 不由主控亲自克隆」替换为「由主控在获准后亲自执行 + 不接手成员工作」，并先在旧正文失败（红 1/27）。
- 做 / 不做：只改正式 eform 主控 Prompt、workflow 预检段、共享合同 Git 节、README、验收案例、合同测试与记录/发布碎片；不改成员 Prompt、领域 Skills、demo 任意文件、SDK/Schema/宿主，不执行真实克隆或模型调用。
- Given 声明项目根为空目录或尚未初始化 Git 且用户批准克隆；When 主控执行源码准备；Then 由主控亲自执行并核对远端地址、分支与基线，做到源码就绪即止，不冒充已同步。
- Given 源码已就绪；When 进入需求、开发、测试或部署阶段；Then 交对应成员执行；主控不自行接手，除成员明确请求或主控 Prompt 已登记的三种接手条件成立。
- Given 空目录但用户尚未选择处理方式；When 主控预检；Then 不派实现任务，也不改用其他路径的远端相同检出顶替声明项目根。

## 改动

- `agent/agents/eform.md`：空目录段改为环境勘察与源码准备（克隆/拉取）由主控在获准后亲自执行，只到源码就绪，不接手成员工作。
- `agent/operating-contract.md`：Git 第 2 条同步执行主体与边界，补克隆后核对远端/分支/基线。
- `agent/workflows/studio.md`：环境预检段同步，删去「交责任成员」表述。
- `README.md`、`test/acceptance-cases.md`（案例 6，并修正案例 7 的多余空格）：同步口径。
- `test/manifest.test.ts`：合同测试断言更新为先红后绿。
- `project/requirements/REQ-0032-eform-craft-aimes-customdev-team.md`：主控职责与 Given/When/Then 同步。
- `.github/release-notes/fragments/v0.1.6/task-0632-eform-empty-project-root-cold-start.md`：按最终行为改写（同属未发布的 v0.1.6，不另起重复条目）。

## 验证

- 定向合同测试：先红（1/27 失败）→ 实现后 27/27 通过。
- 包内 `bunx tsc --noEmit` 通过；`bun run check:quick -- <改动文件>` 通过；`git diff --check` 干净。
- impact/全量/完整 root check 不主动执行；真实团队在空目录下是否按新口径询问并由主控克隆，仍需实机验收。

## 记录

- 2026-12-09：用户复核 TASK-0632 后决策「允许主控克隆，但只限环境勘察与准备，其余严禁自行上手」，本轮按该口径完成红→绿与记录更新。

## 2026-12-14 收尾

验收面：空目录或未初始化 Git 且用户批准克隆时，由主控在获准后亲自执行源码准备并核对远端地址/分支/基线，做到源码就绪即止、不冒充已同步，需求/开发/测试/部署仍交对应成员。这次实跑据此关闭。

记录边界：本次以「系列整体实跑通过」为验收依据，未逐条重跑本 Task 验收面上的每个分支场景；随包文本合同只能证明指令在场且自洽，模型是否遵循由这次实跑背书。

状态变更：`verifying → done`。

本次无代码改动，未重跑定向测试（原记录结果见上）；全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan` 已于 2026-12-14 由用户在本仓执行通过。未推送、未发布。

### 实跑证据（`D://Coding//WorkSpace//Practice//xiaoai//121003`，2026-12-10 ~ 12-11）

该目录下 18 段会话覆盖 v2 正式团队从阶段 0 到阶段 8 的完整链路，三张表单（清场原始记录表 / IQC 来料检验报告 18542 AC 马达 / CT 检验记录 检1110）分别走完「需求 → 原型 → 原型部署 → 用户验收 → 硬化 → 完整路线测试 → 修复复验 → 全栈构建与执行单」。提交序列（项目仓）：`c3fd339` 清场原型 → `ea94f25` 清场硬化 → `5c1a064` 文档口径 → `fc20e45` IQC 原型 → `4f5c175` IQC 硬化（46 文件）→ `c6cee23` CT 原型；dev 合入 `04ed395` / `db09ff9` / `cc88441`。

源码准备由主控在获准后亲自执行（建 `121003` 私有分支、核对远端与基线），随后需求/开发/测试/部署各自归位；阶段记录中未出现主控接手成员工作，也未出现「源码已就绪即冒充已同步」的表述。
