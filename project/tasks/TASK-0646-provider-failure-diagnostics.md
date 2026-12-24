---
id: TASK-0646
type: task
status: verifying
priority: P1
owner: packages/runtime-core
source: BUG-0231
related_bugs: [BUG-0231]
execution: serial
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-12-17
updated: 2026-12-17
---
<!-- Copyright The Open Forge contributors. -->

# Provider 失败、持久化及观测合同

目标：[BUG-0231](../bugs/BUG-0231-provider-failure-persistence.md)。AI 拥有受限结构化诊断，Runtime 拥有原发/二次错误与终结语义，文件仓库负责版本化诊断附件。归属：AI/Agent/Runtime 修复 Upstreamable，原生 v1/v2 附件 Compatibility。

执行：串行，单一 Coordinator 在授权的主仓检出修改；共享的生产失败链不并行写入。范围仅限 AI、Agent、Runtime、Node/Storage、Desktop 诊断链及对应测试/发布/管理文档。不改真实会话、网关兼容策略、远端或发布状态。

## Given / When / Then

- Given 合成 Responses 合法片段后收到错形状事件，When 用户发消息、等失败回执、关闭并重新打开，Then 原发 code/origin/retryable 与诊断一致；失败 assistant 和唯一 turn.failed 顺序正确；渲染不重复。
- Given 错误 assistant 仍不合规，When 文件写入拒绝，Then 原发失败和独立存储诊断均可关联，消息未被宣称写入且不会触发 Provider 重跑。
- Given 未完成或非法工具参数，When 失败、取消或结束，Then 非对象/畸形最终参数协议失败，未完成调用不执行/不重放，合法文本与 thinking 保留。

## 合同所有者与实现

- `packages/ai`：诊断合同唯一所有者。`src/protocol/provider-failure-diagnostics.ts` 定义 `AIResponseValidationSchema`（`payloadType`、可选 `stage`/`transport`/`eventType`/`eventSequence`、有界 `errors[].path/message/expected/actual`，`additionalProperties: false`，无 `received` 原值）、`AIProviderFailureDiagnostics`、`readAIProviderFailureDiagnostics`、`isAIResponseValidationDetails`、`aiErrorDiagnostics`；`protocol/errors.ts` 的 `AIErrorDetails`/`getAIErrorDetails`/`createAIErrorFromDetails` 在校验类 code 上复用同一解析与投影；`provider-kit/wire-validation.ts` 输出结构化路径/期望/实际类型；Responses 流在解码/校验/状态机边界记录 `stage`、`transport`、白名单 `eventType`、`eventSequence`、`requestId` 与 `onProviderFailure` 信号（取消不触发）。
- `packages/agent`：`run-agent-turn.ts`/`engine/types.ts` 通过 `aiErrorDiagnostics` 保留共享诊断字段，失败投影不再漏掉 `responseValidation`。
- `packages/runtime-core`：`failure-contract.ts`/`failure-projection.ts`/`failures.ts` 统一读取/投影原发失败与 `persistence`；`kernel/turn-pipeline.ts` 在失败 assistant 或 `turn.failed` 写入被拒时保留原发失败并报告 `{code, stage, path, message}`，发布独立 `runtime.provider.failure` 观察记录，不重跑 Provider；`retry/policy.ts` 遇到 `persistence` 返回 `stop/persistence-failed`；`kernel/agent-engine-telemetry.ts` 在无 tracer 或仅 agent tracing 时仍发布有界诊断并把安全摘要写入 generation trace；`kernel/provider-failure-observation.ts` 定义观察 token。
- `packages/runtime-storage`：原生 v1/v2 基础记录 Schema 保持冻结（`AssistantFailureSchema` 为严格 `Type.Object`，基础失败/终态记录不接受 `responseValidation` 或 `persistence`）；`conversation/errors.ts` 增加 `stage`/`path`；`record-schema.ts` 为 `message.appended` 给出精确字段路径并在读取时把历史 `mcp` origin 归一为 `extension`。
- `packages/runtime-node`：`conversation/conversation-failure-diagnostics.ts` 拥有版本化附件 `<conversationPath>.failure-diagnostics.json`：`{ version: 1, records: { <sha256(JSON.stringify(baseRecord))>: { assistant?, appended?, terminal?, seedMessages?, persistence? } } }`。写入前剥离并严格校验诊断（无效诊断以 `stage: prepare_diagnostics` 与精确路径原子拒绝），临时文件 + rename 先于基础记录发布；读取时按基础记录指纹回填；seed/fork/continue 失败清理对应附件；删除会话产物时同时删除附件；历史读取缓存把附件 inode/size/mtime 纳入命中条件，附件变化会刷新缓存。Legacy JSONL 导入分析器对携带新诊断字段的消息返回 `not-representable`，不改写也不虚构。
- `packages/runtime-desktop` 与 `apps/desktop`：`session-error-logger.ts` 只按白名单记录有界诊断并脱敏消息；Renderer `toChatErrorDetails`/`appendError`/历史投影/`reconcileHistoryWithLiveTerminalErrors` 合并原发与存储诊断且按 turn 去重；`ErrorBlock` 以可折叠技术详情展示路径/期望/实际与存储失败，中英文文案走 i18n。
- 兼容写入策略：基础 v1/v2 记录保持原字节语义，不为严格记录直接添加可选字段；诊断只进入独立版本化附件；旧读取器忽略附件，新读取器读旧文件不虚构/回填诊断；不重写用户现场文件。快照 Schema 未扩展，快照路径不承载新诊断；Legacy 导入对带新字段的消息显式拒绝。
- 回滚方式：删除或忽略 `*.failure-diagnostics.json` 附件即可回到仅基础记录；基础 v1/v2 记录始终有效可读，无需数据迁移。代码回滚后旧版本忽略附件即可继续读取基础数据。

