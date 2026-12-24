---
id: TASK-0585
type: task
status: done
priority: P1
owner: apps/desktop
requirement: []
source: pr65-packaged-host-port-regression
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0569, TASK-0584]
related_issues: []
related_bugs: [BUG-0217]
execution: serial
branch: task/TASK-0585-packaged-host-port-e2e
worktree: 主工作区串行
base_commit: 9dd869c80
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/wdio.conf.ts
  - apps/desktop/e2e/smoke.e2e.ts
  - apps/desktop/e2e/packaged-resources.e2e.ts
  - apps/desktop/src/preload/host-transport.ts
  - apps/desktop/src/preload/apis/session.ts
write_paths:
  - apps/desktop/e2e/packaged-resources.e2e.ts
  - apps/desktop/wdio.conf.ts
  - .github/release-notes/fragments/v0.1.6/task-0585-packaged-host-port-e2e.md
  - project/tasks/TASK-0585-packaged-host-port-e2e.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# Packaged Desktop Host MessagePort E2E 覆盖

## 合同

- 来源与目标：BUG-0217 证明打包 Electron preload 交付的是 DOM `MessagePort`，而既有 packaged E2E 只验证窗口与文档加载，未覆盖 Host 端口初始化；本切片补上能拦截同类打包态回归的最小端到端合同。
- 输入 → 输出：真实 packaged Desktop renderer → `window.vetta` preload 桥可用，并能让 Host MessagePort 握手推进到 Host 协议层；端口不可用时测试失败。
- 做 / 不做：只补 packaged E2E harness 覆盖与任务记录；不改 Host 协议、不改产品 UI、不接入真实模型/付费 Provider，不在本切片完成首条 agent 开发任务落地。
- Given / When / Then：packaged Desktop 已加载 → 测试在复用 packaged preload 的独立隐藏窗口中创建真实临时会话，并触发需要 Host MessagePort 的订阅握手 → 成功返回取消订阅函数并可释放会话；端口未建立、传输适配失败或会话桥不可用都失败。
- 验证：先运行 packaged E2E 确认现状基线，再补测试；运行定向静态/单测、影响面、完整 `bun run check`，并在 macOS 真实 packaged artifact 上跑 packaged E2E。

## 交付

- 实际修改与验证：`packaged-resources.e2e.ts` 新增独立隐藏窗口 Host 传输正探针，复用 packaged preload 领取宿主令牌、创建真实临时会话、完成 session 订阅握手并释放会话；`wdio.conf.ts` 在隔离 E2E home 合并预置无网络调用的本地模型配置，满足会话创建前置条件且不接触真实 Provider，同时保留既有测试配置里的供应商与默认模型。
- 验证结果：macOS arm64 packaged artifact 聚焦 spec 2/2 通过；完整 packaged E2E 3/3 spec、9/9 tests 通过；`VETTA_CODING_AGENT_DIR` 覆盖且已有自定义模型配置时，聚焦 spec 2/2 通过且原有 default/provider 均保留；`check:quick` 通过；`test:impact` 6929/6929 通过（7 skipped）；完整 `bun run check` 通过。测试只走会话创建/订阅/释放，不发送 prompt、不调用模型。
- 发布：未授权。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、impact 与完整 `bun run check` 通过证据已在交付记录中齐备，验证边界仅为范围外已知限制（非待人工验收），据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
