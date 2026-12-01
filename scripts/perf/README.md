<!-- Copyright The Open Forge contributors. -->

# Desktop 资源基线脚本（TASK-0448）

为 PLAN-0029 各阶段提供可复算的 Desktop 分进程资源基线：启动耗时、空闲内存、N 会话内存（main / renderer / gpu / utility / other），以及大仓遍历与 `rg` 搜索耗时 p95。

| 文件 | 作用 |
|---|---|
| `baseline-stats.mjs` | 纯函数：nearest-rank 百分位、汇总、波动评估、进程表解析与分类、日志标记解析、数据目录隔离判定 |
| `desktop-baseline.mjs` | CLI：启动 Desktop、采样、扫描计时、写 JSON |
| `*.test.mjs` | 解析与汇总逻辑单测 |

## 前置条件

- 运行会启动真实 Electron，属于 UI/真实运行验证，**必须先取得当前任务授权**。
- 先构建 Desktop（dev 形态需 `apps/desktop/dist/main/index.js` 与 renderer 产物），或准备好打包后的可执行文件。
- 脚本不设置 `VETTA_DESKTOP_DEV_URL`，dev 形态从 dist 加载 renderer，不需要 dev server。
- `--sessions > 0` 需要交互终端：脚本暂停，由操作者在被测窗口里手工打开会话后回车。

## 命令

单测（仓库 Node runner）：

```bash
bun scripts/quality/run-vitest.mjs --run scripts/perf/baseline-stats.test.mjs scripts/perf/desktop-baseline.test.mjs
```

性能脚本测试也包含在 `bun run test:quality` 中；仅变更 `scripts/perf` 时，`test:changed` 会选择这份质量套件。
CLI 收到 SIGINT / SIGTERM 时等待当前进程树清理完成，再分别以 130 / 143 退出；重复信号共用同一次清理。

测量（需授权）：

```bash
# dev 形态，默认 3 次，扫描本仓（bash / Git Bash；PowerShell 用 "$env:TEMP\of-perf-baseline"）
node scripts/perf/desktop-baseline.mjs --data-dir "${TMPDIR:-/tmp}/of-perf-baseline"

# 打包形态，5 次，2 个会话，固定样本仓库
node scripts/perf/desktop-baseline.mjs --runs 5 --sessions 2 \
  --app "C:/Program Files/Open Forge/Open Forge.exe" \
  --data-dir "D:/perf/of-baseline" --scan-root "D:/samples/large-repo" --out "D:/perf/baseline.json"
```

`--help` 列出全部参数（另有 `--keyword`、`--startup-timeout-ms`、`--idle-ms`、`--max-relative-range`）。

## 数据目录隔离

- `--data-dir` 必填，必须是绝对路径。不得与 `~/.openforge`、`~/.vetta`、`~/.openforge-dev`、`~/.openforge-ui-verify`、当前 `VETTA_HOME` / `VETTA_CONFIG_DIR`、Electron 默认 userData 根（`%APPDATA%`、`~/Library/Application Support`、`$XDG_CONFIG_HOME`）、仓库根互相包含；不得等于或包含用户主目录、`%LOCALAPPDATA%`。按符号链接解析后的真实路径（Windows 下同时展开 8.3 短名）再判一次。
- `--scan-root` 使用同一套判定（仓库根除外，允许扫描本仓），不得落在上述真实状态根内。
- 目录须为空或带 `.openforge-perf-baseline` 标记（本脚本创建过）。
- 每次运行使用 `<data-dir>/baseline-<stamp>/run-k/` 下的 `vetta-home`、`electron-user-data`、`home`。子进程环境删除全部 `VETTA_*`、`ELECTRON_*` 与 `NODE_OPTIONS`，再设置 `VETTA_HOME`、`VETTA_DESKTOP_USER_DATA_DIR`、`HOME`；Windows 另设 `USERPROFILE`、`APPDATA`、`LOCALAPPDATA`，Linux 等另设 `XDG_CONFIG_HOME`、`XDG_DATA_HOME`、`XDG_CACHE_HOME`、`XDG_STATE_HOME`，都指向本次运行的 `home` 下，macOS 不额外设置。
- Electron userData 的实际隔离靠 `--user-data-dir`：`VETTA_DESKTOP_USER_DATA_DIR` 只由 `apps/desktop/scripts/run-dev-electron.mjs` 读取并转成该开关，Desktop 主进程不读它。单实例锁按 userData 区分，不会与用户正在运行的 Desktop 冲突。
- Windows 在根进程仍存活时用 `taskkill /T` 结束整棵树（该 PID 尚未退出）。根进程已退出后，以及 POSIX 的补杀，只结束命令行非空、且命令行与创建时间都和记录一致的进程，防止 PID 复用误杀。POSIX 的进程组信号在根进程已退出且无已记录存活进程时不再发送。
- 日志只从隔离的 `vetta-home/desktop-app/logs/main/` 读取；输出中主目录前缀替换为 `~`，进程命令行不写入输出。

