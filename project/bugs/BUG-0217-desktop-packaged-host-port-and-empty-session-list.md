---
id: BUG-0217
type: bug
status: verifying
severity: P0
owner: apps/desktop
created: 2026-11-30
updated: 2026-11-30
---
<!-- Copyright The Open Forge contributors. -->

# 打包 Desktop Host 端口与空会话目录失败

## 实际

macOS 本地打包 v0.1.5 实机操作中，新建项目会话后 renderer 持续“正在思考”，文件无落地；日志出现 `T.on is not a function`、`session.subscribeGlobal 需要 Host MessagePort`、`session hydration failed`，且项目会话列表报 `Invalid result from session.listSessions: /0/modifiedAt: Expected integer`。

## 期望

打包应用与开发/测试替身一致使用可用 Host MessagePort；空会话列表返回符合整数合同的时间戳，首个真实开发任务能进入事件与持久化链路。

## 复现

1. 打开 macOS arm64 本地包并新建项目/会话。
2. 发送最小 Node.js 示例开发请求。
3. 观察 renderer/main 日志、会话 JSONL 与项目文件。
