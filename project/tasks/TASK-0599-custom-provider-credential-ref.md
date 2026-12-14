---
id: TASK-0599
type: task
status: done
priority: P1
owner: packages/coding-agent
requirement: []
source: user-request
related_requirement: [REQ-0002]
related_plan: []
related_tasks: [TASK-0584]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0599-custom-provider-credential-error
worktree: 主工作区串行
base_commit: e56bc6702
read_paths:
  - AGENTS.md
  - packages/coding-agent/AGENTS.md
  - packages/coding-agent/src/models/model-runtime.ts
  - packages/coding-agent/src/models/configuration/local-model-config.ts
  - packages/coding-agent/src/models/configuration/model-config-schema.ts
  - packages/coding-agent/test/model-registry.test.ts
write_paths:
  - packages/coding-agent/src/models/model-runtime.ts
  - packages/coding-agent/src/models/configuration/local-model-config.ts
  - packages/coding-agent/src/models/configuration/model-config-schema.ts
  - packages/coding-agent/test/model-registry.test.ts
  - packages/coding-agent/src/models/model-contracts.ts
  - apps/cli-host/src/rpc/runtime-host/runtime-host.ts
  - packages/coding-agent/src/bootstrap/coding-agent-bootstrap.ts
  - packages/coding-agent/test/coding-agent-bootstrap.test.ts
  - .github/release-notes/fragments/v0.1.6/task-0599-custom-provider-credential-ref.md
  - project/tasks/TASK-0599-custom-provider-credential-ref.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-01
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# 自定义 Provider 凭据引用缺失判定

## 合同

- 来源与目标：实机接管子会话验证时发现 Desktop 写入 `credentialRef` 后，直接 CLI 无法注入 safeStorage 凭据，却仍把自定义 provider 当本地免密服务并发送占位串，最终表现为远端 401，用户无法判断真正原因。
- 输入 → 输出：自定义 provider 仅有 `credentialRef` 且运行时未注入凭据 → 模型不可用且凭据解析返回 undefined；运行时注入或 auth storage 已有 key → 正常可用。
- 做 / 不做：只修 coding-agent 模型凭据判定与测试；不读取 safeStorage、不改变 env/cmd 外部引用既有 fallback、不改变无 apiKey/credentialRef 的本地免密 provider 行为。
- Given / When / Then：给定 models.json provider 有 credentialRef 而无运行时 key → resolve/getApiKey → 不返回 `no-auth-needed-for-local-provider`；给定运行时 `setRuntimeApiKey` → 返回真实 key 且模型可用。
- 保留：不改变 Provider 协议、模型列表合并和已有外部引用解析；不新增依赖。
- 验证：model registry 定向测试、coding-agent 影响面、完整 check；必要时用隔离临时 agent 目录复核 CLI 不再发占位串。

## 交付

- 实际修改与验证：`models.json` schema 与本地模型配置现在保留 `credentialRef` 事实；ModelRuntime 对仅 credentialRef 且未注入 runtime/auth key 的 provider 不再返回本地免密占位串，也不把模型列入 available，注入 runtime key 后恢复可用。新增 2 个回归测试，既有 env/cmd 外部引用与本地免密 provider 行为保持通过。真实 CLI 隔离 agent 目录复核：Desktop 形态 credentialRef 配置现在明确失败为 `No credentials configured for provider: cpa-gateway`，不再发出占位串导致的远端 401；传入 `--api-key`（含唯一自定义 provider 无模型参数、显式 `--provider` 和 `--models` 三条路径）时同一配置可真实返回 `AGENT_OK`。Review 硬化补充：`--api-key` 不做启动前扩散注入，只在选择视图内临时把显式/唯一候选 provider 纳入可用性，选定后精确注入最终模型 provider；空 credentialRef 按未配置忽略且不影响其他 provider。定向 bootstrap/runtime-host 20/20、runtime contract 140/140、coding-agent 影响面 222/222、完整 `bun run check` 通过；Review 追加硬化包括显式 provider 不扫描无关取钥命令、空 --api-key 在宿主边界明确拒绝。
- 发布：未授权。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、影响面与门禁证据已在交付记录中齐备；未运行项均为范围外已知限制或需单独授权的外部流程（非工程完成条件），据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
