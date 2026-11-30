---
id: TASK-0352
type: task
status: verifying
priority: P1
owner: desktop-packaging
requirement: REQ-0002
plan: PLAN-0020
source: user-request; RESEARCH-0035 修复授权
related_requirement: [REQ-0002]
related_plan: [PLAN-0020]
related_tasks: [TASK-0350]
related_issues: []
related_bugs: [BUG-0137]
execution: parallel
branch: task/TASK-0352-windows-sandbox-artifact-release
worktree: ../open-forge-wt/task-0352-windows-sandbox-artifact-release
base_commit: 5547e891bed0ec8c55abead0b91817df6e712cef
read_paths: ['apps/desktop/scripts/prepare-pack.js', 'apps/desktop/scripts/windows-sandbox-artifacts.mjs', 'apps/desktop/src/main/sandbox', '.github/workflows/desktop-packaged.yml', '.github/workflows/desktop-release.yml', 'packages/runtime-core/sandbox/windows/sandbox-artifacts.json']
write_paths: ['.github/actions/prepare-windows-sandbox/action.yml', '.github/workflows/desktop-packaged.yml', '.github/workflows/desktop-release.yml', 'packages/runtime-core/sandbox/windows/sandbox-artifacts.json', 'apps/desktop/scripts/windows-sandbox-artifacts.mjs', 'apps/desktop/src/main/main.ts', 'apps/desktop/src/main/sandbox/capability.ts', 'apps/desktop/scripts/verify-packaging-contract.mjs', 'apps/desktop/scripts/windows-sandbox-artifacts.node-test.mjs', 'project/tasks/TASK-0352-windows-sandbox-artifact-repair.md', 'project/tasks/README.md', 'project/bugs/BUG-0137-packaged-windows-sandbox-binary-missing.md', 'project/bugs/BUG-0022-desktop-sandbox-mode-unavailable.md', 'project/decisions/waivers/WAIVER-0009-windows-sandbox-skip-0-1-3.md', 'packages/runtime-core/sandbox/docs/README.md', '.github/release-notes/fragments/v0.1.5/task-0352-windows-sandbox-artifacts.md', '.github/release-notes/v0.1.5.md', 'project/bugs/README.md']
exclusive_paths: []
depends_on: []
conflicts_with: [TASK-0154, TASK-0197, TASK-0218, TASK-0223, TASK-0391]
integration_status: pending
created: 2026-10-22
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Windows沙箱制品完整性与运行时定位

## 目标与范围

来源为[RESEARCH-0035](../research/RESEARCH-0035-fourteen-day-log-performance-audit.md)及用户「请你立项修复」。实现本concern的可复现修复、配套回归与交付记录。当前行为/期望以正文合同及后续复现为准，未知唯一根因不提前写死。

## Given / When / Then

- Given：受影响的正常入口与受控资源/系统/时间替身，不使用真实用户状态。
- When：隔离Windows资源树缺失/错位沙箱二进制时必须阻断打包；合规资源树可被运行时解析；保持清单/hash与fail-closed边界。
- Then：上述公开行为可由旧实现失败、新实现通过的隔离回归证明，并覆盖成功→失败/重载→恢复的连续流程。

## 必须保持

- 角色、工具调用、取消、错误、usage/stop与原有持久化兼容语义不变；权限最小化，不禁用安全校验。
- 不读取凭据/会话正文；日志只含必要身份/阶段聚合，不保存用户内容。
- 不删除测试、不提高阈值、不修改生成文件消除失败。

## 并发评估

- 本切片在独立 branch/worktree 实施，避免与并行 CI 修复分支相互污染；共享 Project 索引与 release notes 由 Coordinator 统一维护。
- 已声明与既有活跃条目的元数据/发布说明写域冲突关系；代码实现写域不与其他任务共享。
- 顺序依 PLAN-0020；真实发现扩大写域/合同前更新本记录。没有任务依赖不等于同时写入。

## 输入输出与不做项

- 输入：当前源码/测试、既有Bug/Task、脱敏日志证据；输出：修复、回归、指标/边界及验收包。
- 不做：真实Provider/SSH/UI测试、依赖升级、发布/制品上传、私有业务服务端、历史已修复项重做、生成用户页面源码修改。

## 测试与验证

