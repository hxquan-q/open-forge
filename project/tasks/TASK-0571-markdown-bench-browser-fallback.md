---
id: TASK-0571
type: task
status: verifying
priority: P2
owner: apps/desktop
source: performance-harness-baseline
execution: serial
branch: task/TASK-0571-markdown-bench-browser-fallback
worktree: 主工作区串行
base_commit: 4f52a0598
read_paths:
  - apps/desktop/scripts/markdown-render.bench.mjs
  - apps/desktop/docs/markdown-rich-content.md
  - project/research/RESEARCH-0042-streaming-markdown-render-perf.md
write_paths:
  - apps/desktop/scripts/markdown-bench-browser.mjs
  - apps/desktop/scripts/markdown-bench-browser.test.ts
  - apps/desktop/scripts/markdown-bench-browser.d.mts
  - apps/desktop/scripts/markdown-render.bench.mjs
  - apps/desktop/docs/markdown-rich-content.md
  - project/tasks/
  - .github/release-notes/
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Markdown 渲染基准浏览器回退

## 合同

性能基线实测发现本机未安装 Playwright 捆绑 Chromium 时，markdown benchmark 直接失败，必须手工知道 `VETTA_TEST_BROWSER=chrome`。harness 应在显式通道优先的前提下自动回退系统 Chrome，并在两者都缺失时给出可执行诊断。

## 验收

- Given 未设置 `VETTA_TEST_BROWSER` 且捆绑 Chromium 缺失；When 运行 benchmark；Then 自动尝试系统 Chrome。
- Given 显式设置 `VETTA_TEST_BROWSER`；When 启动失败；Then 不静默替换用户指定通道。
- Given 非“浏览器缺失”错误；When 启动失败；Then 不误判为可回退缺失。
- benchmark 仍可实际产出 Markdown render JSON。

## 验证记录

- 定向：`markdown-bench-browser.test.ts` 5/5 通过。
- 实跑：未设置 `VETTA_TEST_BROWSER` 时自动回退系统 Chrome，benchmark 产出 `browserChannel: "chrome"` 与三组 Markdown render 结果。
- 影响面：相关 harness 测试通过。
- 完整：`bun run check` 通过。
