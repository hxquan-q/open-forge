---
id: BUG-0229
type: bug
status: verifying
priority: P2
owner: lead
source: user-request
related_tasks: [TASK-0642]
created: 2026-12-16
updated: 2026-12-16
---

# 兼容流不返回 usage 时上下文归零或低估

OpenAI 兼容 SSE 正常返回文本并结束，但省略 usage 时，Runtime 将默认零视作实报，压缩也用这条回复作为零基准，漏算旧历史。预期显示使用估算，压缩从最近可信基准追加完整尾部。通过本地模拟流和历史锚点回归验证，无需真实 Provider。

两种 SSE 配置和两个压缩场景均已先红后绿。定向结果及未运行项见 [TASK-0642](../tasks/TASK-0642-missing-usage-context.md)；未运行实机验收或完整门禁。
