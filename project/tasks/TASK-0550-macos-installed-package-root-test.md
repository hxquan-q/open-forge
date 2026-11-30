---
id: TASK-0550
type: task
status: verifying
priority: P3
owner: quality
requirement:
source: user-request; BUG-0202
related_requirement: []
related_plan: []
related_tasks: []
related_issues: []
related_bugs: [BUG-0202]
execution: serial
branch: unassigned
worktree: unassigned（主工作区串行）
base_commit: 839b5a6af
read_paths:
  - apps/desktop/scripts/installed-package-root.test.ts
write_paths:
  - apps/desktop/scripts/installed-package-root.test.ts
  - project/bugs/BUG-0202-macos-installed-package-root-path.md
  - project/tasks/TASK-0550-macos-installed-package-root-test.md
  - project/bugs/README.md
  - project/tasks/README.md
  - .github/release-notes/fragments/v0.1.5/
  - .github/release-notes/v0.1.5.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# 修正 macOS installed-package-root 路径比较

## 合同

- 做：测试两侧按 `realpathSync` 比较同一路径；补记录与发布说明。
- 不做：不改变 `resolveInstalledPackageRoot` 实现、包解析策略、打包产物或用户可见行为。
- Given macOS `/var` 符号链接环境；When 运行该测试；Then 不因路径表示形式误红。
- 验证：定向测试、`test:impact`（受影响文件）、`bun run check`。

## 交付

- 实际修改与验证：`installed-package-root` 用例两侧经 `realpathSync` 比较同一路径；不改生产实现。已运行：定向 1/1、`bun run test:impact -- apps/desktop/scripts/installed-package-root.test.ts` 通过、`bun run check` 全绿。
- 评审与集成：已自审 diff，未发现越权写入、密钥或行为合同变化；待 PR 与 CI 复核，尚未合并集成。
- 未运行与风险：未运行实机 Desktop/UI 验证，本切片只改测试路径比较且无用户可见行为；残余风险为平台间 `realpath` 语义差异，将由三平台 CI 覆盖。
- 发布：未授权发布；发布说明 fragment 已随本切片更新并重新汇编。