- 首个候选定向命令：`bun run vitest --run apps/desktop/scripts/windows-sandbox-artifacts.node-test.mjs apps/desktop/scripts/sandbox-staging-guard.node-test.mjs`；依实际测试接缝调整并回写，不把测试收集失败当目标红灯。
- 修改后：定向回归、代表性用户流程、`bun run test:impact -- <本Task实现路径>`、中间`check:quick`，交付前完整`bun run check`；组合按影响执行test:changed。
- 性能切片保留相同受控条件的前后调用数/耗时证据，不以生产收益承诺代替测量。

## 验收分层与验收包

- 工程验证：待执行；独立评审：待原生只读审查；集成pending。
- 人工功能验收：待真实Desktop场景确认，不以单元测试冒充已接受；发布未授权。
- 入口：该Task的正常功能入口；执行上列连续流程，结果及失败恢复须符合合同。详细入口/限制在完成时回写。

## 交付记录

- Review 修正：Devin Review 指出制品随包后启动主动 probe 可能触发 Windows 管理员授权弹窗；已将启动预热改为只读 Windows 被动能力，主动 probe 延迟到用户首次选择/执行沙盒模式。
- 工程验证：`node --test apps/desktop/scripts/windows-sandbox-artifacts.node-test.mjs` 15/15；`node apps/desktop/scripts/windows-sandbox-artifacts.mjs` 通过；`node apps/desktop/scripts/verify-packaging-contract.mjs` 通过；`bun run --cwd apps/desktop test:packaging` 141/141；`bun run verify:desktop:contracts` 通过；三份 workflow/action YAML 解析通过。
- 影响面：首次 `bun run test:impact -- apps/desktop/scripts/windows-sandbox-artifacts.mjs apps/desktop/scripts/verify-packaging-contract.mjs apps/desktop/scripts/windows-sandbox-artifacts.node-test.mjs` 因本机 Electron postinstall 二进制缺失失败；按仓库既有脚本 `bun scripts/ensure-electron-binary.mjs` 修复后复跑通过，1178 个测试文件、6884 项测试通过（3 文件、8 项按既有条件跳过）。
- 完整门禁：`bun run check` 通过；`bun run worktree:check --task TASK-0352` 通过。
- 独立评审：本轮由实现者按受控供应链边界、fail-closed 语义和 diff 自审；未另行启动原生只读审查。
- 未运行：真实 Windows 打包/安装验收尚未执行，将由 PR 的 Windows packaged E2E 与后续产物验收补足；未运行 `verify:ui:*`（本任务无 UI 变更且未获该授权）。未读取或提交任何凭据。
- 风险：制品来源是用户授权的固定外部受控 release，而非 CI 内 bit-for-bit 重建；供应链由固定 tag、源码 commit、归档 SHA-256、单文件 SHA-256 与能力探针共同钉死。若仓库变量 `VETTA_SKIP_WINDOWS_SANDBOX` 仍被显式设置，release workflow 仍会按既有降级开关跳过制品校验，应由发布负责人在发布前确认其已撤销。

## 2026-11-30 用户裁定与受控来源

用户明确授权使用固定受控 release 作为 Windows sandbox 制品来源，并要求实施三重 hash/commit/probe 校验。已核验的受控供应链为 `openvetta/codex` tag `vetta-sandbox-v1.0.0`（commit `0110b9f41e1c841210dc7019e6da4050f029436c`）：公开 workflow 在 Windows runner 构建、测试并 probe，release ZIP SHA256 为 `67eb456349b56ccda979d650b10745d555ff0bd677e999ce1313c4a357328af5`。Windows 子会话实测确认当前源码/工具链不能 bit-for-bit 复现该 release，故本切片不采用“CI 内重建 + 预钉 SHA256”。

## 2026-11-30 实施记录

- 新增 `.github/actions/prepare-windows-sandbox`：Windows CI 只下载固定受控 release，依次核验 ZIP SHA-256、manifest 来源提交、三个 exe 单文件 SHA-256，并执行 `--capabilities --json` 能力探针后 staging 到 `packages/runtime-core/sandbox/bin`。
- `desktop-packaged` 与 `desktop-release` 的 Windows 路径均已接入该 action；仓库清单改钉真实来源提交与三个 exe 摘要，`prepare-pack` 原有 fail-closed 校验继续生效。
- 包装合同增加静态断言，防止固定来源、commit、归档摘要、probe 或 workflow 接线被无声移除；制品测试新增仓库清单精确锁定。
- WAIVER-0009 已标记 resolved；BUG-0022/BUG-0137 转为 verifying，等待 Windows packaged CI 与后续安装产物验收。
