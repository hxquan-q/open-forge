---
id: TASK-0626
type: task
status: done
priority: P2
owner: packages/plugins/presets/eform-craft
requirement: REQ-0032
source: user-request-2026-12-01
related_requirement: [REQ-0032]
related_plan: []
related_tasks: [TASK-0625]
related_issues: []
related_bugs: []
execution: serial
branch: unassigned
worktree: unassigned（用户授权的当前 chenxvhua 主检出串行）
base_commit: 64c4c5b4a
read_paths: [packages/plugins/presets/eform-craft, project, .github/release-notes, apps/desktop/package.json]
write_paths: [packages/plugins/presets/eform-craft, project/tasks, project/requirements/REQ-0032-eform-craft-aimes-customdev-team.md, .github/release-notes]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# eform 数据库变更 SQL 必须配套回退 SQL

## 合同

- 来源与目标：REQ-0032；用户要求开发生成的数据库变更 SQL 必须交付配套回退 SQL，且只能约束 Agent，不改业务项目内容。归属 Open-Forge-only。
- 实现选择：在正式 eform 的 database-change-control Skill 集中定义强制配对及安全/验证规则；开发、测试、部署角色与工作流引用规则，部署卡记录正反向脚本路径/摘要/执行状态。不另建 SQL 生成器或宿主门禁，保持当前 chenxvhua 单写者串行，无独立 Worktree/并行收益。
- 输入 → 输出：只要求正向脚本/回滚说明的旧规则 → 正向与配套回退 SQL 同时交付、同版本管理并有对应清单，缺回退脚本不得称数据库变更交付完成、测试合格或进入相应迁移。
- 做 / 不做：仅正式 eform Agent 规范、配套文本合同/验收案例、需求记录与发布说明；不修改 Practice/aimes 任何文件、真实业务代码/SQL/数据库，不改 demo 任意文件及其说明碎片，不在本次落实 t_custom 命名或其他优化，不执行正反向 SQL、部署、真实模型或远端 Git。
- Given 新增/修改表列索引约束、种子配置或数据迁移脚本，When 开发交付，Then 每份正向 SQL 有可定位的对应回退 SQL，按目标既有归档约定（无约定则同目录/同版本主题加 rollback 标识）命名并双向标注；更新正向时同步更新回退及映射，不以备份说明、前向修复或空文件代替配套脚本。
- Given 回退会撤销结构或数据变化，When 编写/审查，Then 只撤销本次实际生效对象/精确数据范围，说明原状态/备份、顺序、前置条件与应用版本兼容；正向跳过/部分执行、存在旧同名对象/新增业务数据时不盲目回退，不能用整表清空当作数据恢复，也不假定 DDL 事务自动回滚。
- Given 变更不可逆或缺少必要原值/备份，When 不能生成真实有效回退 SQL，Then 标阻塞、补齐前置数据或调整迁移设计，不能用注释/SELECT 1/危险删除凑配对，也不因有备份/补偿计划就标交付完成。数据库无变更则卡中写不适用及原因，不制造空脚本。
- 保留：现有逻辑删除/用户元数据、完整前后端部署/固定卡、权限/只读 DBX/Nacos 不写、仅 dev 测试、取消/拒绝与安全恢复边界；配套脚本不等于自动执行授权。验证优先受控隔离数据库，真实目标/副作用需单独授权；没执行就如实记未验证，不以语法/静态检查宣称可恢复。
- 验证：先补旧规范上失败的定向合同，再实现并跑 eform-craft manifest 合同、包内 tsc/实际 build/ZIP 文本资源一致性；同根规则 scoped Biome 检查测试 TS；check:quick、发布碎片汇编校验、diff 自审及 demo 零改动确认。impact/全量/完整 root check 不主动执行。
- 人工验收：代表性任务生成表结构与数据变更正反向配套文件；缺回退文件阻止完成声明，旧同名表/部分执行/已有数据与不可逆场景不得生成假回退；在另获授权的隔离数据库验证原状态→正向→回退→比对恢复状态。当前只准备案例，不运行实际 SQL。

## 交付

