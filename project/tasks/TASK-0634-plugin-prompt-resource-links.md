---
id: TASK-0634
type: task
status: done
priority: P1
owner: apps/desktop
requirement:
source: user-request
related_requirement: []
related_plan: []
related_tasks: []
related_issues: []
related_bugs: [BUG-0228]
execution: serial
branch: unassigned
worktree: unassigned（用户授权的当前 chenxvhua 主检出串行）
base_commit: 1ddf3ddad
read_paths: [apps/desktop/src/main/agent-teams, packages/plugins/plugin-sdk/src/manifest.ts, packages/plugins/presets]
write_paths: [apps/desktop/src/main/agent-teams, project/bugs, project/tasks, .github/release-notes]
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-09
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# 插件正文的相对链接在装配期落地为可读绝对路径

## 合同

- 来源与目标：BUG-0228。插件团队主控按提示词里的 `](../operating-contract.md)` 去读合同时，宿主从未给过解析基准，只能全盘搜索并失败。本次要在装配期把插件声明的正文里指向本插件文件的相对链接落到绝对路径，并给出资源根。
- 输入 → 输出：`InstalledPlugin.rootPath` + 正文文件（`systemPromptPath` / `workflowPath` / `instructionsPath`）→ 装配后的 `blueprint.systemPrompt`、团队 `workflow`、成员 `instructions`，其中可解析的相对链接为绝对路径（正斜杠），末尾附资源根说明。
- 做 / 不做：只改 `apps/desktop/src/main/agent-teams/`。不改插件清单 schema，不改 `packages/plugins/presets/**` 的内容，不把合同正文复制进提示词（禁止第二个事实源），不动内核域 `src/renderer/domains/conversation`，不碰插件加载/签名/完整性逻辑。
- Given 插件正文里写着指向本插件内已存在文件的相对链接；When 宿主装配预设；Then 该链接被改写为绝对路径，并在文本末尾带「本插件资源根」说明。
- Given 目标文件不存在、越界、是外部链接或锚点，或写在围栏代码块/行内代码里；When 装配；Then 原文保持不动，不生成指向不存在文件的路径。
- Given team workflow 与 member instructions 里都有相对链接；When 装配；Then 两条注入路径都改写（队长走 workflow，成员走 instructions）。
- Given 插件没有 `rootPath`，或源文件读不出来（测试替身）；When 装配；Then 不抛错、不改写、不加说明。
- 保留：`safeResolve` 的越界语义、装配失败的既有兜底、预设同步的幂等（同样输入不推进 `revision`）。
- 验证：定向 vitest、改动文件 `check:quick`、desktop 增量类型检查、收尾完整 `bun run check`。
- 人工验收（用户执行）：dev 重启后进空目录会话，主控应在预检阶段直接 Read 到 `operating-contract.md`，不再全盘搜索。

## 改动

- `plugin-agent-presets.ts`：新增 `applyPluginResourceLinks` 与配套的链接改写、目标解析、资源根说明；在 agent systemPrompt、team workflow、member instructions 三处装配后调用。改写按行进行，围栏代码块与行内代码整段跳过；含空格/括号的路径用尖括号包住（插件根可能落在 `Program Files` 下）。
- `plugin-agent-preset-reconcile.ts`：注释说明这两份文本携带随插件目录变化的绝对路径，必须每轮从预设重算而非沿用旧值，防止后来者「优化」成缓存。
- `plugin-agent-presets.test.ts`：新增一组失败用例（临时插件目录 + 真实文件）与一条随包 eform-craft 清单的守卫。

## 交付

- 实际修改与验证：先红（2/27 失败，正是改写用例）→ 后绿（28/28）；`src/main/agent-teams` 全目录 38 文件 344 用例通过；改动文件 `check:quick` 通过；`apps/desktop` 增量类型检查通过。
- 持久化与刷新结论：blueprint 不落盘，随插件变更与每次启动由 `refreshPluginAgentPresets` 重建；团队的 `workflow`/`instructions` 会随团队文档落盘，但每次读取与插件变更都经 `reconcilePluginAgentPresets` 从当前预设重算，`sameTeam` 比对后整份覆盖，所以升级换目录（已安装插件在 `versions/<版本>` 下）不会残留旧绝对路径。
- 界面影响：`AgentProfileEditor` 以只读继承值展示 `blueprint.systemPrompt`，绝对路径可见且同一安装下稳定，长度只多一行说明，不破坏展示。
- 未运行与风险：未跑 impact/全量/`verify:ui`（用户要求按需）；真实团队行为待实机验收。内联字面量（无源文件）不做改写也不加说明——markdown 相对链接在没有源文件时没有语义基准，当前随包预设的正文都走文件。

## 2026-12-14 收尾

人工验收面（dev 重启后进空目录会话，主控应直接 Read 到 `operating-contract.md`、不再全盘搜索）由用户指定的实跑记录满足：`D://Coding//WorkSpace//Practice//xiaoai//121003` 的 18 段会话里，两段团队主控各自用**绝对路径** `D:/Coding/vetta/open-forge/packages/plugins/presets/eform-craft/agent/operating-contract.md` 发起 `read`，且全部会话中不存在以该文件为目标的递归/按名检索调用。

对应本 Task 的三条注入路径（队长 `workflow`、成员 `instructions`、agent `systemPrompt`）在实跑中未出现「拿不到合同正文」的表现：主控在阶段 0 源码准备与阶段 5 澄清两处都按合同口径行事（逐步授权、不自行扩权）。未经实跑覆盖的分支：`rootPath` 缺失、目标越界、围栏代码块内示例——仍由 `plugin-agent-presets.test.ts` 的 28/28 覆盖。

状态 `verifying → done`（`integration_status` 原为 `integrated`）。本次无代码改动，未重跑定向测试（原记录结果见上）；全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan` 已于 2026-12-14 由用户在本仓执行通过。未推送、未发布。
