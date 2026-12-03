---
id: TASK-0606
type: task
status: done
priority: P2
owner: packages/plugins
requirement: []
source: upstream-follow-up
related_requirement: [REQ-0028]
related_plan: []
related_tasks: []
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0606-plugin-cli-min-version
worktree: 主工作区串行
base_commit: 5b3aab5
read_paths:
  - AGENTS.md
  - packages/plugins/AGENTS.md
  - packages/plugins/plugin-cli/src/command.ts
  - packages/plugins/plugin-cli/src/init.ts
  - packages/plugins/plugin-cli/README.md
  - apps/docs-site/content/docs/plugins/getting-started.mdx
write_paths:
  - packages/plugins/plugin-cli/src/command.ts
  - packages/plugins/plugin-cli/src/init.ts
  - packages/plugins/plugin-cli/test/command.test.ts
  - packages/plugins/plugin-cli/test/init.test.ts
  - packages/plugins/plugin-cli/CHANGELOG.md
  - .github/release-notes/fragments/v0.1.6/task-0606-plugin-cli-min-version.md
  - project/tasks/TASK-0606-plugin-cli-min-version.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-01
---
<!-- Copyright The Open Forge contributors. -->

# plugin-cli 市场最低版本示例修正

## 合同

- 来源与目标：借鉴上游 `0df2e87e0` 的问题识别，但按 Open Forge 独立版本线适配；`plugin-cli init hub` 的帮助与校验错误仍示例上游 `0.55.0`，用户照抄会声明一个本项目不存在的 Desktop 版本。
- 输入 → 输出：用户查看 hub init 帮助或输入非法 `--min-app-version` → 示例指向 Open Forge 真实存在且公开文档已使用的 `0.1.3`。
- 做 / 不做：只改 plugin-cli 用户可见示例与回归测试/交付记录；不改版本比较语义、不放宽版本格式、不改 marketplace schema、不改 plugin-cli 对外命令合同。
- Given / When / Then：给定 hub init 帮助输出，When 用户查看 `--min-app-version` 示例，Then 不出现上游 `0.55.0` 且出现 `0.1.3`；给定非法版本输入，When 校验失败，Then 错误消息给出同一 Open Forge 示例。
- 保留：`--min-app-version` 必填、x.y.z/pre-release 格式校验、marketplace manifest 写入用户传入版本、同步测试中的任意合法 fixture 语义。
- 验证：plugin-cli 定向测试、影响面、`test:changed` 与完整 `bun run check`。

## 交付

- 实际修改与验证：`init hub` 帮助示例与非法版本错误示例改为 Open Forge 真实版本线 `0.1.3`；`command.test.ts` 锁定帮助输出，`init.test.ts` 锁定校验错误精确文案；`plugin-cli/CHANGELOG.md` 的 Unreleased 记录该用户可见修正。先红后绿定向 30/30；`test:pkg plugin-cli` 78/78；`test:impact` 78/78；`test:changed` 与完整 `bun run check` 均通过；`bun run --cwd packages/plugins/plugin-cli build` 通过，构建后的 `node dist/cli.js --help` 显示 `0.1.3`，非法版本真实 CLI 返回 exit 5 且错误为 `expected a version like 0.1.3`。
- 评审与集成：PR #113 已合并进 xquan，任务按集成结果收口。
- 未运行与风险：未发布 npm 包；该切片只修正示例文案，不改变版本格式校验或市场兼容性判断。手动 CLI 验证使用临时目录，已清理。
- 人工验收：用户在会话级明确授权全自主开发、自测与全绿合并；本任务按已记录的自动化验证、CI 与 Review 结果收口。
- 发布：未授权。
