<!-- Copyright The Open Forge contributors. -->
# 快捷开发

面向 AIMES CustomDev 表单快速开发交付的预置团队（随包分发）。在绑定目标 AIMES 项目的 Code 会话中新建团队会话，选择 **快捷开发**，与主控 `@eform-demo` 沟通。它和正式开发的 `eform-craft` 并列，不改变正式团队的入口、成员或流程。

[团队工作流](agent/workflows/demo.md) 使用主控、需求、开发、测试、部署五个成员。主控只做接收、路由派发与汇总汇报；开发成员实现前端 mock 原型，完成后只做静态自审，不写测试用例；测试成员做必要的构建检查和静态代码审视，按需选用单元测试，不做实际交互或操作测试；部署成员只构建前端包并交付部署信息卡。该预置只提供提示词和工作流，不加宿主权限或运行时门禁。它不包含固定表单、测试服务器配置或已部署的 AIMES 产物。

需求和部署角色以正式 eform 的对应 Prompt 为蓝本。[字段规格与基础资料](agent/docs/field-specification.md) 和 [部署信息卡](agent/docs/static-delivery.md) 随包注入对应成员的任务书，不调用正式团队的 Skills，也不增加插件权限。

## 构建与预览

默认复用目标项目现有构建配置和脚本，不为演示新增独立打包配置或强制修改资源 base，保留项目既有的 qiankun 接入和模块兼容性。

本机预览沿用项目已有的独立运行能力，优先用同一份前端包经静态 HTTP 预览，按项目约定提供资源路径和 history 路由回退，不依赖 Vite 开发服务器，也不要求通过 AIMES 才能预览本次 mock 表单。不承诺任意路径部署或双击 HTML 可用；只有用户明确要求额外便携能力时，才单独处理，并保持 AIMES 接入及既有模块可用。

## 验收走查

在获准的 AIMES 测试项目中给团队一个小任务，例如「做一个领料申请演示：列表进表单，选物料、填数量，保存后列表回显」。预期需求把物料建模为对象、名称建模为文本、数量保留数值；原型只做前端与随包 JSON mock。交付应给出同一个合并候选的前端包、本次表单的独立预览方式和 AIMES 部署信息卡（本次演示为纯前端 mock，后端无改动）。用户如需实机验收，可按部署信息卡的注册引导从 AIMES 菜单进入主界面，确认演示与本机预览使用相同 mock，再选一条既有模块路径确认原接口可用；团队不代做。

在本目录运行 `bun run test`、`bun run check`、`bun run build` 可验证清单、资源与 `.vettapkg`，不需要连接 AIMES 或调用真实模型。实际模型与主壳行为需通过上述走查验证。交付为同一个合并候选的前端包、本次表单的独立预览方式和 AIMES 部署文档；本次演示为纯前端 mock，后端无改动。

## Context Boundary

```yaml
purpose: "AIMES 表单演示 Code Team：为列表、表单、Vue/JSON mock 和 qiankun 测试接入提供轻量协作提示词"
provides: []
consumes: []
internal_dependencies:
  - "@vetta-org/plugin-sdk"
  - "@vetta-org/plugin-vite"
```