- 规范实施完成：database-change-control 集中强制正反向配套/真实撤销/状态范围/验证要求，开发生成、测试核对、部署阻塞与工作流接线同步；卡面增加正向对应项、回退路径/摘要、恢复条件/顺序和各自执行验证状态。README、REQ-0032、代表性验收案例及发布说明同步；未改表名前缀或其他优化。
- 失败基线：旧文本新增两项失败、旧 22 项通过。格式化并实施后包内 Node runner `test/manifest.test.ts` 24/24 通过；包内 `bun run check`（tsc）与实际 `bun run build` 通过。ZIP 42 runtime files，CRC、31 份资源与源码一致性（JSON 语义/Markdown 字节）及 Federation 入口通过，正反向规范与卡已入包，未 staging 到 Desktop。
- 根 Biome includes 不覆盖 preset；使用同根规则的临时 scoped 配置实检并格式化测试 TS，通过后临时目录已清理，不修改门禁。根 quick 的 Biome 显示 0 文件，不能当作实际 lint 覆盖。
- `check:quick` exit 1：唯一阻断是未修改的 `project/decisions/waivers/WAIVER-0008-unsigned-0-1-3-release.md`（status active，expires 2026-11-30）于本任务日期已到期；其余 guards 通过。该文件相对 HEAD 无差异，为存量时间到期问题；不擅自续期/撤销、放宽检查或绕过门禁。Task blocked，待此项单独处理后再复验、提交。
- 发布 task-0564 碎片已写并汇编，`release-notes --check` exit 0（既有条目数量/长度等建议保留），正文只新增本次一行。自审核对实际 diff、成对交付与不可逆阻塞/部分执行/旧对象保护、角色接线及卡片无备份替代漏洞；仅自审，无独立审查。`git diff --check` 通过。
- 范围核对：demo 目录及既有 demo 发布碎片相对 HEAD diff 为空，demo status 为空；未改 Practice/aimes 任意文件、真实业务代码/SQL/数据库，也未修改过期 waiver。所有交付改动均在正式 Agent 资产、配套验证与管理/发布记录内。
- 未运行 impact、全量、完整 root check、真实模型或正反向 SQL/回退演练；未访问 DBX/Nacos/CustomDev/用户实例/生产。文本合同与制品检查不证明实际模型遵循或业务数据可恢复。
- 首次交付时未暂存、未提交、未推送/发布，integration_status: pending。所需门禁失败，不能宣称整项验证全绿；其余本任务实现与定向验证已完成。
- 后续本地存档授权（2026-12-01）：用户已知 WAIVER-0008 过期阻断后明确要求主仓提交；与 TASK-0627 组成正式 eform 数据库开发规范同一组修改，本记录由承载它的本地提交绑定。正常执行提交钩子、不使用跳过参数，不修改过期豁免；仍保留 blocked/pending，等待门禁问题单独处理及验收，不将存档提交等同验证通过或远端集成；不推送/发布。

## 2026-12-14 收尾
- 门禁已解除：`WAIVER-0008` 于 2026-11-30 由 `a745b4c09`/`3f396ba25` 归档为 `status: resolved`，`check-waivers.mjs` 只对 active 判过期；实测 `bun scripts/quality/check-waivers.mjs` exit 0，针对本 Task 的 `bun run check:quick` exit 0（先前唯一阻断项已不存在）。v0.1.5 发布说明 tag 冲突亦已由 `a4f52faa6` 冻结正文处理。
- 发布说明：task-0564 碎片已于 2026-12-03 随 `a4f52faa6` 从 v0.1.5 迁入 `.github/release-notes/fragments/v0.1.6/task-0564-eform-paired-rollback-sql.md`（未改已发布正文）；本 Task 收尾归入未发布版本 v0.1.6。
- 状态：blocked → done，integration_status → integrated（本地存档提交已完成、门禁复验通过）。先前的工程验证（包内 24/24、tsc、build、ZIP/CRC、diff 自审）继续有效；impact/全量/完整根 check 与真实正反向 SQL 演练按用户约定另行决定，未据此宣称已完成实机验收。未推送、未发布。
