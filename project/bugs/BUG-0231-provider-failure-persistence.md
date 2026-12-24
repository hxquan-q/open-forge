---
id: BUG-0231
type: bug
status: verifying
priority: P1
owner: packages/runtime-core
source: user-reported-native-0.1.5
related_tasks: [TASK-0646]
created: 2026-12-17
updated: 2026-12-17
---
<!-- Copyright The Open Forge contributors. -->

# Provider 失败被会话写入错误掩盖

用户在同一会话触发两次 generation；两次 generation 均先报 error，随后错误 assistant 在写入前被拒，最终只记录了 runtime `turn_failed`（`/message: Expected union value`）。现场 v2 文件本身可解析回放。未取得原始 Provider 帧、事件、字段或被拒消息，不对网关原发故障归因。

合成 Responses 流可以独立复现两个写入缺陷：严格 assistant schema 未声明 AI 产生的 `responseValidation`，且 Agent/Runtime 失败投影未保留该字段；未完成 call 可把非对象参数带进错误消息。预期保留原发 Provider 错误、可用部分输出，并独立报告任何后续写入失败。

## 现场证据与合成复现

- 现场（Native 0.1.5）：两次 generation 先以 error 结束，随后错误 assistant 的 `message.appended` 在写入前被拒，最终只留下 runtime `turn_failed`，报 `/message: Expected union value`；既有 v2 文件可解析回放。现场未保留原始 Provider 错误码、事件、字段和被拒消息实体，因此不能把合成 fixture 当作现场原始故障证据，网关兼容性调查保持独立未决。
- 合成复现：Responses 合成流在 AI 边界生成 `AIErrorDetails.responseValidation`；旧存储严格 `AssistantFailureSchema` 漏该字段，Agent `failureOf()` 与 Runtime 失败投影漏字段，导致错误消息被拒后原发错误被写入错误覆盖。旧消息校验只给粗粒度 `/message: Expected union value`。旧 Responses 流在最终工具参数为数组/null/标量或畸形 JSON 时可能把非对象参数带入错误消息，而不是明确协议失败。
- 影响：用户只看到笼统的会话写入失败，无法判断 Provider 原发错误、可重试性与出错字段；失败消息落盘被拒时可能丢失合法部分输出；未完成工具调用存在被错误展示或误执行风险。

## 回归测试

- AI：`packages/ai/test/openai-responses-stream-diagnostics.test.ts` 覆盖合法 text/thinking 保留且未完成 toolCall 剔除、畸形/非对象最终工具参数协议失败、JSON 解码失败、eventType/eventSequence/transport/requestId、未知事件不泄露原值、取消不触发 Provider 失败信号；`wire-validation.test.ts`/`protocol-contract.test.ts` 锁定无 `received` 原值与严格字段校验。
- Runtime Core：`turn-pipeline.test.ts` 覆盖失败 assistant 被拒时保留原发诊断与 `persistence`、双重写入失败保留 `turn.failed` 路径与 `recovery_required`；`coordinator.test.ts` 覆盖带 `persistence` 的失败停止重试且不泄露消息正文；`agent-engine-telemetry.test.ts` 覆盖无 tracer 独立观测、trace 安全摘要、取消跳过与观察通道异常隔离。
- Runtime Node：`failure-diagnostics-persistence.test.ts` 覆盖版本化附件 round-trip、legacy v1/frozen v2 读取、无效诊断原子拒绝与精确路径、损坏附件、seed/fork/删除产物、附件变化刷新历史缓存；`runtime-session-projection.test.ts` 使用真实 `AgentCoreTurnEngine` + 临时 `FileConversationRepository` 覆盖发送、失败回执、事件顺序、落盘、关闭重开与历史投影，以及部分输出保留、未完成调用不执行、存储失败保留原发错误且 Provider 只请求一次。
- 存储/日志/UI：`runtime-storage` 测试锁定严格 v2 基础记录拒绝新字段、历史 `mcp` origin 归一与 Legacy 导入拒绝新诊断；`session-error-logger.test.ts` 锁定白名单、截断、脱敏与不记录原帧/prompt/工具参数/凭据；`chat-service-error.test.ts`/`ErrorBlock.test.tsx` 锁定实时与历史错误详情投影、按 turn 去重与可折叠技术详情。

## 修复与验证

- 修复：建立共享 TypeBox 诊断合同（`packages/ai`），保留严格校验并移除 `received` 原值；存储对消息字段给出精确路径与 stage/path；失败 assistant 合法部分输出落盘并生成保留原发 code/origin/retryable 的唯一 `turn.failed`；失败消息仍被拒时同时保留原发诊断与存储失败诊断且不重跑 Provider；Responses 工具参数区分未完成展示、最终对象参数与协议失败；诊断通过独立版本化附件写入并兼容旧 v1/v2 读取；日志、trace 与 Renderer 复用同一有界投影。
- 验证：定向测试见 [TASK-0646](../tasks/TASK-0646-provider-failure-diagnostics.md)，AI 203 项、Runtime Core 115+49 项、Runtime Node conversation 130 项、存储 69 项、Agent 82 项、Coding Agent 76 项、桌面端 137 项均通过；`bun run check` 的本次文件 lint/类型/守卫通过，总门禁仅剩此前提交 `7e911c7a5` 的既有声明头、`compaction.test.ts:193` TS4104 与 `TASK-0642` 分支元数据问题。
- 未运行与未决：未运行 impact/全量测试、真实 Desktop/Provider/会话/实机/UI 验证；网关原发故障未决，不据合成数据关闭。快照不承载新诊断、Legacy 导入拒绝带新诊断消息，详见 TASK-0646 的未决与风险。