## 验证记录

- 旧实现/合成复现：Responses 合成流在 AI 侧产生 `AI_RESPONSE_VALIDATION_FAILED` 与 `responseValidation`，旧存储 `AssistantFailureSchema` 漏字段，Agent `failureOf` 与 Runtime 投影漏字段；旧错误消息只有 `/message: Expected union value`；旧 Responses 最终参数解析可把非对象或畸形参数带入错误消息。
- AI 定向（仓库 Node runner）：`openai-responses-stream-diagnostics.test.ts` 15/15；`openai-responses-adapters.test.ts`/`openai-responses-tool-call-stream.test.ts` 等 3 文件 88/88；`cd packages/ai && node ../../scripts/quality/run-vitest.mjs --run` 定向 17 文件 203/203（含 abort、provider-error、provider-retry、stream、wire-validation、protocol-contract、compat 等）。
- Runtime Core 定向：`turn-pipeline.test.ts`/`coordinator.test.ts`/`agent-engine-telemetry.test.ts` 3 文件 49/49；`runtime-core/test/conversation` + runtime-host/kernel 定向 19 文件 115/115。
- Runtime Node 真实链路与存储：`failure-diagnostics-persistence.test.ts` 11/11（round-trip、legacy v1、frozen v2、历史 origin、无效诊断原子拒绝、精确字段路径、损坏附件、删除产物、seed、fork、附件缓存刷新）；`runtime-session-projection.test.ts` 6/6（真实 `AgentCoreTurnEngine` + 临时 `FileConversationRepository`：失败回执、事件顺序、落盘、关闭重开、历史投影、部分输出保留且未完成 toolCall 不执行、失败 assistant 被拒时保留原发错误与存储失败路径且 Provider 请求仅 1 次）；`packages/runtime-node/test/conversation` 整目录 23 文件 130/130（修复测试断言后重跑）。
- 其他定向：`runtime-storage/test` 整目录 8 文件 69/69；`runtime-desktop` 受影响 5 文件 13/13；`packages/agent` 定向 11 文件 82/82；`packages/coding-agent` 定向 7 文件 76/76；桌面端受影响 16 文件 137/137（chat-service-error 20、ErrorBlock 2、terminal-settle、resume-failure、runtime-host-contract、provider-observation、composition-boundary、agent-observability、team-session/session-archive 等）。
- 完整检查：`bun run check` 中 lint（5369 文件）、mobile-lint、docs/mobile/cli/desktop 类型均通过；总门禁 exit 1 仅剩此前提交 `7e911c7a5` 的既有项：`packages/coding-agent/test/compaction.test.ts:193` TS4104、10 个既有文件缺少声明头、`project/tasks/TASK-0642-missing-usage-context.md` 分支元数据；本次改动文件 Biome/类型/守卫均通过。`node scripts/release/release-notes.mjs --check` 通过（仅对已发布 `v0.1.5` 输出既有风格建议）。
- 未运行及原因：按用户要求先跑定向测试，未申请/未运行 `test:impact`、`test:changed`、全量测试；未运行真实 Desktop、真实 Provider、付费请求、真实会话、`verify:ui:*`、实机或远端操作；未推送、未打 tag、未发布。

## 未决与风险

- 网关原发故障兼容性仍为独立未决调查：现场未保留原始 Provider 错误码/事件/字段与被拒消息实体，不能以合成 fixture 断言网关行为或关闭该调查。
- 快照路径不承载新诊断；Legacy JSONL 导入显式拒绝带新字段的消息。Renderer 实时与重开一致性由服务投影、历史投影与 ErrorBlock 单测覆盖，未新增完整 Renderer 实机端到端测试。
- 附件以基础记录指纹关联，异常中断可能留下未被引用的孤立附件条目（读取时忽略，不影响基础记录）；未实现附件压缩清理。
- 发布说明已写入 `.github/release-notes/fragments/v0.1.6/provider-failure-diagnostics.md`；当前 manifest `0.1.5` 已发布，`v0.1.6` 为下一开发版本，未汇编正文。

## 交付后续：@vetta/ai 包构建修复（2026-12-17）

- `bun run dev` 前置 `prepare:workspace:dev` 构建 `@vetta/ai` 失败：`src/providers/openai-responses/request.ts(42,19): error TS2552: Cannot find name 'RequestInfo'`。根因是 `packages/ai/tsconfig.build.json` 只继承 `lib: ["ES2022"]`（无 DOM），而 `RequestInfo` 只在 DOM lib 声明；根 tsconfig 含 DOM 所以 `bun run check` 未暴露。
- 修复：`fetchWithResponse` 显式标注为包内 `FetchFunction`（`typeof globalThis.fetch`），由上下文推断 `input`/`init` 参数类型，不再依赖 DOM 全局 `RequestInfo`；运行时行为不变。
- 验证：`cd packages/ai && bun run build` 通过；`bun x turbo run build --filter=@vetta/desktop... --filter=@vetta-org/plugin-vite... --filter=@vetta-org/plugin-cli... --filter=!@vetta/desktop` 28/28 通过（此前 13/14，`@vetta/ai#build` 失败）；`packages/ai` 定向 `openai-responses-stream-diagnostics` / `openai-responses-adapters` / `openai-responses-tool-call-stream` 3 文件 88 项通过；`check:quick` 仅剩既有守卫失败（与本改动无关）。
- 发布说明：`.github/release-notes/fragments/v0.1.6/task-0646-ai-responses-build-fetch-type.md`。