## 输出字段

| 字段 | 内容 |
|---|---|
| `units` | 时长 `ms`，内存 `bytes` |
| `machine` | 平台、OS 版本、架构、CPU 型号与逻辑核数、总内存 |
| `commit` | `sha` 与已跟踪文件改动数 `trackedChanges` |
| `app` | 形态 `dev-dist` / `packaged`、路径、Electron 版本（dev 形态） |
| `tools` | 运行时、进程采样方式、`rg` 版本 |
| `parameters` / `isolation` | 本次参数与隔离方式 |
| `eventLoopDelay` | 固定为 `{ available: false, reason }` |
| `runs[]` | 每次运行：`startup`（`method`、`externalMs`、`internalDurationMs`、`firstRendererObservedMs`、`contentPaint`）、`idle` / `sessions` 的逐进程原始样本与 `byType` 聚合、扁平 `metrics`、`cleanup.leftoverProcessCount` |
| `runs[].metrics` | 启动按方法分键：`startup.<method>.externalMs`、`startup.<method>.internalDurationMs`，另有 `startup.firstRendererObservedMs`；不同方法的数值不混入同一指标 |
| `summary` | `mergeRuns` 结果：每个指标的 `{ n, min, p50, p95, max, mean }`、相对极差波动 `variation`、启动方法计数 `startupMethods` |
| `scan` | `walk` 与 `search` 的原始样本 `samplesMs`、总汇总，以及 `firstRest`（首轮 cold 与后续 warm summary） |

启动方法：

- `log-marker:content-frame-visible` 首选：从启动子进程到日志里 "renderer content frame visible" 时间戳的外部耗时。
- `log-marker:content-paint-skipped-hidden`：隔离测量常从隐藏窗口启动，renderer 已完成内容提交屏障但跳过实际绘制；它代表 harness 就绪，不代表用户看见了内容。
- `log-marker:boot-frame-visible` / `log-marker:boot-paint-skipped-hidden`：没有内容信号时退到 boot 帧或 boot 隐藏跳过信号。
- `first-renderer-process`：没有可用日志时的近似值。

`internalDurationMs` 是 Desktop 日志自报的 `durationMs`，起点是主进程注册完协议、开始准备会话与创建窗口之前（`main.ts` 中 `rendererBootStartedAt` 的重置点），不含 Electron 启动与 app ready 之前的时间。

控制台按方法分别输出启动 p50 / p95。

## 已知限制

- 事件循环延迟无外部读取通道，本任务不改 Desktop 运行时，需另拆埋点 Task。
- 每次运行都是全新 userData，测的是首启冷状态，不代表日常热启动。GUI 模式会初始化主进程遥测，其是否发起网络请求未核实；打包形态在 app ready 后后台检查一次更新，dev 形态不检查。两者都可能影响启动与空闲数值。
- POSIX 的 `ps` 没有私有内存列，`privateBytes` 为 `null`，聚合时不汇总私有字节。只有 Windows 的 `PrivatePageCount`（提交的私有字节）可用，两平台的工作集也不完全等价。
- 启动时间点靠轮询，分辨率等于一次进程表查询加 250ms；Windows 的 CIM 查询本身约需数百毫秒。日志时间戳精确到 ms，跨进程时钟同源。renderer 进程已出现后只为更精确日志标记再等 12s（覆盖 renderer 自身 10s paint timeout 与 IPC/轮询余量，可用 `--fallback-log-grace-ms` 调整），避免日志埋点失效时每轮空等完整 startup timeout。
- 会话数由操作者手工打开，不自动化；会话内存受操作内容影响。
- 首次遍历通常偏慢；`firstRest.firstMs` 保留首轮样本（通常更接近冷缓存，但跨平台不保证 OS cache 已清空），`restSummary` 只汇总后续样本。遍历跳过 `.git`、`node_modules`；`rg` 遵循 `.gitignore`，两者口径不同。
- 波动阈值 `--max-relative-range` 只用于标注，不是承诺指标；单机数值不能写成承诺。

