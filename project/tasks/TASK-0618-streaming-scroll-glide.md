---
id: TASK-0618
type: task
status: done
priority: P2
owner: apps/desktop
requirement: []
source: upstream-sync
related_requirement: []
related_plan: []
related_tasks: [TASK-0617]
related_issues: []
related_bugs: []
execution: serial
branch: task/TASK-0618-streaming-scroll-glide
worktree: 主工作区串行
base_commit: 05775bdda
read_paths:
  - AGENTS.md
  - apps/desktop/AGENTS.md
  - apps/desktop/DESIGN.md
  - apps/desktop/docs/user-language-ui.md
  - apps/desktop/docs/composable-ui-components.md
  - docs/dev/agent-rules/testing.md
  - docs/dev/agent-rules/delivery.md
  - apps/desktop/src/renderer/shared/components/message-feed/useMessageFeedScrollModel.ts
  - apps/desktop/src/renderer/shared/components/message-feed/useMessageFeedScrollModel.test.tsx
write_paths:
  - apps/desktop/src/renderer/shared/components/message-feed/useMessageFeedScrollModel.ts
  - apps/desktop/src/renderer/shared/components/message-feed/useMessageFeedScrollModel.test.tsx
  - .github/release-notes/fragments/v0.1.6/task-0618-streaming-scroll-glide.md
  - project/tasks/TASK-0618-streaming-scroll-glide.md
  - project/tasks/README.md
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-12-02
updated: 2026-12-02
---
<!-- Copyright The Open Forge contributors. -->

# 流式输出滑动跟随底部

## 合同

- 来源与目标：适配上游 `d3482045c` 的核心行为。流式回复每增长一行时，当前 Virtuoso 总高度回调会把视口瞬间贴到底，整屏文字看起来一行一跳；改为按时间衰减平滑滑到底。
- 输入 → 输出：流式 active 且用户处于跟随底部状态、内容增长小于一屏 → 视口按时间衰减逐帧接近底部，约 200ms 滑完一行；一次增长超过一屏 → 直接贴底；高刷新率屏幕 → 推进频率限制在约 60 次/秒。
- 做 / 不做：只改消息 feed 滚动模型的跟随策略与测试；不引入上游额外「回到底部」按钮、快捷键、持久化或新 UI 文案。
- Given / When / Then：Given 用户已在底部且流式输出新增 24px；When 总高度变化；Then 首帧只前进小段并单调接近，320ms 内到底。Given 新增高度超过一屏；Then 第一帧直接到底。Given 120Hz 帧间隔；Then 推进次数约为帧数一半。Given 用户向上浏览历史；Then 不恢复自动跟随。
- 保留：会话滚动位置缓存、向上滚动停止跟随、向下回到底部恢复、initial target、indexOffset、resize/布局变化贴底、状态捕获节流和现有虚拟列表合同。
- 验证：先红后绿 useMessageFeedScrollModel 定向测试，`test:impact`，跨包 `test:changed`，完整 `bun run check`。
- 人工验收：Runtime Canary 或真实 Desktop 流式回复期间观察底部跟随平滑，Console/Network 无错误。

## 交付

- 实际修改与验证：实现时间衰减滑动跟随、超过一屏直接贴底、约 60 次/秒推进上限，并在流式期间停用 Virtuoso followOutput 的瞬间贴底；配套 4 个回归测试。先红后绿：新增 3 个行为测试按预期失败；实现后定向 20/20 通过。`test:impact`：direct 20/20、related 200/200 通过。桌面全量 6999/6999 通过（7 skipped）。完整 `bun run check` 通过。首次跨包 `test:changed` 在既有 `cloud-boundary` 5s 并发超时点失败 1/7006，桌面全量独立复跑通过；跨包 `test:changed` 复跑通过。
- 评审与集成：PR #127 已集成 xquan（merge `272ced4e6`）。CI 8/8 通过（packaged E2E 按范围 skipped），Devin Review 无发现、无阻断。
- 未运行与风险：Runtime Canary Fresh Desktop 已完成真实会话验收：连续多轮确定性回复使 Virtuoso 溢出后发送测量消息，最终 `scrollTop=target=1064`、距离 0，`pageErrors/consoleErrors/failedRequests` 均为空。测量中用户回声插入与流式结束后的最终重测仍有贴底动作，流式期间观察到小步推进；像素级速度合同由单元测试覆盖。
- 发布：未授权。
