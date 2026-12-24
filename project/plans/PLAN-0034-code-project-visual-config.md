---
id: PLAN-0034
type: plan
status: verifying
priority: P1
requirement: REQ-0036
owner: desktop
created: 2026-12-15
updated: 2026-12-15
depends_on: []
related_requirement: [REQ-0036]
related_tasks: [TASK-0640]
---
<!-- Copyright The Open Forge contributors. -->

# Code 项目可视化配置与 JSON 导入导出

## 背景与目标

落实 [REQ-0036](../requirements/REQ-0036-code-project-visual-config.md)：Code 项目配置从「单文本域」升级为可视化表单，事实源改为项目 AI 工作区内带版本号的 `project-config.json`，`project-config.md` 降级为生成投影，并新增 JSON 导出/导入。用户已确认 schema 与口径（2026-12-15）：环境与服务器为可重复列表；Git 单仓库 ssh+https 双地址加 devMergeBranch/privateBranch；数据库并入「其他」自由文本；允许明文密码并改写提示文案。

## 当前事实

- 配置存储：`packages/runtime-desktop/src/code-project-ai-workspace-storage.ts` 的 `readCodeProjectConfig` / `writeCodeProjectConfig`（`project-config.md` 原子写）；工作区身份与目录键见 `code-project-ai-workspace.ts`（ADR-0153）。
- IPC 与 preload：`apps/desktop/src/main/ipc/projects.ts` 的 `READ_CODE_CONFIG` / `WRITE_CODE_CONFIG`；`DesktopProjectApi.readCodeConfig` / `writeCodeConfig`（`apps/desktop/src/preload/api-types/project.ts`）。
- UI：版块首页卡片「···」→ 项目配置；`useAllstarProjectConfig`（generation 防竞态、dirty、状态机）+ `AllstarProjectConfigDialog`（单 Textarea，模板作 placeholder）；文案 `allstarDev.projectConfig.*`（zh/en `project.json`），现隐私提示为「请勿填写密码、Token、私钥等机密」。
- 消费侧：`resolve-session-config.ts` 装配「按需读取 project-config.md（不可信参考）」提示；`coding.md` 有配置来源优先规则；eform-craft 预设消费私有分支名与远端地址；eform-demo 预设消费部署参考值（服务器地址、前端资源目录、测试环境地址）与共享文件夹。
- 版本基线：`apps/desktop/package.json` 0.1.5；发布说明碎片已有 v0.1.5 / v0.1.6 目录。

## 候选方案与取舍

1. **JSON 事实源 + md 生成投影**：采纳。导出/导入、结构校验与可视化编辑都落在 JSON 上；md 投影让 Prompt 与 eform 预设的「读 project-config.md」合同零变化；回滚后两份文件并存、行为可恢复。代价：md 变投影，手改语义变化。
2. **md 事实源，表单解析/回写分节**：否决。自由文本往返脆弱（parse-back 保真差），「生成文件不手改」红线仍会把 md 推向标记化；导入 JSON 照样要一层映射。
3. **双事实源（文本模式与可视化模式并存）**：否决。两条写路径与同步问题，重演 projects IPC 注释里「两条并行写路径」的教训。
4. **种子迁移时机**：采纳「打开时计算、首次保存/导入落盘」——未动过配置的项目零写入；否决「ensure 工作区即种子化」（配置从未被碰的项目也会产生 JSON，会话装配期变吵）。
5. **导入形态**：采纳「v1 对象 + legacy 数组（按节名映射）」双接受，覆盖用户今天手写进文本域的形态；否决「仅 v1」（逼存量用户先手工转格式）。

## Schema（v1）

```jsonc
{
  "version": 1,
  "git": {
    "sshUrl": "git@codeup.aliyun.com:.../CustomDev.git",
    "httpsUrl": "https://codeup.aliyun.com/.../CustomDev.git",
    "devMergeBranch": "dev",
    "privateBranch": "121003"
  },
  "environments": [
    { "name": "test", "url": "http://192.168.1.193:16200/home",
      "username": "chenxvhua", "password": "..." }
  ],
  "servers": [
    { "name": "test server", "os": "windows", "host": "192.168.1.193",
      "username": "Administrator", "password": "...",
      "distFolder": "C:/Environment/Project/ai_mes/web-ui/custom-dev/",
      "sharedFolder": "Z:/" }
  ],
  "notes": ""
}
```