## Desktop 扫描趋势比较

`desktop-scan-compare.mjs` 比较两份 `desktop-baseline.mjs` JSON 报告中的扫描 warm 样本，输出 `stable` / `improved` / `regression` verdict：

```bash
node scripts/perf/desktop-scan-compare.mjs --baseline old.json --current new.json --out compare.json
```

采集前必须保证 `PATH` 上可用 `rg`；测量显式使用 `--no-config`，避免用户级 ripgrep 配置改变搜索范围；比较器只要求两份报告参数一致；若任一份缺少该参数或参数不一致会拒绝。为消除用户配置污染的不确定性，建议使用同一版本采集脚本重新生成两份报告。比较前会校验运行时、机器平台/CPU/内存、扫描根、关键词、样本数、遍历文件与目录数、`rg` 版本/参数/匹配数一致；任一不一致说明负载不可比，直接拒绝；计数一致仍不能证明文件内容未变，因此趋势对比应使用内容固定的 scan root 夹具。baseline 输出会脱敏主目录路径；跨账号且路径都显示为 `~/...` 时无法区分同名目录，应避免跨账号比较。首轮 `firstMs` 受 OS cache 是否已预热影响，不能可靠代表冷缓存，因此只校验形状、不参与 verdict；趋势只比较 warm rest summary 的遍历与搜索 p50，默认容差 20%，可用 `--tolerance` 调整。回归默认退出 1，`--report-only` 只输出报告。

## Desktop 启动与内存趋势比较

`desktop-resource-compare.mjs` 比较两份 `desktop-baseline.mjs` JSON 报告中的启动耗时和内存 p50，输出 `stable` / `improved` / `regression` verdict：

```bash
node scripts/perf/desktop-resource-compare.mjs --baseline old.json --current new.json --out compare.json
```

比较前会校验机器平台/CPU/内存、脚本运行时、进程采样方式、应用形态/路径/Electron 版本（打包版当前只能记录 `null`，无法识别同路径替换后的运行时变化）、运行次数、会话数、idle/startup 采样参数、隔离环境开关、启动测量方法一致；任一不一致说明测量环境或负载不可比，直接拒绝。两次报告的 commit 预期不同，不参与一致性校验。baseline 输出会脱敏主目录路径；跨账号且应用路径都显示为 `~/...` 时无法区分同名目录，应避免跨账号比较。

启动指标包括实际启动方法的 external/internal p50 与可用的 first-renderer p50；内存指标包括 idle 各进程类型和 total 的 working set p50、平台可用时的 total private bytes p50。`--sessions > 0` 采集的报告还会比较会话状态下的同类内存指标。进程计数不是性能指标：任一类型计数在同一报告多次运行间漂移，或两份报告计数不同，都说明进程负载不可比并拒绝比较。空进程类型的 zero-zero 内存指标不参与 verdict。启动耗时趋势默认容差 20%，可用 `--tolerance` 调整。POSIX 的 working set 包含共享页且受系统内存状态影响，内存趋势默认使用更宽的 50% 容差，可用 `--memory-tolerance` 调整；该容差只表示噪声容忍，不是性能承诺。回归默认退出 1，`--report-only` 只输出报告。

## Terminal 输出洪水基准

`terminal-output.bench.mjs` 借鉴 pi-desktop managed-process flood 的压测思路，用确定性小块输出洪水测量 Desktop 主进程 terminal 尾部 ring buffer 的 push/replay 成本。它不启动 PTY 或 Electron，只量化缓冲算法本身；正确性 oracle 校验尾部内容、截断标记与 clear 复位，失败直接非零退出。

```sh
node scripts/perf/terminal-output.bench.mjs --out /tmp/terminal-output.json
node scripts/perf/terminal-output.bench.mjs --holdout
```

核心结果：`floodPushMedianMs`、`floodPushPerChunkMedianMs`、`replayMedianMs` 与夹具 `retainedCount/retainedLength`。报告同时记录机器平台/CPU/内存与 Node 运行时。`--holdout` 只改变块数与块长，用于避免按固定夹具调参。

`terminal-output-compare.mjs` 比较两份报告，要求机器、运行时与夹具形状完全一致，再按 flood push / replay median 输出 `stable` / `improved` / `regression` verdict；默认容差 25%，回归默认非零退出，`--report-only` 只生成报告。

