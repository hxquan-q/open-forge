---
id: TASK-0574
type: task
status: done
priority: P2
owner: scripts/perf
source: rust-anything-harness-methodology
related_requirement: [REQ-0002]
execution: serial
branch: task/TASK-0574-scan-cold-hot-baseline
worktree: 主工作区串行
base_commit: 25abef027a07e022aa254895dc1982772d42ccb9
read_paths:
  - scripts/perf/desktop-baseline.mjs
  - scripts/perf/desktop-baseline.test.mjs
  - scripts/perf/README.md
write_paths:
  - scripts/perf/desktop-baseline.mjs
  - scripts/perf/desktop-baseline.test.mjs
  - scripts/perf/README.md
  - project/tasks/
  - .github/release-notes/
exclusive_paths: []
depends_on: []
conflicts_with: []
integration_status: integrated
created: 2026-11-30
updated: 2026-12-14
---
<!-- Copyright The Open Forge contributors. -->

# 扫描基线冷热拆分

## 合同

desktop baseline README 已明确“冷/热缓存未区分”。遍历与 rg 搜索默认重复至少 3 次，第一次通常是冷缓存，后续是热缓存；输出应显式拆分 cold 与 warm summary，避免冷样本抬高 p50/p95，也避免优化者误把首轮成本当成稳定态。

## 验收

- Given 多样本扫描；When 输出 JSON；Then 同时保留原始 samples、首个 cold 样本和 warm 样本汇总。
- Given 只有一个样本；When 拆分；Then cold 有值、restSummary 为 null。
- Given 空或非法样本；When 调用纯函数；Then 明确抛错。

## 验证记录

- 定向：desktop-baseline 14/14 通过。
- 影响面：质量/perf harness 891/891 通过。
- 完整：`bun run check` 通过；Review 修补后 15/15 定向通过并再次完整通过。

## 2026-12-14 收尾
- 静态审视：本 Task 的定向测试、影响面与门禁证据已在交付记录中齐备；未运行项均为范围外已知限制或需单独授权的外部流程（非工程完成条件），据此收尾。
- 状态：verifying → done，integration_status → integrated，updated → 2026-12-14。发布说明沿用既有归属（未改已发布正文、未升版本）。
- 未据此宣称真实模型/实机验收已完成；未推送、未发布。
