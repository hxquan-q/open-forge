---
id: TASK-0631
type: task
status: done
priority: P2
owner: packages/plugins/presets/eform-craft
requirement: REQ-0032
source: user-request-2026-12-09
related_requirement: [REQ-0032]
related_plan: []
related_tasks: [TASK-0480, TASK-0623, TASK-0624, TASK-0625, TASK-0626, TASK-0627, TASK-0630]
related_issues: []
related_bugs: []
execution: serial
branch: unassigned
worktree: unassigned（用户授权的当前 chenxvhua 主检出串行）
base_commit: 57e01b6d5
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

# eform 电子签 Skill 固化统一样板合同

## 合同

- 来源与目标：REQ-0032；用户确认 AIMES 平台无平台级电子签模块，各表单自行处理，因此不对接平台（区别于 TASK-0630 的审计整编），而是把电子签的表现形式与功能逻辑固化为统一样板，所有表单照此实现，不再逐单重新设计。仅固化正式 eform，demo 不动。归属 Open-Forge-only。
- 用户拍板的样板（2026-12-09）：①表现形式统一为手写签名板，签名附签署人与时间；②signature 字段与表单内人员/用户类型字段配对，签署主体是该字段所选人员（不必然是当前登录人），签署时弹窗核对该用户的账号密码且服务端校验，通过才落签；③配对人员字段值变更时对应签名立即清空，由新人员重新签署，其他内容修改不清空不锁单；④签名属业务确认，不承诺法律效力/合规签署/不可抵赖。
- 实现选择：保持 Skill 名、目录、双条件触发门与负向边界不变，把「实现前确认清单」收敛为「需求只确认配对字段、签署时机、多签并存」三件事，正文改为样板合同；密码不存储不写日志不进卡面、不代签（无密码不降级为免密）、核验与清空一律服务端执行、错误密码不落签；签署相关操作按 TASK-0630 的审计平台合同上报；旧 esign 演示协议排除保留。不新增 SDK/宿主机制，密码核验映射留实现阶段按项目登录能力核实。
- 做 / 不做：只改正式 eform 电子签 Skill 正文、README Skill 表行、requirements.md 衔接句、合同测试标记与记录/发布文件；不改其他 Skills、demo 任意文件、SDK/Schema/权限/API 版本，不修改 AIMES 业务工程，不执行真实签名/模型调用。
- Given 表单需求含 signature 且明确要求电子签；When 需求/开发处理；Then 按样板实现：手写签名板 + 配对用户账号密码服务端核验 + 值变清空重签；需求阶段不重新设计交互，开发不偏离样板自创方案。
- Given 平台无签名服务；When 实现签名图片存储与密码校验；Then 按项目既有文件/资源与登录认证能力核实映射，未经核实保持待验证，不虚构能力；前端状态不作为签名有效性依据。
- 验证：先改合同测试新标记在旧 Skill 上失败（红 1/25），再实现跑 eform-craft 定向合同 26/26、包内 tsc、实际 build 及 ZIP 内新合同 7 标记核对；check:quick 通过；git diff --check 干净。impact/全量/完整 root check 不主动执行。
- 人工验收：隔离授权会话给含电子签的表单任务，核对实现走样板三要素且无免密/代签/前端校验替代；静态合同不证明真实模型遵循。

## 交付

- 重写 `agent/skills/electronic-signature-field-implementation/SKILL.md`：进入条件保留双条件门，正文分「统一样板」（表现形式/身份核对/失效与重签/服务端约束四节）与「实施和验证」；需求确认收敛为配对字段、时机、多签三问。
- README Skill 映射表行更新为样板摘要；requirements.md 电子签条目补「按固化样板执行，需求阶段只确认配对/时机/多签」。
- 合同测试：电子签断言组从 7 个旧标记换 15 个新标记（配对、签名板、账号密码、服务端校验、不存储不写日志、不代签、立即清空、重新签署、不承诺法律效力等）；失败基线旧 Skill 1 项失败/25 项通过，实现后 26/26。
- 包内 `bun run check`（tsc）与 `bun run build` 通过，42 runtime files；ZIP 内电子签 SKILL 与源码一致、7 个样板标记在制品正文存在。未 staging 到 Desktop。
- `check:quick` exit 0；发布碎片 task-0631 已写入 `fragments/v0.1.6` 待发批次（正文未汇编，随版本推进）；`git diff --check` 通过，demo 零改动，不触碰他人工作。
- 未运行 impact、全量与完整 root check；未访问真实模型/Desktop/AIMES 服务器，不执行真实签名核验。保持 verifying 等待实机验收。

## 日志

- 2026-12-09：用户确认平台无签名模块，拍板四项样板决策（手写板/配对核验/值变清空/仅正式团队），本轮固化为合同正文。

## 2026-12-14 收尾

验收面：含电子签的表单任务必须走样板三要素（手写签名板 + 配对用户账号服务端核验 + 值变清空重签），不得以免密、代签或前端校验替代服务端核验。这次实跑据此关闭。

记录边界：本次以「系列整体实跑通过」为验收依据，未逐条重跑本 Task 验收面上的每个分支场景；随包文本合同只能证明指令在场且自洽，模型是否遵循由这次实跑背书。

状态变更：`verifying → done`。

本次无代码改动，未重跑定向测试（原记录结果见上）；全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan` 已于 2026-12-14 由用户在本仓执行通过。未推送、未发布。

### 实跑证据（`D://Coding//WorkSpace//Practice//xiaoai//121003`，2026-12-10 ~ 12-11）

该目录下 18 段会话覆盖 v2 正式团队从阶段 0 到阶段 8 的完整链路，三张表单（清场原始记录表 / IQC 来料检验报告 18542 AC 马达 / CT 检验记录 检1110）分别走完「需求 → 原型 → 原型部署 → 用户验收 → 硬化 → 完整路线测试 → 修复复验 → 全栈构建与执行单」。提交序列（项目仓）：`c3fd339` 清场原型 → `ea94f25` 清场硬化 → `5c1a064` 文档口径 → `fc20e45` IQC 原型 → `4f5c175` IQC 硬化（46 文件）→ `c6cee23` CT 原型；dev 合入 `04ed395` / `db09ff9` / `cc88441`。

`4f5c175` 含 MRB 五部门电子签（`signatureId`/`signatureImage`/`signedBy`/`signedAt`/`verify`/`signVersion`），8 张表中含 MRB 签名行；签署密码走 `t_sys_user.password` BCrypt 服务端校验（用户显式授权、不存不记日志）；R10–R15 复验无回归，签署与清签并入审计「修改」。
