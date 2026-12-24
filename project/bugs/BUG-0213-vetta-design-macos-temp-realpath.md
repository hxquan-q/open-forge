---
id: BUG-0213
type: bug
status: done
priority: P2
owner: packages/plugins/presets/vetta-ui-design
related_tasks: [TASK-0564]
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# vetta-ui-design macOS 临时目录测试受 /var 符号链接误红

## 用户流程

- Given：macOS 开发机或 macOS CI runner。
- When：运行 `packages/plugins/presets/vetta-ui-design` 的 Vite 构建/HMR 测试。
- Then：测试应验证插件行为，而不是因临时目录路径表示形式失败。

## 实际行为

`mkdtemp` 返回 `/var/folders/...`；Vite 将 root/模块路径规范化到 realpath `/private/var/folders/...`。构建测试把 HTML 输出误算成 `../../../../private/...` 并触发 RollupError；HMR 测试找不到 `/src/styles.css`。

## 期望行为

测试输入路径在传给 Vite 前统一到 realpath，Vite、watcher 与断言使用同一路径表示；macOS 与 Linux/Windows 均稳定。

## 环境与失败证据

- 环境：macOS 26 arm64 runner 与本机 macOS；`preset/vetta-ui-design` 当前 xquan 基线。
- 失败测试：`test/assets-lifecycle.test.ts`、`test/engine-hmr.test.ts`。
- 基线对照：在 `xquan` 基线直接运行两例同样失败，说明不是 TASK-0563 workflow 修复引入。

## 最小复现

1. macOS 上进入 `packages/plugins/presets/vetta-ui-design`。
2. 运行 `bun run build:runner && bun ../../../../scripts/quality/run-vitest.mjs --run test/assets-lifecycle.test.ts test/engine-hmr.test.ts`。
3. 两例因 `/var` 与 `/private/var` 路径漂移失败。

## 影响

macOS affected unit tests 在触及 workflow/根脚本时会跑完整受影响集并确定性变红，阻断无关 PR。

## 根因证据

macOS `/var` 是指向 `/private/var` 的符号链接，Windows CI 还可能返回 8.3 短名；测试把未 canonical 的 `tmpdir()` 结果直接作为 Vite root/fixture，Vite 内部按真实路径解析后两边不一致。

## 回归测试

两例定向测试在修复前红、修复后绿。

## 修复与验证

- 修复：fixture 根路径创建后立即用 native realpath canonicalize。
- 测试：定向 3/3 通过；`test:impact` vetta-ui-design 934/934 通过。
- 检查：完整 `bun run check` 通过。
- 未运行及原因：实机 UI 不适用。

## 2026-12-14 收尾
- 静态审视：本 Bug 的定向测试、impact 与完整 `bun run check` 通过证据已在修复记录中齐备，验证边界仅为范围外已知限制（非待人工验收），据此收尾。
- 状态：verifying → done，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
