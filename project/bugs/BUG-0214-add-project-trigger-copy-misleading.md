---
id: BUG-0214
type: bug
status: done
priority: P3
owner: apps/desktop
related_tasks: [TASK-0565]
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# 项目侧栏入口“新建项目”文案误导

## 用户流程

- Given：用户想从远程主机、Git 或本地路径添加已有项目。
- When：查看项目侧栏的添加入口按钮。
- Then：入口文案应表达“添加项目”的完整能力，而不是只表达“新建项目”。

## 实际行为

侧栏触发按钮使用 `actions.newProject`，中文显示“新建项目”；但点击后的菜单同时包含新建、打开、导入、远程主机等入口。上游 `openvetta/open-vetta` 已在 `be5c6ed87` 修正同类误导。

## 期望行为

触发按钮使用“添加项目 / Add Project”；菜单内真正的“新建项目”条目仍保留原文案。

## 环境与失败证据

- 当前 `xquan`：`AddProjectMenuTrigger.tsx` 传入 `t("actions.newProject")`。
- 测试命名与注释已将菜单称为“添加项目”，实现与心智模型不一致。

## 最小复现

1. 打开 Desktop 项目侧栏。
2. 查看项目区添加入口 tooltip/导航项文案。
3. 文案为“新建项目”，但菜单提供多种添加方式。

## 影响

寻找远程/Git/打开已有项目入口的用户可能误判该按钮只用于创建新项目，降低入口可发现性。

## 根因证据

入口按钮复用了菜单项“新建项目”的语义 key，而不是独立的“添加项目”入口 key。

## 回归测试

新增组件接线测试断言触发按钮使用 `actions.addProject`；catalog 提供中英文文案。

## 修复与验证

- 修复：触发按钮改用独立 `actions.addProject` 文案 key。
- 测试：新增真实 i18n/默认图标触发器测试 2/2；`test:impact` desktop 6901/6901。
- 检查：完整 `bun run check` 通过。
- 未运行及原因：实机 UI 未获当前任务授权。

## 2026-12-14 收尾
- 静态审视：本 Bug 的定向测试、impact 与完整 `bun run check` 通过证据已在修复记录中齐备，验证边界仅为范围外已知限制（非待人工验收），据此收尾。
- 状态：verifying → done，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
