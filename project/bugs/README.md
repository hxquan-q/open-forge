<!-- Copyright The Open Forge contributors. -->
# Bugs

这里记录已确认的缺陷、性能回退和可靠性问题。详细规则见 [`../CONVENTIONS.md`](../CONVENTIONS.md)，模板见 [`templates/bug.md`](templates/bug.md)。每个 Bug 必须能回答：

```text
用户做了什么？
实际发生什么？
应该发生什么？
如何稳定复现？
根因证据是什么？
哪一个测试会在旧实现失败？
```

## 当前 Bug

| ID | 标题 | 状态 | 优先级 | 关联计划 |
|---|---|---|---|---|
| `BUG-0231` | [Provider 失败被会话写入错误掩盖](BUG-0231-provider-failure-persistence.md) | verifying | P1 | — |
| `BUG-0230` | Windows 电脑操作桌面图标名称被误过滤为 `[unnamed]`；已修，定向测试通过，待用户验收 | verifying | P2 | PLAN-0031 |
| `BUG-0229` | 兼容流不返回 usage 时上下文归零或低估 | verifying | P2 | — |
| `BUG-0228` | 插件团队主控拿不到插件内文档：提示词里的相对链接无解析基准，只能全盘搜索；装配期已改写为绝对路径并附资源根；121003 实跑中主控按绝对路径直接 Read，无全盘搜索，验收通过 | done | P1 | — |
| `BUG-0227` | `doc_to_pdf` Windows 假成功：仅看进程退出码不校验产物落盘；测试红转绿；用户 2026-12-14 实跑验收通过 | done | P1 | — |
| `BUG-0226` | demo 未集成即出替换卡；已补授权暂停与合并后构建前置，21/21；121003 的 CT 轮按「提交 → 合入 dev → 从合并候选构建 → 覆盖共享目录 → 菜单 553」顺序交付，旧形态未再出现，验收通过（未授权分支未构造） | done | P1 | PLAN-0033 |
| `BUG-0225` | 完成通知双向回声循环已加任务级责任边界；服务旧红新绿、243 项定向通过，完整 check 仅存量豁免/发布记录阻断，待实机验收 | verifying | P1 | — |
| `BUG-0224` | 已启用的自主控制器适配器配置绑定特定开发机路径；用户要求先记录、暂不修改 | investigating | P2 | PLAN-0019 |
| `BUG-0223` | 仓库文档与云效初始化脚本引用开发机路径；完整 Code 审计报告与复核材料已入仓，待用户验收；控制器配置另见 BUG-0224 | verifying | P2 | REQ-0031 |
| `BUG-0222` | Desktop 记忆模式保存失败无反馈且 automatic 缺抽取模型不可用 | done | P2 | — |
| `BUG-0221` | Desktop 记忆页首次加载并发打开 SQLite 触发 database is locked | done | P2 | — |
| `BUG-0219` | Desktop 创建智能体空简介被误报配置缺失 | done | P2 | — |
| `BUG-0213` | vetta-ui-design macOS 临时目录测试受 /var 符号链接误红 | done | P2 | — |
| `BUG-0215` | SSH deadline 测试把同步 wall-clock 递进当成确定性相等 | done | P2 | — |
| `BUG-0216` | 自主发布 harness 测试泄漏宿主机 Git URL rewrite 配置 | done | P2 | — |
| `BUG-0217` | 打包 Desktop Host 端口与空会话目录失败 | verifying | P0 | — |
| `BUG-0218` | Desktop 启动时空配置也触发 safeStorage 钥匙串阻塞 | verifying | P0 | — |
| `BUG-0220` | Desktop 记忆模式控件因根节点零宽不可点击 | done | P1 | — |
| `BUG-0214` | 项目侧栏入口“新建项目”文案误导 | done | P3 | — |
| `BUG-0200` | 批量队列状态面板硬编码中文且统计重复扫描任务列表 | verifying | P2 | — |
| `BUG-0208` | 高负载事件循环下命令退出输出 flush 仍可能未完成 | done | P1 | — |
| `BUG-0212` | Release 沙盒警告受过期豁免变量误导 | verifying | P1 | — |
| `BUG-0211` | Desktop release 默认矩阵固定包含 Linux，违背当前只发布 Windows/macOS 的范围 | verifying | P1 | — |
| `BUG-0210` | Windows affected tests 被统一 45 分钟 job timeout 误杀，完整桌面影响面无法完成 | done | P1 | — |
| `BUG-0209` | 会话历史回填测试依赖脆弱的微任务与计时器顺序，CI 高负载下偶发读不到 canonical 用户消息 | done | P2 | — |
| `BUG-0205` | McpAppSurface 沙盒 ready 测试存在 effect 挂载竞态，Linux CI 偶发断言 postMessage 未调用 | verifying | P2 | — |
| `BUG-0203` | 本地观测 trace append 热路径每条重复扫描与排序 | verifying | P2 | — |
| `BUG-0201` | Bash 终端卡片后台任务与执行状态硬编码中文 | verifying | P2 | — |
| `BUG-0207` | 命令退出 flush 宽限期在高负载 CI 下过短，仍可能丢输出 | done | P1 | — |
| `BUG-0206` | macOS CI 远程命令测试受默认 5 秒超时误伤 | done | P2 | — |
| `BUG-0204` | Linux CI 命令工具退出瞬间输出丢失：`exit` 后仅等单 event-loop turn，stdio 数据未消费即 settle | verifying | P1 | — |
| `BUG-0202` | macOS 上 installed-package-root 用例因 /var 符号链接误红 | verifying | P3 | — |
| `BUG-0198` | 失败的定时任务仍记成成功、列表与历史误显绿色：执行器只看 `agent_end` 生命周期，忽略 runtime `error(turnId)`；上游 c83d5c220 等价行为缺失 | fixing | P2 | PLAN-0032 |
| `BUG-0196` | 版块「从版块移除」成功后卡片不消失（会话池仍聚合建卡），再点即静默 `Project not found`；菜单未按 `registered` 收口、移除非幂等 | in_progress | P2 | REQ-0030 |
| `BUG-0195` | 团队会话协调文件缺失后重命名必失败并抛 `No RuntimeHost session backend owns`：列表不校验文件、重命名无降级（删除已有）；文件消失成因待调查 | in_progress | P1 | REQ-0030 |
| `BUG-0194` | 版块会话行尾「···」点了直接打开会话而非展开菜单（占位图标冒泡到整行打开回调）；已抽 `AllstarSessionRow` 接三项菜单，用户 2026-12-14 真机确认菜单展开不导航、「打开会话数据目录」落到会话 JSONL，验收通过 | done | P2 | REQ-0030 |
| `BUG-0193` | Allstar 版块首页只占内容区约一半宽度、右侧大片空白（页面根缺 `w-full`，宽度被页头文案 max-content 锁死）；已补宽度声明，用户 2026-12-14 截图实测网格铺满内容区、页头右簇贴右缘，验收通过 | done | P2 | REQ-0030 |
| `BUG-0192` | code 会话热追踪跟随 AI 工作区文件时右栏预览报「无法读取此文件」；会话解析注册工作区授权根，红 2→绿 23/23；用户 2026-12-14 实机验收通过 | done | P1 | REQ-0031 |
| `BUG-0191` | 普通会话删除失败无反馈且标记/导航先于删除结果；TASK-0489 已实施修复（编排收口、清理移后、完成时判定），红 12→绿 27/27 + check 全绿，待独立复查与实机验收 | fixing | P1 | — |
| `BUG-0190` | read/write拒绝返回结构化policy_denied；红4→绿75/75，独立审查无阻断，完整门禁既有阻断，候选待验 | verifying | P1 | — |
| `BUG-0189` | Provider逐事件abort/timer配对释放，红35≠1→绿83/83、独立审查无阻断；完整门禁既有阻断，候选待验 | verifying | P1 | — |
| `BUG-0186` | 电脑操作回执/观察缺少前台窗口与 IME 状态；已补只读反馈，先红后绿、原生 31/31，待用户黑盒复验 | verifying | P1 | PLAN-0031 |
| `BUG-0185` | 电脑操作一次动作失败即 paused 死锁、AI 无法 observe 自恢复；失败不再暂停会话，红 3→绿，computer-use 47/47，待实机复验 | verifying | P1 | PLAN-0031 |
| `BUG-0184` | 电脑操作观察截图与动作输入画面不一致；已改为观察时捕获排除 Vetta（旧系统回退截图隐藏），红 5→绿，computer-use 44/44，待实机复验 | verifying | P1 | PLAN-0031 |
| `BUG-0183` | 开发态电脑操作后端资源路径错误；已改为 cwd 定位、打包路径不变，回归 2/2 + 相关测试 31/31，待 dev 实机复验 | verifying | P1 | PLAN-0031 |
| `BUG-0182` | 已有会话增量模式漏收及旧列表回填回滚；两轮红3→绿9/9，相关流程27/27 | verifying | P2 | PLAN-0027 |
| `BUG-0181` | runtime-node 远端 POSIX 路径测试使用 Windows-safe TEMP 夹具；3 个 Windows `/tmp` 失败修复，7/7 | done | P2 | — |
| `BUG-0180` | plugin-vite React sharing 测试误选 Federation bootstrap chunk；已修选择器，plugin-vite 46/46 | done | P2 | — |
| `BUG-0179` | Windows TEMP 8.3 短路径使 Agent Git 根校验误拒绝真实仓库；已修，默认 TEMP Git/integration 28/28 | verifying | P2 | — |
| `BUG-0178` | 新文件面板挂载时回放同 cwd 的旧 AI 编辑目标；已修，红 1→绿，direct 7/7 + related 118/118 | verifying | P2 | PLAN-0028 |
| `BUG-0177` | Team 首发失败后自动重发风暴；已修（失败不重武装），红 1427→1 次，团队 42/42 | verifying | P1 | PLAN-0028 |
| `BUG-0176` | Team 会话工作区校验不含开发册项目；已修（名单合并开发册），HEAD 实证红→绿 | verifying | P1 | PLAN-0028 |
| `BUG-0174` | 交互式新建会话缺档位回传，热追踪门控误拦（终端空白）；已修透传，红 1→绿，待实机 | verifying | P1 | PLAN-0028 |
| `BUG-0175` | 首条消息后右栏宽度被文件页签卸载清理回拉到默认；已修语义拆分，红 1→绿 2/2；用户 2026-12-14 实机验收通过 | done | P1 | PLAN-0028 |
| `BUG-0173` | 文件面板消费其他项目遗留的编辑目标；已修（目标携带来源 cwd 过滤），红 2→绿 23/23 | verifying | P2 | PLAN-0028 |
| `BUG-0172` | 新建 code 会话不恢复四页签默认与固定顺序；已修（初始化清偏好），红 2→绿 9/9 | verifying | P2 | PLAN-0028 |
| `BUG-0171` | 新建 code 会话布局初始化身份与次数错误；已修（意图驱动），红 7→绿+相邻 39/39，待实机走查 | verifying | P1 | PLAN-0028 |
| `BUG-0170` | 切走会话后 shell 命令永久显示「执行中」；已修（end 结算提升闸门前），红 1→绿 13/13+40/40 | verifying | P2 | PLAN-0028 |
| `BUG-0169` | coding 会话即时增量行短暂落入普通侧栏；已修（档位端到端透传），红 3→绿 17+12；用户 2026-12-14 实机验收通过 | done | P2 | PLAN-0028 |
| `BUG-0168` | 同一 AI 文件再次编辑不跟回内嵌预览；已修双条件去重，红 1→绿 8/8 | verifying | P2 | PLAN-0028 |
| `BUG-0167` | 只登记在开发册的项目历史补拉与新建候选未闭环；已改为册为事实源，红 3→绿，待实机走查 | verifying | P1 | PLAN-0028 |
| `BUG-0166` | 终端输出摘要 2048 字符截断不约束保留内存（SlicedString 钉母串，探针 48MiB/4.91MiB）；已修复，探针 0.01/0.22 MiB | done | P2 | PLAN-0028 |
| `BUG-0165` | Git 页签分支名解析两处稳定错误（跟踪串整段当分支名、detached 短 SHA 兜底不可达）；已修复，红 3→绿 5/5，待批次收尾验证 | verifying | P2 | PLAN-0028 |
| `BUG-0162` | 后台终态合并刷新与新会话即时刷新叠成两次列表请求 | verifying | P1 | TASK-0419 |
| `BUG-0161` | 控制器测试超时后异步进程仍运行且提前删除夹具 | verifying | P1 | TASK-0416 |
| `BUG-0160` | Git 对象头有损解码接受损坏协议字节 | verifying | P2 | TASK-0415 |
| `BUG-0159` | 市场流程测试遗漏安装前 manifest 网络替身 | verifying | P1 | TASK-0414 |
| `BUG-0158` | 缺标签时恢复旧目标 draft 可错配发布源码 | verifying | P1 | TASK-0405 |
| `BUG-0157` | Linux 发布校验写死旧品牌安装目录 | verifying | P0 | TASK-0405 |
| `BUG-0156` | 干净 CI 的 CLI 合同测试无法解析记忆包入口 | done | P0 | TASK-0413 |
| `BUG-0155` | 画布布局回写触发重载，手势与失败栅格交接不安全 | verifying | P1 | PLAN-0025 |
| `BUG-0154` | 原生会话归档头适配与文件名滞后，导入后不可读 | verifying | P1 | REQ-0026 |
| `BUG-0153` | 归档恢复父目录链接越界及无效目标留下孤立会话 | verifying | P1 | REQ-0026 |
| `BUG-0152` | MCP 候选失败被记作已应用，普通刷新无法恢复 | verifying | P1 | PLAN-0025 |
| `BUG-0151` | 主控消费通知期间的新完成通知未在释放后及时续跑 | done | P2 | PLAN-0024 |
| `BUG-0146` | 注入 guest 的依赖函数在压缩产物里抛 `ReferenceError: o`，点选提交链与停止点选在真实 Desktop 上必死并卡死会话 | verifying | P1 | PLAN-0006 |
| `BUG-0143` | 项目导出 `.ofar`，「导入项目」却只接受 `.zip` | done | P1 | — |
| `BUG-0145` | 内置浏览器点选已打开，但单击不会在元素旁出现输入框 | verifying | P1 | PLAN-0006 |
| `BUG-0147` | 记忆存储身份未落库、按 memoryId 操作无归属核验、共享 lease 继承授权（跨项目读写已复现） | fixed | P1 | REQ-0027 |
| `BUG-0148` | 设置页保存的记忆策略没有进入普通新建与恢复会话 | fixed | P1 | REQ-0027 |
| `BUG-0149` | 自动捕获与混合检索未进入生产装配 | fixed | P1 | REQ-0027 |
| `BUG-0150` | 恒真隔离断言与评测非目标命中计分 | fixed | P1 | REQ-0027 |
| `BUG-0144` | 内置浏览器在侧边栏与页签切换后错位、溢出，开发态重复加载变慢 | verifying | P1 | — |
| `BUG-0137` | 安装版Windows沙箱二进制缺失或定位失败 | verifying | P1 | PLAN-0020 |
| `BUG-0138` | 启动绘制超时被记录为内容已可见 | verifying | P1 | PLAN-0020 |
| `BUG-0139` | 插件HostedRoute能力在模块重载后未注册 | verifying | P2 | PLAN-0020 |
| `BUG-0140` | Desktop测试日志写入默认用户数据目录 | verifying | P2 | PLAN-0020 |
| `BUG-0141` | Windows输入适配器重复初始化触发原生类型重名 | verifying | P2 | PLAN-0020 |
| `BUG-0142` | 项目导出只扫旧落点丢全部分片会话，导入后项目无任何会话；已修复并补导出→导入回归（含 cwd 重写、列表广播、旧包兼容） | done | P1 | — |
| `BUG-0136` | 点选页面元素后「发送给 Agent」不发起对话，模型也不会把改动写回源码 | verifying | P1 | PLAN-0006 |
| `BUG-0135` | 文件树 HTML 预览丢失文件目录语义（`srcDoc` 继承宿主地址）并用「加载完才可见」放大白屏；已按 TASK-0340 修复，工程验证通过，待真实 Desktop 验收 | done | P1 | — |
| `BUG-0134` | browser_tab 校验失败只回泛化文案，单回合把一次错误放大成 105 次；已按 TASK-0339 实现可纠正错误与有界止损，待集成与真实回合验收 | done | P1 | — |
| `BUG-0133` | 发布回执用发起时刻验签，正常稍后签发被误拒绝；真实时钟回归先红后绿，已集成 main `80ad98655`，组合 46/46 包通过 | done | P1 | PLAN-0019 |
| `BUG-0132` | 独立 CLI Photon 生成路径修复，独立制品 14/14 通过，已集成本地 main，组合 46/46 包通过 | verifying | P1 | PLAN-0019 |
| `BUG-0131` | 被拦截的主窗口导航把插件工具宿主永久留在 loading，设计插件工具全部被拒 | done | P1 | — |
| `BUG-0130` | 设置页脚仍显示旧品牌数据根的模型配置路径 `~/.vetta/agent/models.json`（本仓实际默认 `~/.openforge`，支持 env 覆盖与旧根迁移）；已改为运行时只读 IPC 取值，用户 2026-12-14 dev 实例目视页脚为真实路径，验收通过 | done | P3 | — |
| `BUG-0129` | Dependabot 第二轮 9 项 high 告警：electron 39.8.10 落入 4 项新通告区间（需 41.10.4/41.10.6+）、engine source-map-js 1.2.1（需 1.2.2+） | done | P1 | — |
| `BUG-0128` | 工作区被标为 Low 完整性级别后，仓库内 Electron 的 Chromium 子进程创建失败（GPU/renderer error 18） | verifying | P1 | — |
| `BUG-0127` | 团队长任务主进程累积性卡顿：会话读路径无缓存全量物化被每命令/每 turn/每次 persist 高频触发（trace 45.7% 采样） | done | P0 | PLAN-0002 |
| `BUG-0126` | session-interrupt monitor 长任务全程误报 suspected（判据不认识"主控等子代理"） | verifying | P3 | — |
| `BUG-0125` | 远程项目会话创建挂起约 30 分钟后失败，耗时阶段无远端读取观测 | verifying | P1 | — |
| `BUG-0124` | 插件 Hook 处理器被反复派发但渲染端已无该处理器，双方都没有定位信息 | verifying | P2 | — |
| `BUG-0123` | 消息列表出现重复渲染 key，React 反复告警且无法定位来源 | verifying | P2 | — |
| `BUG-0122` | 会话忙碌时续跑条仍可点击，点击必被内核拒绝且只弹笼统失败 | verifying | P1 | — |
| `BUG-0121` | SSH 握手失败后的清理窗口让 error 逃逸为全局未捕获异常 | verifying | P1 | — |
| `BUG-0120` | 远程项目的 Skill 展示读取把远端绝对路径当本机路径 | verifying | P2 | — |
| `BUG-0119` | 终端 owner 与订阅的生命周期监听器未成组解绑 | verifying | P2 | — |
| `BUG-0118` | report-canvas 展示元数据使用不支持的 canvas 枚举 | verifying | P2 | — |
| `BUG-0117` | SessionError 裸对象跨 IPC：team 链渲染端只见 [object Object]（单聊链有翻译层，team 链缺） | verifying | P2 | — |
| `BUG-0116` | 团队会话 runtime 损坏后无自愈：此后每次 send 必败 SESSION_NOT_FOUND，仅重启可恢复 | verifying | P1 | — |
| `BUG-0115` | 团队长任务收尾连环失败：结算失败 → 成员 runtime 重配竞态 → SESSION_NOT_FOUND；dispose 已按码幂等 no-op，用户 2026-12-14 反馈近期长任务实跑未再出现该码，验收通过（再复现另开新 Bug） | done | P1 | — |
| `BUG-0114` | 删除 runtime 未加载的 team 会话：SESSION_NOT_FOUND 抛穿 + 渲染端无 catch 成 unhandled rejection | verifying | P2 | — |
| `BUG-0113` | 文档站搜索索引因跨语言 URL 重复而返回 500 | verifying | P2 | PLAN-0003 |
| `BUG-0112` | 本地生产探针以回环 IP 绑定时产生 307 自重定向 | done | P3 | PLAN-0003 |
| `BUG-0111` | Desktop 可执行文件兜底路径已对齐 OpenForge 安装合同，待打包实机验收 | verifying | P2 | — |
| `BUG-0110` | 上下文压缩提交与事件追加并发共享 `state.version`，压缩持久化间歇性版本冲突失败 | verifying | P2 | — |
| `BUG-0109` | 续跑条「继续」把持久会话路径当 runtime session id 传给宿主，必然 `SESSION_NOT_FOUND` | verifying | P1 | — |
| `BUG-0108` | 删除团队会话失败：通知日志写入与成员 runtime 释放失败双双掀翻删除 | verifying | P1 | — |
| `BUG-0107` | 四个 desktop 测试文件在 vitest 下收集期崩溃；TASK-0325 延迟计算打包路径，6 文件 / 29 例通过，待最终集成验证 | verifying | P2 | — |
| `BUG-0106` | 品牌档位翻转后 provider 展示名断言未同步，desktop 渲染层测试恒红 | verifying | P2 | — |
| `BUG-0102` | dev 启动在 Electron 二进制安装不完整时硬失败：无自愈、无可操作指引 | verifying | P2 | — |
| `BUG-0101` | 团队会话流式事件驱动成员胶囊条测量循环：Maximum update depth exceeded 整页崩为路由错误页；测量判敛与依赖改写已修，用户 2026-12-14 决定收尾（近期很少遇到，再遇另开新 Bug） | done | P1 | — |
| `BUG-0099` | 内置浏览器仍调用 Electron 已废弃的 `canGoBack`/`canGoForward`，应迁移 `navigationHistory` | done | P3 | — |
| `BUG-0098` | 无效代理配置无有效性门即可保存，运行时静默降级为逐条请求失败 | verifying | P3 | — |
| `BUG-0097` | `assertCapability` 把「会话不归本运行时管/被拒绝」统一误报为「不支持 delete」，诊断语义失真 | done | P3 | — |
| `BUG-0096` | 异步上下文投递被瞬态拒绝时记录永久丢失，子代理完成通知/报告静默消失 | verifying | P2 | — |
| `BUG-0095` | `transformMessages` 不冲刷消息列表结尾的孤儿 tool_calls，严格 provider 永久拒绝该会话 | verifying | P1 | — |
| `BUG-0094` | 内置浏览器 `WebContentsView` 按工作区永久常驻、无回收上限，渲染进程随使用线性累积 | verifying | P2 | — |
| `BUG-0093` | 单个成员 runtime 恢复失败回滚全部已恢复成员，team 会话整体打不开 | verifying | P2 | — |
| `BUG-0100` | 会话文件锁对跨实例竞争无容忍：1s 重试预算、stale 无心跳、超时不带持有者信息 | done | P2 | — |
| `BUG-0092` | IPC 与巡检日志把抛值序列化为 `[object Object]`/只记 `errorName`，一线诊断信息全丢 | done | P3 | — |
| `BUG-0091` | Turn 终态持久化失败一次后 session 永久滞留 `recovery_required`，用户无恢复手段 | verifying | P1 | — |
| `BUG-0090` | Windows Inno 打包版通用 updater 检查确定性失败：`app-update.yml` 缺失与 feed 404 | verifying | P2 | — |
| `BUG-0089` | Windows 打包版每次启动安装 CLI shim 因目标文件被占用报 `EPERM: copyfile` | verifying | P2 | — |
| `BUG-0088` | allstar-coding ac-fence 审计日志缺 `fs.write` 权限声明，fence-log 追加必被拒 | verifying | P2 | — |
| `BUG-0087` | Team 历史删除与缺定义后的管理入口已修，含真实存储/租约/并发回归；用户黑盒未遇问题，11-18 随 TASK-0226 收口；完整门禁既有阻断非本路径、未集成 | done | P1 | — |
| `BUG-0086` | 内置浏览器指针穿透调用落在 `WebContents` 上，`setIgnoreMouseEvents` 每次必抛 TypeError | verifying | P1 | — |
| `BUG-0085` | provider 连接被切断后回合长时间不进终态：停滞重试级联把 30 分钟预算烧在死连接上 | verifying | P1 | — |
| `BUG-0084` | team 会话引用文件后输入框反复重建内容：中文输入法组字被打断、光标闪烁无法输入 | verifying | P1 | — |
| `BUG-0083` | React DEV 告警「flushSync was called from inside a lifecycle method」在 render 日志里成批落盘 | verifying | P3 | — |
| `BUG-0082` | ac-fence 黑盒 shell 白名单可被复合命令绕过、读域前缀可被 .. 穿越 | verifying | P1 | — |
| `BUG-0081` | Scripts 面板补齐 7 个中英文 locale key 并修正 summary 插值；locale 合同红 2→绿、17/17 | verifying | P3 | PLAN-0014 |
| `BUG-0080` | 提示音开关可用但 Agent 终结事件从不响铃；渲染层接线已补，待实机播放验收 | verifying | P2 | PLAN-0014 |
| `BUG-0079` | 终端能力被误判为缺失 | verifying | P1 | — |
| `BUG-0078` | browser_tab 拒绝回传 snapshot 打印的 elementRef 编码串 | verifying | P1 | PLAN-0006 |
| `BUG-0077` | git preset 的 noGit 回归缺少 @testing-library/react 依赖声明 | done | P2 | — |
| `BUG-0069` | 流式输出使历史回复用量引用不断变化 | verifying | P1 | PLAN-0014 |
| `BUG-0070` | 工具调用间隙回复被提前标为完成 | verifying | P1 | PLAN-0014 |
| `BUG-0071` | 回合恢复成功仍报告旧错误终态 | verifying | P1 | PLAN-0014 |
| `BUG-0072` | 自动跟随中的半途滚动位置被错误记住 | verifying | P1 | PLAN-0014 |
| `BUG-0074` | Git 提交详情错误解析特殊路径和重命名 | verifying | P1 | PLAN-0014 |
| `BUG-0075` | 桌面配置并发读改写丢失更新 | verifying | P1 | PLAN-0014 |
| `BUG-0076` | 开发主进程缓存遗漏部分 workspace 输出 | verifying | P1 | PLAN-0014 |
| `BUG-0068` | 会话结束后用户消息仍显示在回复末尾（队列消费变体） | verifying | P1 | — |
| `BUG-0073` | BUG-0068 修复提交引入的四处锚定/派发序号回归（unbump 误杀最新轮重拉、未消费排队气泡锚进中段、首部重排污染 prependedCount、两层回退方向相反） | done | P1 | TASK-0194 |
| `BUG-0064` | desktop-packaged 合同 job 缺依赖安装致 cleanlist 必红 | verifying | P1 | PLAN-0014 |
| `BUG-0067` | docs-site 构建在 CI 上 Turbopack 报错（fumadocs stringifier 递归 + HTML 注释非法） | verifying | P2 | — |
| `BUG-0066` | desktop-packaged 的 packaged E2E job 连续红（`--staging` 三平台并集误报本平台 prebuild） | verifying | P1 | — |
| `BUG-0065` | macOS 上 worktree 用例因 /var 符号链接误红 | verifying | P2 | — |

