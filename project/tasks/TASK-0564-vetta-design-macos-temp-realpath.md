---
id: TASK-0564
type: task
status: verifying
priority: P2
owner: packages/plugins/presets/vetta-ui-design
source: ci-failure; BUG-0213
related_bugs: [BUG-0213]
execution: parallel
branch: task/TASK-0564-vetta-design-macos-temp
worktree: ../open-forge-wt/task-0564-vetta-design-macos-temp
base_commit: 3b193b5ec704ceb1bc0f13c93a7a9a9ceba1e27e
read_paths:
  - packages/plugins/presets/vetta-ui-design/test/assets-lifecycle.test.ts
  - packages/plugins/presets/vetta-ui-design/test/engine-hmr.test.ts
write_paths:
  - packages/plugins/presets/vetta-ui-design/test/assets-lifecycle.test.ts
  - packages/plugins/presets/vetta-ui-design/test/engine-hmr.test.ts
  - project/bugs/BUG-0213-vetta-design-macos-temp-realpath.md
  - project/tasks/TASK-0564-vetta-design-macos-temp-realpath.md
  - project/bugs/README.md
  - project/tasks/README.md
  - .github/release-notes/fragments/v0.1.6/
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0197, TASK-0223, TASK-0352, TASK-0391, TASK-0407, TASK-0408, TASK-0409, TASK-0548, TASK-0556, TASK-0557, TASK-0558, TASK-0559, TASK-0561, TASK-0563, TASK-0565]
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# vetta-ui-design macOS 临时目录 realpath 修复

## 合同

- 来源与目标：修复 BUG-0213，解除 macOS affected unit tests 对无关 PR 的确定性阻断。
- 输入 → 输出：未 canonical 的 `mkdtemp` 路径 → 传入 Vite/watcher 前统一 realpath。
- 做 / 不做：只改两个测试 fixture 的路径规范化；不改插件运行时、不改 Vite 配置、不扩大测试范围。
- Given / When / Then：Given macOS `/var` symlink；When 运行两例 Vite 测试；Then 构建与 HMR 都使用同一路径表示并通过。
- 保留：测试对资产生命周期、HMR 更新语义的既有断言不变。
- 验证：修复前两例红已确认；修复后运行两例定向测试、包测试或影响面测试、完整 `bun run check`。
- 人工验收：不适用；工程完成以测试为准。

## 交付

- 实际修改与验证：两个测试 fixture 在 `mkdtemp` 后立即用 native realpath 展开符号链接/Windows 8.3 短名；修复前基线与分支两例均红，修复后定向 3/3 通过；`bun run test:impact -- <两个测试文件>` 通过（vetta-ui-design 934/934）。完整 `bun run check` 通过。
- 评审与集成：已自审 diff，仅测试 fixture 路径规范化、管理记录与 v0.1.6 内部说明 fragment；待 PR/CI 复核。集成顺序：本任务在 TASK-0563 合入后基于最新 xquan 集成；与其他仅任务/缺陷焦点表重叠的登记任务按先到先合，焦点表冲突按双方行并集保留，不覆盖彼此记录。
- 未运行与风险：实机 UI 不适用。
- 发布：未授权发布；内部测试修复条目写入 v0.1.6 fragment，待下一开发版本汇编。
