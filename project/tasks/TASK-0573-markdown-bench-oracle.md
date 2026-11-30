---
id: TASK-0573
type: task
status: verifying
priority: P2
owner: apps/desktop
source: rust-anything-harness-methodology
related_requirement: [REQ-0002]
execution: serial
branch: task/TASK-0573-markdown-bench-oracle
worktree: 主工作区串行
base_commit: 67c5237a9
read_paths:
  - apps/desktop/scripts/markdown-render.bench.tsx
  - apps/desktop/docs/markdown-rich-content.md
  - apps/desktop/scripts/markdown-render.bench.mjs
  - packages/theme-ui/src/markdown/tail-table.test.tsx
write_paths:
  - apps/desktop/scripts/markdown-render.bench.tsx
  - apps/desktop/docs/markdown-rich-content.md
  - apps/desktop/scripts/markdown-render.bench.mjs
  - apps/desktop/scripts/markdown-bench-report.mjs
  - apps/desktop/scripts/markdown-bench-report.d.mts
  - apps/desktop/scripts/markdown-bench-report.test.ts
  - apps/desktop/scripts/markdown-bench-browser.test.ts
  - project/tasks/TASK-0572-markdown-bench-browser-review.md
  - project/tasks/
  - .github/release-notes/
exclusive_paths: []
depends_on: [TASK-0571, TASK-0572]
conflicts_with: []
integration_status: pending
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# Markdown 基准正确性 Oracle

## 合同

借鉴 rust-anything 的 behavior-verification 方法：性能数字必须与正确性 oracle 同报。Markdown benchmark 的流式追加最终 DOM 必须与同输入一次性渲染等价；oracle 失败时 benchmark 非零退出，不允许只产出耗时。同步修补 PR69 Review 指出的诊断测试与任务来源记录缺口。

## 验收

- Given 三种 Markdown 夹具；When benchmark 完成；Then 每个场景报告最终流式 DOM 与 plain render 的等价结果。
- Given oracle 不匹配；When Node runner 校验结果；Then benchmark 非零退出并指出场景。
- Given 双浏览器缺失诊断测试；When 断言；Then 同时覆盖两类实际失败原因。

## 验证记录

- 定向：report/browser 8/8 通过。
- 实跑：system Chrome fallback 下 3 个场景 oracle 全部 pass。
- Review 修补：可见文本改用浏览器 innerText 比较，保留行内空格信号；9/9 定向通过，实跑 oracle pass，完整 check 通过。