| `BUG-0063` | quality CI 的 desktop tsc 冷启动堆内存耗尽 | verifying | P1 | PLAN-0014 |
| `BUG-0062` | ssh2 校验接受已撤销的主机公钥 | verifying | P1 | PLAN-0014 |
| `BUG-0060` | 原子写入短写与重命名前失败合同不完整 | verifying | P1 | PLAN-0014 |
| `BUG-0061` | 失效后的迟到 SSH 探测恢复旧状态 | verifying | P1 | PLAN-0014 |
| `BUG-0059` | CLI 进程测试并发下 RPC 超时 | investigating | P1 | PLAN-0014 |
| `BUG-0058` | 文本模型收到超出输入能力的图片 | verifying | P1 | PLAN-0014 |
| `BUG-0057` | Windows 新增 SSH 主机交互认证被 15s 握手预算掐断，KI 回退吞掉已存口令 | verifying | P1 | — |
| `BUG-0053` | 兼容网关省略思考块初始签名时被拒绝 | verifying | P1 | PLAN-0014 |
| `BUG-0054` | 短暂文件占用使原子写入直接失败 | verifying | P1 | PLAN-0014 |
| `BUG-0055` | 知识库工厂未转发宿主提示词来源 | verifying | P1 | PLAN-0014 |
| `BUG-0056` | 懒边界回归误将冷编译计入断言超时 | verifying | P1 | PLAN-0014 |
| `BUG-0050` | 打包版内置浏览器视图建不起来，宿主在运行时按相对路径 require 主进程模块 | verifying | P1 | — |
| `BUG-0051` | 注入 guest 的脚本引用网页里不存在的打包器辅助函数，浏览器交互命令全部异常终止 | verifying | P1 | — |
| `BUG-0052` | 注入 guest 的脚本缺少 return，点选与快照结果恒为 undefined | verifying | P1 | — |
| `BUG-0046` | Windows 上 PATH 含 GNU tar 时托管 Node runtime 解压 zip 必失败 | verifying | P1 | — |
| `BUG-0047` | 主进程 stdout pipe 断开后 uncaughtException 日志自反馈风暴 | done | P1 | — |
| `BUG-0049` | Windows 上 ControlMaster fd 传递失败，SSH 主机全部不可连接 | done | P1 | — |
| `BUG-0048` | ResizeObserver 噪音过滤器在 dev 下失效，渲染器错误日志被淹没 | verifying | P3 | — |
| `BUG-0045` | 有效预压缩摘要随尾部增长重复生成 | done | P2 | — |
| `BUG-0001` | Session 长任务取消/压缩后的终态与性能问题 | done | P0 | `PLAN-0002` |
| `BUG-0002` | DeepSeek Responses 流事件关联错误 | done | P1 | `PLAN-0002` |
| `BUG-0003` | App Monitor 漏记 Compaction | done | P1 | `PLAN-0002` |
| `BUG-0004` | Windows 上 Desktop 类型检查未可靠执行 | done | P1 | — |
| `BUG-0005` | DeepSeek 拒绝顶层无 `type` 的工具 schema | done | P1 | — |
| `BUG-0006` | Browser 点选可命中 html/body，附件变成整页截图 | done | P1 | `PLAN-0006` |
| `BUG-0014` | 选择项目后首次对话创建会话失败 | done | P1 | — |
| `BUG-0015` | 对话输入框无法通过粘贴或拖放引用文件 | done | P2 | — |
| `BUG-0016` | Desktop 阶段性刷新后长时间白屏 | done | P1 | — |
| `BUG-0017` | 工作区 Work/Coding 切换响应迟缓 | blocked | P2 | — |
| `BUG-0018` | 对话中断及中断后继续不流畅 | done | P1 | — |
| `BUG-0019` | Browser 面板 allowpopups 属性产生 React 警告 | done | P3 | — |
| `BUG-0020` | 同一会话中的 Canvas 操作连续被通道占用错误拒绝 | done | P2 | — |
| `BUG-0021` | 用户消息可能在 Assistant 回复之后显示 | done | P1 | — |
| `BUG-0022` | Desktop 当前环境无法启用沙盒执行模式 | verifying | P1 | `PLAN-0001` |
| `BUG-0023` | Windows 自带 bsdtar 不认识 `--force-local`，托管运行时安装失败 | done | P1 | — |
| `BUG-0024` | Renderer 引入 coding-agent Node 入口导致空白页与 renderer 构建失败 | done | P0 | `PLAN-0012` |
| `BUG-0025` | 二进制读提示点名当前会话不存在的技能，把模型引向死路 | done | P1 | `PLAN-0010` |
| `BUG-0026` | 会话执行环境路径未转发技能可用性，二进制提示文案与事实不符 | done | P3 | `PLAN-0010` |
| `BUG-0027` | CLI 宿主工具环境未转发技能可用性，二进制读提示与事实不符 | done | P3 | `PLAN-0010` |
| `BUG-0028` | 内置插件完整性清单锚定源码 plugin.json，全部系统插件运行时校验被拒 | done | P0 | — |
| `BUG-0029` | 插件工作区视图 description 未过 i18n 解析，侧边栏 tooltip 显示原始占位符 | done | P3 | — |
| `BUG-0030` | 窗口遮挡期间 Virtuoso 列表不渲染行，遮挡粘滞时可见窗口内空白 | done | P3 | — |
| `BUG-0031` | 会话归档导出/导入用 window.prompt 收集口令，Electron 不支持导致功能必失败 | done | P1 | — |
| `BUG-0032` | 项目会话归档导入副本写进默认对话目录，侧边栏不可见且幂等失效 | done | P1 | — |
| `BUG-0033` | 项目详情页会话计数依赖侧边栏展开懒加载，重载后误显「0 个会话」 | done | P3 | — |
| `BUG-0034` | 多分屏终端持续新增 WebGL context，触发 Too many active contexts 告警 | verifying | P3 | — |
| `BUG-0035` | Debug Profile 播种复制的 safeStorage 凭据跨 user-data 目录不可解密，Provider 鉴权必失败 | verifying | P2 | — |
| `BUG-0036` | 组队草稿点击操作区外任意位置即静默丢弃，无确认、不可恢复 | verifying | P3 | — |
| `BUG-0037` | 新会话页选中项目后工作区档位切换写错 cwd 键，高亮与确认句相反且切换不生效 | done | P1 | `PLAN-0001` |
| `BUG-0038` | Runtime Canary 的 Action RPC endpoint 契约不一致，`verify:ui:debug -- runtime-canary` 必失败 | verifying | P1 | — |
| `BUG-0039` | 新会话页 axe 审计命中三类可访问性违规（无名称按钮 / 交互嵌套 / 缺 landmark） | done | P2 | — |
| `BUG-0040` | 新建智能体未打开「能力」tab 时静默落盘零能力，无任何提示 | verifying | P1 | — |
| `BUG-0041` | 路由切换时 xterm dispose 竞态崩溃，整页落到错误边界 | verifying | P2 | — |
| `BUG-0043` | 「通用数据库」连接器首启被 30s 握手超时杀掉，npx 缓存损坏后秒失败且无 stderr 详情 | done | P1 | — |
| `BUG-0044` | 已装 MCP 连接器工具被会话静态 tools 白名单挡掉，模型永远看不到 | done | P1 | — |
| `BUG-0199` | DetailDrawer 测试手写 ui 全量 mock 过期，收集期整份零用例失败 | done | P2 | — |
