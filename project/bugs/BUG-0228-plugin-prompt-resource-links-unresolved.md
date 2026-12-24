---
id: BUG-0228
type: bug
status: done
priority: P1
owner: apps/desktop
source: user-request
related_requirement: []
related_plan: []
related_tasks: [TASK-0634]
related_issues: []
related_bugs: []
created: 2026-12-09
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# 插件团队主控拿不到本插件内的文档：提示词里的相对链接没有解析基准

## 用户流程

- Given：用户选中 eform-craft 团队，会话绑定的项目根是空目录（`D:\Coding\WorkSpace\Practice\xiaoai\eform`）。
- When：主控判完「源码待准备」、获准克隆并核对远端分支后，按自己的提示词去读共享操作合同。
- Then：它应当直接读到插件内的 `agent/operating-contract.md`（Git 逐步授权、Nacos/DBX/凭据边界、测试部署安全都在里面），再进入需求阶段。

## 实际行为

主控的提示词里写的是 `[共享操作合同](../operating-contract.md)`，装配后原样保留，且没有任何信息告诉它插件装在哪。于是它按文件名在自己的用户目录里全盘搜索：

```powershell
Get-ChildItem -Recurse -Filter "operating-contract.md" C:\Users\<user>\.openforge-dev
$dirs = APPDATA/LOCALAPPDATA/USERPROFILE; Get-ChildItem -Recurse -Depth 6 ...
```

两次都为空。文件其实一直在 `apps/desktop/.artifacts/system-plugins/eform-craft/agent/operating-contract.md`（安装版在 `resources/system-plugins/eform-craft/...`），不在用户工作区、也不在数据目录，搜索注定搜不到。主控只能退回 workflow 里的摘要自行决定，合同里的逐步授权与安全边界实际没进上下文。

## 期望行为

装配后，插件正文里指向本插件文件的相对链接变成智能体可直接 Read 的绝对路径；文本末尾带上插件资源根，明确告知不要按文件名全盘搜索。解析不到目标时保持原文，不生成指向不存在文件的路径，也不在提示词里复制一份合同正文（那会造出第二个事实源）。

## 环境与失败证据

- 2026-12-09 dev 实机，eform-craft 团队 + 空目录项目根，主控的第一轮动作即上述全盘搜索。
- 资源实际位置：`apps/desktop/.artifacts/system-plugins/eform-craft/agent/operating-contract.md`（dev）、`resources/system-plugins/eform-craft/...`（打包）。

## 根因证据

装配链路只搬文本，不搬「文本里链接该以哪里为基准」：

- `apps/desktop/src/main/agent-teams/plugin-agent-presets.ts`：`systemPromptPath` 读成正文直接塞进 `blueprint.systemPrompt`，相对链接原样保留；team workflow 与 member instructions 同样处理。装配期已知 `plugin.rootPath`，也已有 `safeResolve`，但从未用于正文里的链接。
- `apps/desktop/src/main/agent-teams/plugin-agent-preset-reconcile.ts`：队长只拿团队级 `workflow`，成员拿各自 `instructions`，两条注入路径都不含合同正文；清单校验又禁止给队长单独配 `instructions`（`packages/plugins/plugin-sdk/src/manifest.ts` 中 `index === 0` 的校验），所以改 eform-craft 清单解决不了。
- 全仓检索确认：没有任何 `readPluginResource` 之类的工具让智能体自己回查插件目录。

## 影响

受影响的不止 eform-craft：凡是提示词、workflow 或任务书用相对链接引用插件内文件（合同、部署卡、Skill 说明）的预设都拿不到目标正文，且都以「全盘搜索 + 搜不到」收场。对 eform-craft 具体表现为主控失去合同约束，存在越权与误操作环境的风险。

## 回归测试

`apps/desktop/src/main/agent-teams/plugin-agent-presets.test.ts` 新增一组用例：临时插件目录里的相对链接被改写成绝对路径并带上资源根；目标不存在或越界时保持原文；外部链接、锚点、围栏代码与行内代码里的示例不改写；team workflow 与 member instructions 同样改写；`rootPath` 缺失时不抛错不改写。另有一条按随包发布的 eform-craft 清单跑的守卫，确认队长的 systemPrompt 与成员任务书里不再留裸的相对链接。

## 修复与验证

- 修复：见 TASK-0634。
- 检查：定向 vitest 28/28、`bun run check:quick`（改动文件）、desktop 增量类型检查。
- 未运行及原因：完整 `bun run check` 按用户要求收尾再跑；真实团队行为需用户实机验收（重启 dev 后空目录会话，看主控首轮是否直接 Read 到合同）。

## 2026-12-14 收尾

用户 2026-12-14 指定 `D://Coding//WorkSpace//Practice//xiaoai//121003` 的实跑记录作为验收证据。该项目有 18 段会话（2026-12-10 12:50 ~ 12-11 16:49，三张表单、v2 正式团队），检索 `operating-contract` 的全部出现位置得到：

- 两段团队主控会话各发起一次 `read` 调用，参数是**绝对路径** `D:/Coding/vetta/open-forge/packages/plugins/presets/eform-craft/agent/operating-contract.md`（另有一次 `shell` 引用同一绝对路径）。这正是期望行为：装配期把插件正文里的相对链接落成可直接 Read 的绝对路径。
- 18 段会话中**没有任何**以 `operating-contract` 为目标的递归/按名检索调用（既无 `Get-ChildItem -Recurse` 命中，也无文件名检索），即「全盘搜索 → 搜不到 → 退回 workflow 摘要」的失败形态没有复现。

验收边界：本次是 dev 实例，插件根为仓内预设目录（`packages/plugins/presets/eform-craft`）；打包版（`resources/system-plugins`）未在记录中单独走一遍。「解析不到目标时保持原文、不生成假路径」这一分支仍只有单测覆盖，实跑未构造。

状态 `verifying → done`。本次无代码改动，未重跑定向测试（原记录结果见上）；全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan` 已于 2026-12-14 由用户在本仓执行通过。未推送、未发布。
