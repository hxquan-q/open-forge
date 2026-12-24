---
id: TASK-0627
type: task
status: done
priority: P2
owner: packages/plugins/presets/eform-craft
requirement: REQ-0032
source: user-request-2026-12-01
related_requirement: [REQ-0032]
related_plan: []
related_tasks: [TASK-0626]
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

# eform 新增二开表与列统一 t_custom_ 前缀

## 合同

- 来源与目标：用户明确所有二开表/列必须以 t_custom_ 开头，现有项目/表列保留，只修改正式 eform Agent 规范。归属 Open-Forge-only；t_dcp_ 是另一模块的特定前缀，不能泛化为二开命名合同。
- 现场：主检出 chenxvhua 的 TASK-0626 SQL 回退规范改动未提交，quick 被未修改的 WAIVER-0008 到期阻断。本任务保留并串行追加命名规范，不回退/覆盖上一项、不擅自处理 waiver，不因共享文件改动宣称上一项已提交。
- 实现选择：在既有 database-change-control Skill 集中维护新增表/列前缀与存量豁免；用户归属字段命名仍在其唯一 Skill、逻辑删除仍在数据库 Skill，其他入口只引用，配套 ORM/组织隔离/fieldName 规则消除矛盾。不新增类型体系、运行时代码或机械迁移脚本。
- 输入 → 输出：新表/列无统一前缀、公共字段沿用旧物理名 → 新建二开表和新增列（包括主键、组织、时间、归属、逻辑删除公共列）都加 t_custom_；已有表/列按实际名称保留，不为前缀重命名、复制同义列或批量迁移。已有表新增二开列仍用前缀。
- Given 新建二开表，When Agent 设计 SQL/Entity，Then 表/业务列/公共列均按前缀命名，主键/逻辑删除/组织/用户归属的类型和可信赋值/权限语义保持；Java 属性/DTO/API/显示标签不自动加前缀，按显式或经核实映射对应物理列。
- Given 旧表旧列或引用其他服务已有对象，When 二开需求处理，Then 继续使用真实已有名字，不把旧表的 id/org_id 等改名，也不把 t_sys_user.id 等引用目标臆改；不因同义字段缺前缀重复添加，继续遵守跨服务边界。
- Given 模板按旧 org_id/属性名自动映射，When 新列改为前缀名，Then Agent 核实主键映射、组织注册/过滤/填充/更新守卫、逻辑删除和 Mapper/API 路径，不能宣称原默认机制自动适配；只在获准新增二开范围内适配与验证，能力不支持上报，不靠删前缀或手写绕过权限过滤。
- 做 / 不做：正式 Agent Skill/开发测试入口、必要工作流/README/需求、合同/验收案例与发布说明；不修改 Practice/aimes 或工作区新克隆 aimes 的任何文件、不修改真实业务代码/SQL/数据库、不动 demo 或其发布碎片、不改宿主/SDK/依赖、不处理过期 waiver。
- 验证：先补新规范失败合同再改文案；包内 manifest 合同和 tsc、实际 preset build/ZIP资源一致性，同根规则 scoped Biome 检查测试 TS、check:quick 与发布汇编/校验；diff 自审和 demo 零差异。若 waiver 仍阻断，记录 blocked/未提交而不绕过；不主动运行 impact/全量/完整 root check 或真实模型/数据库。
- 人工验收：隔离授权任务覆盖新表全部列前缀、旧表加新列、保留旧字段、实体业务属性到前缀列显式映射、组织隔离和逻辑删除有效、外部引用目标原名保留；本轮仅准备案例，不运行真实任务或 SQL。

## 交付

- 已在 database-change-control 集中加入新建表/新增列 t_custom_ 命名和已有对象保留规则，公共列不豁免；用户元数据、逻辑删除、组织隔离和 ORM/fieldName 同步区分新增映射与旧默认观察，引用目标不改。开发/测试/工作流、README、REQ-0032、验收案例与发布说明同步，未增运行时代码/实际迁移。
- 旧文本新增两项合同失败、旧 24 项通过；实现/格式化后 `test/manifest.test.ts` 26/26 通过，仍覆盖 TASK-0626 回退 SQL 规范。包内 `bun run check`（tsc）与实际 build 通过；ZIP 42 runtime files，CRC/31 份资源源码一致性（JSON 语义、Markdown 字节）及 Federation 入口通过。
- 根 Biome 不覆盖 preset，使用同根规则临时 scoped 配置实检测试 TS 并格式化，通过后目录已清理；根 quick 的 0 文件不能当 lint 证据。`check:quick` exit 1，唯一阻断仍是未修改的 WAIVER-0008（expires 2026-11-30）；其余 guards 通过，不续期/撤销/绕过，Task blocked。
- task-0565 发布碎片已写并汇编 v0.1.5，release-notes --check exit 0（既有条目数量/长度建议保留）；TASK-0626 条目及既有正文保留。自审核对命名作用域、公共列/ORM/权限/旧对象兼容，未独立评审，不宣称模型或目标工程已支持。
- 范围/整洁核对：demo 目录与原 demo 发布碎片、过期 waiver 相对 HEAD diff 为空，demo status 为空；工作区新克隆 aimes status 干净（schema...origin/schema）；本轮未对 Practice/aimes、新克隆、业务 SQL/代码/数据库作任何写操作。保留 TASK-0626 的未提交修改，git diff --check 通过。
- 未运行 impact/全量/完整 root check、真实模型/数据库/应用/部署或迁移；文本与制品核对不证明实际业务映射行为。首次交付时未暂存/提交/推送/发布或 staging 到 Desktop，integration_status pending，待存量门禁单独处理后复验收尾。
- 后续本地存档授权（2026-12-01）：用户在已告知存量门禁阻断的情况下明确要求主仓本地提交；与 TASK-0626 的正式 eform 数据库规范一并存档，由承载本记录的提交绑定。正常执行提交钩子、不跳过、不改过期豁免，blocked/pending 不变，仍需后续门禁复验及实际验收；本地存档不表示已验证全绿、已远端集成或发布，不推送。

## 2026-12-14 收尾
- 门禁已解除：`WAIVER-0008` 已由 2026-11-30 的归档提交改为 `status: resolved`；`check-waivers.mjs` 只对 active 判过期，实测 exit 0，针对本 Task 的 `bun run check:quick` exit 0（先前唯一阻断项已不存在）。
- 发布说明：task-0565 碎片已于 2026-12-03 随 `a4f52faa6` 从 v0.1.5 迁入 `.github/release-notes/fragments/v0.1.6/task-0565-eform-custom-table-column-prefix.md`（未改已发布正文）；本 Task 收尾归入未发布版本 v0.1.6。
- 状态：blocked → done，integration_status → integrated（本地存档提交已完成、门禁复验通过）。先前的工程验证（包内 26/26、tsc、build、ZIP/CRC、自审）继续有效；impact/全量/完整根 check 与真实数据库/模型验收按用户约定另行决定，未据此宣称已完成实机验收。未推送、未发布。
