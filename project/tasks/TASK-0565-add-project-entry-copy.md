---
id: TASK-0565
type: task
status: done
priority: P3
owner: apps/desktop
source: upstream-uiux; BUG-0214
related_bugs: [BUG-0214]
execution: parallel
branch: task/TASK-0565-add-project-copy
worktree: ../open-forge-wt/task-0565-add-project-copy
base_commit: 5486572a5
read_paths:
  - apps/desktop/src/renderer/domains/project/components/sidebar/add-project/AddProjectMenuTrigger.tsx
  - apps/desktop/src/shared/i18n/locales/zh/project.json
  - apps/desktop/src/shared/i18n/locales/en/project.json
write_paths:
  - apps/desktop/src/renderer/domains/project/components/sidebar/add-project/AddProjectMenuTrigger.tsx
  - apps/desktop/src/renderer/domains/project/components/sidebar/add-project/AddProjectMenuTrigger.test.tsx
  - apps/desktop/src/shared/i18n/locales/zh/project.json
  - apps/desktop/src/shared/i18n/locales/en/project.json
  - project/bugs/BUG-0214-add-project-trigger-copy-misleading.md
  - project/tasks/TASK-0565-add-project-entry-copy.md
  - project/bugs/README.md
  - project/tasks/README.md
  - .github/release-notes/fragments/v0.1.6/
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391, TASK-0548, TASK-0556, TASK-0557, TASK-0558, TASK-0559, TASK-0561, TASK-0563 ]
integration_status: integrated
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# 项目侧栏添加入口文案修正

## 合同

- 来源与目标：参考上游 `openvetta/open-vetta` `be5c6ed87`，修复 BUG-0214；让入口按钮表达完整“添加项目”能力。
- 输入 → 输出：`actions.newProject` 触发按钮 → `actions.addProject` 触发按钮；菜单内“新建项目”条目不变。
- 做 / 不做：只改触发器文案 key、catalog 与接线测试；不改菜单结构、空态布局或项目创建流程。
- Given / When / Then：Given 中文界面；When 查看侧栏添加入口；Then 文案为“添加项目”，菜单第一项仍为“新建项目”。
- 保留：新建、打开、导入、远程入口行为不变。
- 验证：新增接线测试；运行定向测试、`test:impact` 与完整 `bun run check`。
- 人工验收：实机查看 tooltip/导航项；实机验证未获授权，不作为工程完成条件。

## 交付

- 实际修改与验证：触发按钮改用 `actions.addProject`，zh/en catalog 补“添加项目/Add Project”，菜单项 `actions.newProject` 不变；新增接线测试。已运行：定向 2/2（真实中英文默认图标触发器）、`bun run test:impact -- <changed files>` 通过（desktop 6901/6901）、完整 `bun run check` 首次因登记未知 TASK-0564 失败；修正并补声明头后完整 `bun run check` 通过。
- 评审与集成：已自审 diff，未改菜单结构和创建流程；待 PR/CI 复核。集成顺序：本任务基于 TASK-0563 后的 xquan；与其他仅任务/缺陷焦点表重叠的登记任务按先到先合，焦点表冲突按双方行并集保留，不覆盖彼此记录。
- 未运行与风险：未运行实机 `verify:ui:*`。
- 发布：未授权发布；用户可见文案变化写入 v0.1.6 fragment，待下一开发版本汇编。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、impact 与完整 `bun run check` 通过证据已在交付记录中齐备，验证边界仅为范围外已知限制（非待人工验收），据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
