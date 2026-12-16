---
id: TASK-0642
type: task
status: verifying
priority: P2
owner: lead
source: user-request
related_bugs: [BUG-0229]
execution: serial
branch: chenxvhua
integration_status: pending
created: 2026-12-16
updated: 2026-12-16
---

# 缺失 usage 的上下文估算

- 归属：Compatibility；当前数字用量形状及存量会话仍可读取。
- 给定模拟兼容流正常结束但无 usage，完成事件的供应商输入应为未知，后续事件不应清零；压缩用最近可信基准加完整尾部，没有基准时估算整段。
- 保留真实零、非零、缓存分项和费用语义；不修改圆环正常口径、图片估算、压缩阈值。不接触真实运行实例、状态目录或 Provider。
- 串行写入；先跑旧版回归，再跑定向测试和必要检查；按用户授权不跑完整 check、impact 或全量测试。

## 交付证据

- 保留数字用量对象，添加可选 `usageReporting: "reported"`；不把缓存详情当成用量标记。不把 `usage` 改为可空，避免破坏消息、费用和缓存消费合同。旧全零不迁移，可靠的非零计数仍可作基准。
- 旧版两种模拟 SSE 配置均复现最终上下文归零；两个压缩用例都只算出尾部 1 token。修复后六个定向测试文件 77 项通过、2 项按现有条件跳过；覆盖显式零、缓存分项与历史重载。
- AI 包定向构建、改动 TypeScript 文件 Biome 检查、`git diff --check` 和发布说明专用校验通过；发布校验仅提示已发布正文的存量风格警告。
- 按用户要求不跑完整 check、impact、全量或实机；用户随后要求在当前分支仅做本地提交，不集成、不推送。未发布；说明暂存于 v0.1.6 发布碎片，v0.1.5 已发布正文不变。