```sh
node scripts/perf/terminal-output-compare.mjs   --baseline /tmp/terminal-base.json --current /tmp/terminal-current.json   --out /tmp/terminal-compare.json
```


## Terminal 输出事件 fanout 基准

`terminal-session-fanout.bench.mjs` 用确定性同步小块洪水测量 `TerminalSession` 合批后的订阅事件数、字节顺序 hash、replay 尾部 oracle 与退出前 flush；不启动 PTY/Electron。它验证的是主进程事件 fanout 行为，不替代真实 PTY 集成压测。

```sh
node scripts/perf/terminal-session-fanout.bench.mjs --out /tmp/terminal-fanout.json
node scripts/perf/terminal-session-fanout.bench.mjs --holdout
```

核心结果：`emitMedianMs`、`drainMedianMs`、`dataEventCountMedian`、`fanoutCompressionRatio` 与 `maxDataEventLength`；正确性要求所有字节恰好到达一次、顺序 hash 匹配、事件压缩至少 20x、退出前 pending tail 先 flush。`--holdout` 只改变块数与块长，用于避免按固定夹具调参。


## Terminal 真实 PTY 输出洪水基准

`terminal-pty-flood.bench.mjs` 用 `node-pty` 直接 spawn 当前 Node 可执行文件运行临时脚本（不经过 shell，也避免 Windows 命令行 quoting）同步写入确定性小块洪水，测量真实 PTY raw 事件数、`TerminalSession` 合批后事件数、完成哨兵、replay 精确 raw-chunk oracle、退出顺序与事件循环心跳。它覆盖真实 PTY 边界，但不覆盖交互 shell、renderer IPC 或 xterm 渲染。

```sh
node scripts/perf/terminal-pty-flood.bench.mjs --out /tmp/terminal-pty-flood.json
node scripts/perf/terminal-pty-flood.bench.mjs --holdout
```

核心结果：`drainMedianMs`、`rawPtyDataEventCountMedian`、`sessionDataEventCountMedian`、`sessionVsRawEventRatio`、`writeToSessionCompressionRatio`、`heartbeatDelayMedianMs/MaxMs`。正确性要求子进程 exitCode 为 0、输出都在退出事件前送达、session 事件数不超过 raw PTY 事件数、replay 与按真实 raw chunk 模拟的 ring buffer 完全一致；子进程把每个 fixture chunk 写成短于 120 列 PTY 宽度的一行，避免终端自动换行在原始流中引入“重印边界字符+控制序列”的屏幕语义；fixture filler 使用无连续重复字符的循环字母表，避免终端 repeat-character 压缩干扰线性传输 oracle；所有平台先用成熟库 `strip-ansi` 与可打印字符过滤规范化 ConPTY/终端控制序列和行分隔符，再要求 fixture payload/hash 精确匹配；额外重复、缺字或乱序都会失败。`--holdout` 改变块数与块长，用于避免按固定夹具调参。

## Terminal 交互 shell PTY 基准

`terminal-pty-interactive.bench.mjs` 用生产 shell 解析与终端环境构造函数启动真实交互 shell（额外剔除明显凭据变量），经过 `TerminalSession` 写入变量拼接命令和 `exit`，测量启动后立即写入命令到完整 token 输出的端到端延迟、tail+exit 收尾总耗时、tail 到达后的 exit 耗时、输出/退出顺序、exitCode 与事件循环心跳；该 token 指标包含 shell 启动和隔离 rc 初始化成本；为避免污染用户历史，benchmark 使用一次性 HOME，不测量真实个人配置带来的额外启动延迟。输入 echo 不含完整 token；规范化输出必须恰好包含一次，否则非零退出。它覆盖交互 shell 边界，但不覆盖 renderer IPC 或 xterm 渲染。

```sh
node scripts/perf/terminal-pty-interactive.bench.mjs --out /tmp/terminal-pty-interactive.json
node scripts/perf/terminal-pty-interactive.bench.mjs --holdout
```

`terminal-session-compare.mjs` 比较两份 fanout、真实 PTY 洪水或交互 shell PTY 报告，要求报告类型、机器、运行时/工具版本（交互报告含 shell 二进制 SHA-256）与夹具形状一致；fanout 比较 `emitMedianMs`、`drainMedianMs`、`dataEventCountMedian`，真实 PTY 洪水比较 `drainMedianMs`、`sessionDataEventCountMedian`，交互 shell 比较 `startupTokenMedianMs`、`tailExitMedianMs`、`dataEventCountMedian`，输出 `stable` / `improved` / `regression`。默认容差 25%，回归默认非零退出，`--report-only` 只生成报告；raw PTY 分块数、post-tail exit 亚毫秒噪声和 heartbeat 偶发值只作上下文，不作为 verdict 指标。