- legacy 数组映射：`name: "git repository"` → `git`（`address` 按 scheme 归类：ssh 形态 → `sshUrl`，https → `httpsUrl`，不依赖顺序）；`"test environment"` → `environments`；`"test server"` → `servers`（`type`→`os`、`ip`→`host`、`theLocalSharedFolder`→`sharedFolder`）；未知节与未识别键留给用户审阅，不自动放入 `notes`。
- 校验为运行时收窄（边界 `unknown` 收窄或报错，不新增 `any`）；未知 `version` 给明确提示。
- md 投影渲染：分节 Git 配置 / 测试环境 / 测试服务器 / 其他，空节省略；「其他」节仅包含用户主动保存的 `notes`，不含未经审阅的旧正文。投影与导出都省略结构化密码；JSON 和原文备份仍可被当前项目的 Agent 文件工具读取。投影写入与目标相同则跳过。

## 阶段

1. **存储层**：`packages/runtime-desktop` 新增 `project-config.json` 读写、schema 校验、md 投影渲染与种子迁移（legacy 数组 / 自由文本）；原子写复用现有 temp+rename 模式。
2. **主进程与 preload**：扩展 `ipc/projects.ts` 与 `DesktopProjectApi`——结构化读/写、导出（原生保存对话框）、导入（原生打开对话框 + 校验结果 envelope）；导出/导入沿用 `ProjectExportError` 风格（error code + message，渲染端免 try/catch）。
3. **Renderer**：`useAllstarProjectConfig` 改造为结构化表单模型（行增删、dirty、字段级错误）；`AllstarProjectConfigDialog` 换可视化表单（分节 + 可重复行 + 「其他」文本域 + 导出/导入按钮）；raw 文本读写路径经 grep 确认无调用方后移除。
4. **文案与收尾**：i18n 中英（字段 label/placeholder、校验错误、新隐私提示、导出/导入状态；`template` 键按用途收敛或移除）；发布说明碎片；`check:quick` → impact 申请 → `check` 链；ADR（见下）。

## 不做什么

- 不执行配置、不连接服务（不自动 clone、不连库、无 Nacos 逻辑）。
- 不多仓库、不自定义键值、不做跨项目模板库。
- 不迁移旧 `.vetta/allstar/project-config.md`。
- 不改 `coding.md`、`resolve-session-config.ts` 提示、Team 提示与 eform 预设。
- 不改工作区身份、双根授权与生命周期语义。
- 不碰远程 git；不主动跑全量测试。

## 验证与回滚

- 存储/迁移/投影：runtime-desktop 单元测试（种子幂等、legacy 映射、自由文本无损、原子写、相同跳过）。
- IPC/preload：新通道合同测试（往返、错误 envelope、导入非法不部分写入）。
- Renderer：对话框常见路径测试（打开 → 编辑 → 增删行 → 保存 → 重开 → 导出 → 导入），按新功能测试规则从卡片菜单入口进入。
- 合同零变化：agent-modes、model-call-frame、resolve-session-config 测试不改而保持绿。
- 链：改动文件 `bun run check:quick` → impact 测试申请 → 收尾 `bun run check`。
- 回滚：旧版可继续读生成的 Markdown，也可按 ADR 从原文备份恢复迁移前内容。投影失败时保留恢复状态，导出不使用未完成版本；再次保存可重建投影。

## 升级信号

- 同一项目在两个会话或两台设备解析出不同 JSON → 身份或迁移分叉。
- eform 预设查「部署参考值」落空 → 投影分节标签或字段渲染变化。
- 用户频繁手改 md 并抱怨被覆盖 → 投影手改口径需重评（预览提示或只读标记）。
- 导入文件出现第三种手写形态 → 校验白名单需扩充。

## 需要的 ADR

- [ADR-0163：Code 项目配置以版本化 JSON 为事实源](../../docs/adr/0163-code-project-config-json-source.md) 记录投影、备份迁移、半成功恢复和凭据可见性。
