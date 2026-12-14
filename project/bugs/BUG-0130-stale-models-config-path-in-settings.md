---
id: BUG-0130
type: bug
status: done
priority: P3
owner: apps/desktop
requirement:
plan:
source: user-report
related_requirement: []
related_plan: []
related_tasks: [TASK-0306]
related_issues: []
related_bugs: []
created: 2026-10-18
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# 设置页脚仍显示旧品牌数据根的模型配置路径 ~/.vetta/agent/models.json

## 用户流程

- Given：本仓数据根已从 `~/.vetta` 改名迁移到 `~/.openforge`（`packages/action-rpc/src/endpoint-file.ts` 的 `DEFAULT_CONFIG_DIR_NAME`/`migrateLegacyHomeDir`，支持 `VETTA_HOME`/`VETTA_CONFIG_DIR` 覆盖）。
- When：打开 设置 → 模型配置。
- Then：页脚应显示当前运行时真实的 models.json 路径。

## 实际行为

页脚硬编码显示 `配置文件路径: ~/.vetta/agent/models.json`（`ModelsSettingsView.tsx:29`）——旧品牌路径，与本仓数据根（默认 `~/.openforge/agent/models.json`，可被环境变量覆盖）不符，误导用户去改一个已迁移的旧文件。

## 期望行为

页脚显示主进程 `MODELS_CONFIG_PATH`（`join(getVettaHomePath(), "agent", "models.json")`）的运行时真实值。

## 环境与失败证据

- 用户报告（2026-10-18）：「还提交配置文件路径: ~/.vetta/agent/models.json，我现在不是改了吗」。
- 代码锚点：`apps/desktop/src/renderer/domains/settings/components/ModelsSettingsView.tsx:29` 硬编码；真实路径源 `apps/desktop/src/main/models/model-settings-service.ts:70`（模块加载时按 env/迁移规则求值）。

## 最小复现

1. 打开 设置 → 模型配置。
2. 页脚显示 `~/.vetta/agent/models.json`；而磁盘上配置实际位于 `~/.openforge/agent/models.json`（迁移后）。

## 影响

低（P3）：仅提示文案错误，读写路径本身正确；但用户按提示去旧路径建/改文件会不生效，且与品牌迁移后的真实目录矛盾。

## 根因证据

视图层沿用了上游的硬编码文案；本仓数据根改名迁移（`.vetta` → `.openforge`）时未同步该用户可见文案。置信度：高（两端代码锚点直接对照）。

## 回归测试

新增 `ModelsSettingsView.test.tsx`：mock 子分区与 `window.vetta.models.configPath()`，断言页脚渲染 IPC 返回的真实路径——旧实现（硬编码）下该断言失败。

## 修复与验证

- 修复（TASK-0306，含同族扩展）：模型页脚、MCP JSON 编辑器提示改为主进程运行时路径（新只读 IPC ×2）；「恢复默认工作区」与未设置时的初始化改用 `defaultWorkspaceCwd`（旧行为会把字面量 `~/.vetta/workspace` 写进配置并落到已迁移旧根——行为级缺陷，一并修复）。
- 测试：`ModelsSettingsView.test.tsx` 2 例（含旧实现必红断言）+ conversation hooks 9 例。
- 检查：typecheck 0 错误、完整 `bun run check` exit 0。
- 未运行及原因：实机目验交用户；保持 verifying 至用户确认。
- 剩余：代码注释层 `~/.vetta` 字样 60+ 处（源码与 examples，非用户可见）批量清理另找安静窗口执行。

## 2026-12-14 收尾

人工功能验收完成：用户 2026-12-14 报「0130/0306 可以」，在真实 dev 实例的设置 → 模型配置页确认页脚显示当前环境真实的 `models.json` 绝对路径，不再是硬编码的 `~/.vetta/agent/models.json`——即本 Bug 的用户可见面（误导用户去改已迁移的旧文件）已消除。

修复面（TASK-0306）一并验收：模型页脚与 MCP 提示改为主进程只读 IPC 取值；同族行为级缺陷（「恢复默认工作区」把字面量 `~/.vetta/workspace` 写进配置、落到已迁移旧根）已随本轮修复，属代码层面结论、不在本次目视范围。

状态变更：`verifying → done`。仍在的遗留不是本 Bug 的缺陷面：主进程注释层 60+ 处历史 `~/.vetta` 字样（非用户可见）仍待安静窗口批量清理，已在 `TASK-0306` 记录，清理时无需重开本 Bug。本次无代码改动，故未重跑定向测试（原交付 `ModelsSettingsView.test.tsx` 2 例 + conversation hooks 9 例）；全仓 `bun run check`（四路全绿）与 `test:impact -- --base xquan` 已于 2026-12-14 由用户在本仓执行通过。未推送、未发布。