```sh
node scripts/perf/terminal-session-compare.mjs   --baseline /tmp/terminal-fanout-base.json --current /tmp/terminal-fanout-current.json   --out /tmp/terminal-session-compare.json
```

## 会话历史增量读取基准

`session-history.bench.mjs` 借鉴 pi-desktop `bench-sessions` 的大会话测量方式，针对 Open Forge native conversation 目录索引、整份解析、缓存命中与 append-only 增量读取输出机器可读 `METRIC` JSON。夹具生成和正确性 oracle 不计入计时；`--holdout` 只改变尺寸与载荷，用于避免按固定夹具调参。

```sh
node scripts/perf/session-history.bench.mjs --sessions 24 --turns 240 --repeats 7 --out /tmp/session-history.json
node scripts/perf/session-history.bench.mjs --sessions 24 --turns 240 --repeats 7 --holdout
```

核心结果：`listColdMs/listWarmMedianMs`、`wholeReadMedianMs`、`unchangedCacheMedianMs`、`incrementalReadMedianMs`、`incrementalSpeedup` 与 `verdict`。正确性自验包含 unchanged history identity 与 incremental projection deep-equal fresh whole read；失败会直接非零退出。小夹具中增量读取可能低于整读收益，`investigate` 不必然代表生产回归，应按文件尺寸和趋势判断。

## 会话历史趋势比较

`session-history-compare.mjs` 比较两份 `session-history.bench.mjs --out` JSON，按指标方向与相对容差输出 `stable` / `improved` / `regression`。它要求 `sessions`、`initialTurns`、`finalTurns`、`fileSizeBytes` 与 `holdout` 完全一致，避免把不同夹具或不同序列化形状误报为性能变化；比较通常应在同一台机器、相近负载下进行；小夹具的亚毫秒噪声很大，趋势判断应使用默认或接近默认尺寸的夹具。

```sh
node scripts/perf/session-history.bench.mjs --out /tmp/session-base.json
# 修改实现后再测一次
node scripts/perf/session-history.bench.mjs --out /tmp/session-current.json
node scripts/perf/session-history-compare.mjs \
  --baseline /tmp/session-base.json --current /tmp/session-current.json \
  --tolerance 0.1 --out /tmp/session-compare.json
```

比较指标：`listWarmMedianMs`、`wholeReadMedianMs`、`unchangedCacheMedianMs`、`incrementalReadMedianMs`、`finalWholeReadMedianMs`（越低越好）与 `incrementalSpeedup`（越高越好）。输出为 `METRIC session-history-compare ...`；任一指标回归时总体为 `regression` 且默认退出码为 1，`--report-only` 只生成报告不失败。容差只表示噪声/波动容忍，不是性能承诺。

## Markdown 渲染趋势比较

`markdown-render-compare.mjs` 比较两份 `apps/desktop/scripts/markdown-render.bench.mjs` 写出的 JSON，按场景分别评估 `reactRenderMs`、`p95CommitMs`、`parseRuns` 与 `parsedCharacters`（均越低越好），输出 `METRIC markdown-render-compare ...` 和总体 `stable` / `improved` / `regression`。时间指标默认使用 25% 相对容差；`parseRuns` / `parsedCharacters` 也受渲染器自适应快照批次影响，同样只按容差作为工作量证据。`commits` 受浏览器调度和 React 批处理时机影响，不参与 verdict。

```sh
node apps/desktop/scripts/markdown-render.bench.mjs /tmp/markdown-base.json
# 修改实现后再测一次
node apps/desktop/scripts/markdown-render.bench.mjs /tmp/markdown-current.json
node scripts/perf/markdown-render-compare.mjs \
  --baseline /tmp/markdown-base.json --current /tmp/markdown-current.json \
  --tolerance 0.1 --out /tmp/markdown-compare.json
```

报告必须已通过正确性 oracle；比较要求 `browser`、`browserChannel`、`mode`、场景集合以及每个场景的 `sourceCharacters` / `updates` 完全一致。系统 Chrome 自动升级后应重新采集基线，不要把浏览器版本差异误报为应用性能变化。任一指标回归时总体为 `regression` 且默认退出码为 1，`--report-only` 只生成报告不失败。容差只表示噪声/波动容忍，不是性能承诺。
