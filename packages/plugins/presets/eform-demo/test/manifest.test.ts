// Copyright The Open Forge contributors.
import { readFile } from "node:fs/promises";
import { listPluginManifestResources, parsePluginManifest } from "@vetta-org/plugin-sdk/manifest";
import { describe, expect, it } from "vitest";

const ids = ["demo", "requirements", "prototype", "tester", "deployer"];

function read(path: string): Promise<string> {
	return readFile(new URL(path, import.meta.url), "utf8");
}

async function readJson(path: string): Promise<unknown> {
	return JSON.parse(await read(path));
}

function prompt(id: string): Promise<string> {
	return read(`../agent/agents/${id}.md`);
}

const manifest = parsePluginManifest(await readJson("../plugin.json"));

async function memberGuide(id: string): Promise<string> {
	const path = manifest.agent?.teams?.[0]?.members.find(({ agent }) => agent === id)?.instructionsPath;
	if (!path) throw new Error(`Missing packaged guide for ${id}`);
	return read(`../${path}`);
}

// These checks protect shipped instructions and assembly, not model behavior.
describe("AIMES form demo preset", () => {
	it("is offered alongside formal eform in both Desktop profiles", async () => {
		const selection = await readJson("../../../tenants.json");
		const common = expect.arrayContaining(["eform-craft", manifest.id]);
		expect(selection).toMatchObject({
			profiles: { development: { common }, production: { common } },
		});
	});

	it("assembles a distinct Code Team with five explicit local members and no permissions", async () => {
		expect(manifest.id).toBe("eform-demo");
		expect(manifest.permissions).toEqual([]);
		expect(manifest.agent?.agents?.map(({ id, mode, mentionHandle }) => [id, mode, mentionHandle])).toEqual(
			ids.map((id) => [id, "coding", id === "demo" ? "eform-demo" : `eform-demo-${id}`]),
		);
		expect(manifest.agent?.teams).toHaveLength(1);
		const team = manifest.agent?.teams?.[0];
		expect(team).toMatchObject({ id: "eform-demo-studio", mode: "coding", workflowPath: "agent/workflows/demo.md" });
		expect(team?.members.map(({ agent }) => agent)).toEqual(ids);
		for (const resource of listPluginManifestResources(manifest)) {
			if (resource.field !== "entry") expect(await read(`../${resource.path}`), resource.field).not.toBe("");
		}
	});

	it("resolves all localized entry and member labels in Chinese and English", async () => {
		const entries = [manifest, ...(manifest.agent?.teams ?? []), ...(manifest.agent?.agents ?? [])];
		for (const lang of ["zh", "en"]) {
			const messages = await readJson(`../locales/${lang}.json`);
			for (const text of entries.flatMap(({ name, description }) => [name, description])) {
				expect(text).toMatch(/^%[^%]+%$/);
				expect(messages).toHaveProperty([text?.slice(1, -1) ?? ""], expect.stringMatching(/\S/));
			}
		}
	});

	it("defaults to requirements, prototype, and deployer with targeted tester routing only when needed", async () => {
		const workflow = await read("../agent/workflows/demo.md");
		expect(workflow).toContain("默认按「需求 → 开发 → 部署」推进，不固定派发测试");
		expect(workflow).toMatch(/`requirements`[\s\S]*`prototype`[\s\S]*`deployer`/);
		expect(workflow).toContain("仅新增菜单或路由条目不触发测试");
		expect(workflow).toContain("不要求先构建一遍");
		const lead = await prompt("demo");
		expect(lead).toContain("「可直接部署」就转部署");
		expect(lead).toContain("「需定向验证」就把受影响项和待验证问题交给 `tester`");
		expect(lead).toContain("主控不读代码来决定是否派测试");
		expect(await prompt("deployer")).toContain("未触发定向验证时，不等待测试报告");
		expect(workflow).toContain("默认包含 AIMES 内嵌入口");
		expect(await prompt("demo")).toContain("不复审产物");
	});

	it("restricts the lead to relaying: no member work, no attachment parsing, act only on member request", async () => {
		const lead = await prompt("demo");
		expect(lead).toContain("主控只面向用户，不面向执行");
		expect(lead).toContain("不解析附件");
		expect(lead).toContain("原样转交目标成员");
		expect(lead).toContain("不做任何事，只传话");
		const workflow = await read("../agent/workflows/demo.md");
		expect(workflow).toContain("不代做成员职责内的工作");
		expect(workflow).toContain("只转发用户目标与材料");
	});

	it("keeps lead handoffs on packaged instructions instead of prescribing external skills", async () => {
		const lead = await prompt("demo");
		expect(lead).toContain("不调用 AP 等其他开发流水线来决定派工");
		expect(lead).toContain("不替成员选择或点名 Skill");
		expect(lead).toContain("不追加“调用匹配技能”或正式 eform/AP 手册等执行要求");
		expect(lead).toContain("用户原话与材料仍原样转交");
		const workflow = await read("../agent/workflows/demo.md");
		expect(workflow).toContain("只交接目标、材料、前序产物和授权，不追加 Skill 调用要求");
		expect(workflow).toContain("字段规格与部署信息卡直接使用成员已注入的本预置指南");
		for (const instructions of [lead, workflow]) {
			expect(instructions).not.toMatch(
				/entity-form-attachment-parsing|requirements-design-to-delivery|build-release-and-rollback|ap-router|ap-dev|ap-test/,
			);
		}
	});

	it("closes the pipeline after one pass and forbids re-dispatch to completed stages without a member request", async () => {
		const lead = await prompt("demo");
		expect(lead).toContain("流程按工作流完整走一遍即结束");
		expect(lead).toContain("不得对已完成阶段重复派工");
		const workflow = await read("../agent/workflows/demo.md");
		expect(workflow).toContain("不得对已完成阶段重复派工");
		expect(workflow).toContain("不安排复测、复验或第二遍执行");
	});

	it("keeps CustomDev project discovery with the lead and permits standalone preview only on request", async () => {
		const lead = await prompt("demo");
		expect(lead).toContain("Runtime 给出的项目根/AI workspace 根与当前授权");
		expect(lead).toContain("确认会话绑定的是目标 AIMES CustomDev 项目");
		expect(lead).toContain("不要求本机启动 CustomDev 后端或容器");
		expect(lead).toContain("只有用户明确只要本机预览");
		expect(lead).not.toMatch(/operating-contract\.md|project-architecture-and-runtime-map/);
	});

	it("routes configured repositories without local source to developer preparation instead of project switching", async () => {
		const lead = await prompt("demo");
		expect(lead).toContain("先读取 AI workspace 的 `project-config.md`");
		expect(lead).toContain("目标身份和源码就绪是两件事");
		expect(lead).toContain("由开发成员核实并准备源码");
		expect(lead).toContain("不因此要求切换项目");
		expect(lead).toContain("主控不亲自拉仓库");
		const workflow = await read("../agent/workflows/demo.md");
		expect(workflow).toContain("源码准备归开发环节");
		expect(workflow).toContain("不因目录为空或未初始化 Git 而要求切换项目");
	});

	it("keeps repository preparation authorized and preserves existing files without a standalone fallback", async () => {
		const prototype = await prompt("prototype");
		expect(prototype).toContain("先读取 AI workspace 的 `project-config.md`");
		expect(prototype).toContain("配置中的仓库地址不是远程操作授权");
		expect(prototype).toContain("缺少授权时先向主控报告拉取/克隆所需的最小请求");
		expect(prototype).toContain("目录非空但不是目标仓库时，先保留现有文件并报告");
		expect(prototype).toContain("不覆盖、清空或擅自移动现有内容");
		expect(prototype).toContain("源码待准备时，不先创建独立工程");
		expect(prototype).toContain("只有用户明确只要本机预览");
	});

	it("uses dev for source preparation and integration instead of legacy schema or master settings", async () => {
		const lead = await prompt("demo");
		const prototype = await prompt("prototype");
		const workflow = await read("../agent/workflows/demo.md");
		const readme = await read("../README.md");
		for (const instructions of [lead, prototype, workflow, readme]) {
			expect(instructions).toContain("开发基线和集成目标统一为 `dev`");
		}
		for (const instructions of [lead, prototype]) {
			expect(instructions).toContain("旧配置中的 `schema/master` 不作为基线");
		}
		expect(prototype).toContain("从远端 `dev` 准备源码");
		expect(prototype).toContain("私有分支不能命名为 `dev`");
		expect(prototype).toContain("dev 不存在时报告阻塞");
	});

	it("lets developers resolve noncritical ambiguities and hand off without a separate review report", async () => {
		const prototype = await prompt("prototype");
		expect(prototype).toContain("静态代码审视");
		expect(prototype).toContain("不影响核心演示流程、关键业务结果、既有行为或授权边界");
		expect(prototype).toContain("采用最简单、可回退的做法，不暂停、不请示");
		expect(prototype).toContain("关键假设在交接时一句话说明");
		expect(prototype).toContain("不另写审视报告、不为交接单独构建");
		expect(prototype).toContain("只读查询基础资料");
		expect(prototype).toContain("不提交、不推送");
		const lead = await prompt("demo");
		expect(lead).toContain("提交、推送私有分支、合并与 `dev` 回写一律归部署成员");
		expect(lead).toContain("不把本地提交列为开发交付或完成标准");
		expect(lead).toContain("授权只转述用户明确答复的内容");
		expect(lead).toContain("项目配置中已有的部署参考值");
		const deployer = await prompt("deployer");
		expect(deployer).toContain("构建成功后的动作固定为：回写 dev、核对推送回执、执行菜单注册、按模板填卡");
		expect(deployer).toContain("不统计包体或体积");
		expect(await memberGuide("deployer")).toContain("不以未实测为由标缺失");
	});

	it("passes source evidence and one usable field contract to prototype without requiring database introspection", async () => {
		const requirements = await prompt("requirements");
		expect(requirements).toContain("有实体表单附件时");
		expect(requirements).toContain("已确认、演示假设和待核实");
		expect(requirements).toContain("先过实体判定门");
		const guide = await memberGuide("requirements");
		expect(guide).toContain("string` 在这一步不是选项");
		expect(guide).toContain("单属性引用同样是对象");
		expect(guide).toContain("永远不是类型证据");
		expect(guide).toContain("`material.name` 才是文本");
		expect(guide).toMatch(/取值来源[\s\S]*默认值[\s\S]*精度[\s\S]*空值[\s\S]*联动/);
		expect(guide).toContain("不查库");
	});

	it("ships a fill-in deployment card with fixed deploy flow and team-run menu registration", async () => {
		const guide = await memberGuide("deployer");
		expect(guide).toContain("只做填值替换");
		expect(guide).toContain("不得增删章节");
		expect(guide).toContain("按正式交付口径书写");
		expect(guide).toContain("替换方式固定为**备份后替换**：备份可省略");
		expect(guide).toContain("共享文件夹不可用（未提供路径、无法访问或只读）时生成为兜底交付物");
		expect(guide).toContain("不打 jar、不替换 jar、不重启服务");
		expect(guide).toContain("待确认（缺什么）");
		expect(guide).toContain("| 本次演示菜单 | <本次演示菜单名> |");
		expect(guide).toContain("| 菜单路由 | /home/custom-dev/<本次演示路由段> |");
		expect(guide).toContain("| 菜单挂载位置 | 电子批记录/新增表单（固定，parentId=332） |");
		expect(guide).toContain("| 菜单注册结果 | <新增 id / 失败原因> |");
		expect(guide).not.toContain("流程②：核对菜单项");
		expect(guide).toContain("## 三、回滚");
		expect(guide).toContain("## 四、推送私有分支（可选）");
		expect(guide).toContain("## 五、未执行项");
	});

	it("carries list and form field shapes to a bundled mock-only prototype", async () => {
		const requirements = await prompt("requirements");
		expect(requirements).toContain("列表页、表单页");
		const prototype = await prompt("prototype");
		expect(prototype).toContain("字段类型贯穿 mock、表单和保存回显");
		expect(prototype).toContain("在构建时导入并嵌入前端产物");
		expect(prototype).toContain("不要 `fetch` 本地 JSON");
		expect(prototype).toContain("默认接入目标 AIMES 的 qiankun 主界面");
		expect(prototype).toContain("不要在界面上加「原型」「演示」「Mock」或「非生产」");
	});

	it("reuses the project build across development, testing, and deployment without a forced demo base", async () => {
		const prototype = await prompt("prototype");
		const tester = await prompt("tester");
		const deployer = await prompt("deployer");
		for (const instructions of [prototype, tester, deployer]) {
			expect(instructions).toContain("复用目标项目现有构建配置和脚本");
			expect(instructions).not.toContain("`base: './'`");
		}
		expect(prototype).toContain("不为演示新增独立打包配置，也不强制修改资源 base");
		expect(tester).toContain("不默认重复执行另一套演示配置");
		expect(deployer).toContain("不为预览另造一套构建方式");
		expect(deployer).toContain("构建命令");
		expect(deployer).toContain("cd web-ui && npm run build");
		expect(deployer).toContain("web-ui/dist");
		expect(await memberGuide("deployer")).toContain("cd web-ui && npm run build");
		expect(await read("../agent/workflows/demo.md")).toContain("复用项目现有构建配置和脚本");
		expect(await read("../agent/workflows/demo.md")).toContain("cd web-ui && npm run build");
	});

	it("keeps same-package HTTP preview without promising arbitrary paths or double-click HTML", async () => {
		const prototype = await prompt("prototype");
		const readme = await read("../README.md");
		for (const instructions of [prototype, readme]) {
			expect(instructions).toContain("同一份前端包");
			expect(instructions).toContain("静态 HTTP");
			expect(instructions).toContain("资源路径和 history 路由回退");
			expect(instructions).toContain("不承诺任意路径部署或双击 HTML 可用");
			expect(instructions).toContain("只有用户明确要求额外便携能力时");
		}
		expect(prototype).not.toContain("本机优先支持直接打开静态 HTML");
		expect(prototype).toContain("不能破坏默认 AIMES 接入和既有模块");
	});

	it("limits team testing to builds, static review, and optional unit tests", async () => {
		const tester = await prompt("tester");
		expect(tester).toContain("不是默认流程的一环");
		expect(tester).toContain("只验证任务书指定的既有行为及其受影响范围");
		expect(tester).toContain("静态证据足够就收尾，不默认构建");
		expect(tester).toContain("单元测试能不用就不用");
		expect(tester).toContain("不做实际交互测试或操作测试");
		const workflow = await read("../agent/workflows/demo.md");
		expect(workflow).toContain("不把交互验收改派给其他成员");
		expect(await memberGuide("deployer")).toContain("服务器前端包替换与运行态核对交用户执行");
	});

	it("withholds deployment instructions until dev integration, build, and writeback are complete", async () => {
		const deployer = await prompt("deployer");
		expect(deployer).toContain("完整交付必须先满足上述提交、私有分支推送、最新 `dev` 合入、合并后构建和 dev 回写");
		expect(deployer).toContain("不能沿用合并前的测试产物");
		expect(deployer).toContain("不以“未合入 dev”或“尚未回写”声明代替完成");
		const guide = await memberGuide("deployer");
		expect(guide).toContain("未完成 dev 集成、合并后构建和回写，不生成本卡");
		expect(guide).toContain("不能将未集成列为未执行项后继续出卡");
		const workflow = await read("../agent/workflows/demo.md");
		expect(workflow).toContain("不能沿用合并前的测试产物");
		expect(await read("../README.md")).toContain("完整交付必须先完成 dev 集成");
	});

	it("writes the exact built candidate back to dev only after a successful build", async () => {
		const deployer = await prompt("deployer");
		expect(deployer).toMatch(
			/从同一个合并后的候选用项目实际脚本只构建前端包[\s\S]*构建成功后[\s\S]*git push origin HEAD:dev[\s\S]*核对推送结果/,
		);
		expect(deployer).toContain("构建失败不推送 dev");
		expect(deployer).toContain("dev 回写被拒时保持阻塞");
		expect(deployer).toContain("不强推、不删除或重建 dev");
		expect(await prompt("demo")).toContain("授权范围必须包含构建成功后回写远端 dev");
		expect(await read("../agent/workflows/demo.md")).toContain("核对结果后出部署指导");
	});

	it("pins the pre-integration dev commit for frontend recovery rather than a moving branch", async () => {
		const guide = await memberGuide("deployer");
		expect(guide).toContain("<本次集成前 dev 提交ID>");
		expect(guide).toContain("不回退远端分支");
		expect(guide).not.toContain("切回 `master`");
		expect(guide).not.toContain("切回 `dev`");
	});

	it("routes missing integration permission to the user instead of silently downgrading delivery", async () => {
		const deployer = await prompt("deployer");
		expect(deployer).toContain("以明确问题向主控请求所缺授权并等待");
		expect(deployer).toContain("授权不足时保持阻塞");
		const lead = await prompt("demo");
		expect(lead).toContain("将缺少的授权或凭据直接转问用户");
		expect(lead).toContain("获准后交回同一部署成员继续未完成任务");
		expect(lead).toContain("不把必需集成改成可选后续");
		expect(lead).toContain("只有用户明确改为仅本机预览");
		const workflow = await read("../agent/workflows/demo.md");
		expect(workflow).toContain("授权不足时保持阻塞");
		expect(workflow).toContain("用户明确改为仅本机预览");
	});

	it("ships a frontend-only merged candidate while keeping mock scoped to the new form", async () => {
		const deployer = await prompt("deployer");
		expect(deployer).toContain("从同一个合并后的候选用项目实际脚本只构建前端包");
		expect(deployer).toContain("不构建后端制品、不打 jar、不替换 jar、不重启后端服务");
		const workflow = await read("../agent/workflows/demo.md");
		expect(workflow).toContain("后端无改动，不打 jar、不重启服务");
		const prototype = await prompt("prototype");
		expect(prototype).toContain("mock 作用域仅限本次演示表单");
		expect(prototype).toContain("保留既有模块的真实 API");
		const tester = await prompt("tester");
		expect(tester).toContain("若风险涉及真实后端的现有模块，只核对它没有被移除或被 mock 接管");
	});

	it("builds immediately after a clean merge and hands off without post-build checks", async () => {
		const deployer = await prompt("deployer");
		expect(deployer).toContain("合并无冲突就直接构建");
		expect(deployer).toContain("实际冲突可能改变既有行为时才请求最小必要验证");
		expect(deployer).toContain("不以任何形式追加制品复验");
		const workflow = await read("../agent/workflows/demo.md");
		expect(workflow).toContain("核对结果后出部署指导");
		expect(await memberGuide("deployer")).toContain("交付物只有本卡");
	});

	it("preserves demo mock across dev integration and documents user-run acceptance", async () => {
		const deployer = await prompt("deployer");
		expect(deployer).toMatch(
			/推送私有分支[\s\S]*`dev`[\s\S]*合入本地私有分支[\s\S]*从同一个合并后的候选用项目实际脚本只构建前端包/,
		);
		expect(deployer).toContain("保留本表单的随包 JSON mock、不为它新增后端");
		expect(deployer).toContain("标（固定）的值照抄");
		expect(await memberGuide("deployer")).toContain("卡面只保留菜单名、路由、挂载位置与注册结果");
		expect(await prompt("tester")).toContain("不能把构建成功写成实际接入通过");
	});

	it("registers the demo menu through a credential-free four-parameter script with an apply gate", async () => {
		const script = await read("../scripts/aimes-add-menu.ps1");
		expect(script).toContain("[string]$MenuName");
		expect(script).toContain("[string]$RoutePath");
		expect(script).toContain("[string]$Username");
		expect(script).toContain("[string]$Password");
		expect(script).toContain("[switch]$Apply");
		expect(script).not.toMatch(/chenxvhua|123456/);
		expect(script).toContain("$ParentId = 332");
		expect(script).not.toContain("/platform/menu/children/list");
		expect(script).not.toContain("same menu name");
		expect(script).toContain("does not check for an existing menu");
		expect(script).toContain("/platform/menu/create");
		expect(script).toContain("dry run only; add -Apply to write");
		expect(script).toContain("[System.Text.Encoding]::UTF8.GetBytes");
		expect(script).toContain("application/json; charset=utf-8");
		const deployer = await prompt("deployer");
		expect(deployer).toContain("scripts/aimes-add-menu.ps1");
		expect(deployer).toContain("不查重");
		expect(deployer).toContain("先不带 `-Apply` 运行");
		expect(deployer).toContain("用户名和密码只使用用户在本次任务中明确提供的值");
		expect(deployer).not.toContain("本卡交用户执行；团队只产出本卡");
		const lead = await prompt("demo");
		expect(lead).toContain("只把用户在本次明确提供的 AIMES 菜单注册用户名/密码原样转交部署成员");
		const readme = await read("../README.md");
		expect(readme).toContain("scripts/aimes-add-menu.ps1");
	});

	it("deploys automatically through the shared folder by default and falls back to the card", async () => {
		const deployer = await prompt("deployer");
		expect(deployer).toContain("具备可用的测试环境共享文件夹时，默认在菜单注册后用共享文件夹直接替换前端包");
		expect(deployer).toContain("不生成部署信息卡");
		expect(deployer).toContain("共享文件夹不可用（未提供路径、无法访问或只读）时，如实告知后降级为按本插件[部署信息卡](../docs/static-delivery.md)填卡");
		expect(deployer).toContain("共享文件夹写覆盖");
		expect(deployer).toContain("不先清空或删除目标目录");
		expect(deployer).toContain("不做服务器端备份");
		expect(deployer).toContain("按 master 和项目实际脚本重新构建前端包再次覆盖");
		expect(deployer).toContain("共享文件夹不可用时才按本节交付");
		expect(deployer).toContain("注册失败时不覆盖前端包");
		expect(deployer).not.toContain("交付时按本插件[部署信息卡]");
		const workflow = await read("../agent/workflows/demo.md");
		expect(workflow).toContain("菜单注册成功后按共享文件夹可用性二选一");
		expect(workflow).toContain("测试环境共享文件夹路径（如有）");
		const lead = await prompt("demo");
		expect(lead).toContain("测试环境共享文件夹路径（如有）");
		expect(lead).toContain("共享文件夹自动化部署完成");
		const guide = await memberGuide("deployer");
		expect(guide).toContain("本卡是共享文件夹自动化部署不可用时的兜底交付物");
		expect(guide).toContain("出问题拿 master 重新构建前端包再替换");
		const readme = await read("../README.md");
		expect(readme).toContain("共享文件夹不可用");
	});
});
