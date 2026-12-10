// Copyright The Open Forge contributors.
import { readdir, readFile, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { listPluginManifestResources, parsePluginManifest } from "@vetta-org/plugin-sdk/manifest";
import { describe, expect, it } from "vitest";

const pluginRoot = resolve(import.meta.dirname, "..");
const deploymentCardPath = "agent/docs/deployment-card.md";
const agentIds = ["eform", "requirements", "developer", "tester", "deployer"];
const skillNames = [
	"backend-crud-and-api-contract",
	"build-release-and-rollback",
	"database-change-control",
	"electronic-signature-field-implementation",
	"entity-form-attachment-parsing",
	"form-field-specification-and-base-data",
	"form-record-lifecycle",
	"frontend-buttons-and-forms",
	"idempotent-insert-operations",
	"integration-debugging",
	"lombok-annotation-processor-diagnosis",
	"operation-audit-domain",
	"organization-scope-and-data-permission",
	"project-architecture-and-runtime-map",
	"qiankun-subapp-integration",
	"query-pagination-and-n-plus-one",
	"relational-form-selector",
	"requirements-design-to-delivery",
	"user-metadata-and-audit-boundary",
];

function readSkill(name: string): Promise<string> {
	return readPluginFile(`agent/skills/${name}/SKILL.md`);
}

async function markdownFiles(directory: string): Promise<string[]> {
	const entries = await readdir(resolve(pluginRoot, directory), { withFileTypes: true });
	const nested = await Promise.all(
		entries.map((entry) => {
			const path = `${directory}/${entry.name}`;
			return entry.isDirectory() ? markdownFiles(path) : entry.name.endsWith(".md") ? [path] : [];
		}),
	);
	return nested.flat();
}

function readPluginFile(relative: string): Promise<string> {
	return readFile(resolve(pluginRoot, relative), "utf8");
}

async function readManifest() {
	const raw: unknown = JSON.parse(await readPluginFile("plugin.json"));
	return parsePluginManifest(raw);
}

describe("eform-craft five-role manifest", () => {
	it("uses the existing SDK contract without broadening plugin permissions", async () => {
		const manifest = await readManifest();
		expect(manifest.id).toBe("eform-craft");
		expect(manifest.pluginApiVersion).toBe("^2.11.0");
		expect(manifest.permissions).toEqual(["agent.skills.control"]);
		expect(manifest.agent?.agents?.map((agent) => agent.id)).toEqual(agentIds);
		expect(manifest.agent?.agents?.map((agent) => agent.roles)).toEqual([
			["master"],
			["business"],
			["developer"],
			["tester"],
			["deployer"],
		]);
		for (const agent of manifest.agent?.agents ?? []) {
			expect(agent.mode).toBe("coding");
			expect(agent.mentionHandle).toBe(agent.id === "eform" ? "eform" : `eform-${agent.id}`);
		}
	});

	it("keeps the team and leader IDs and binds all five members explicitly", async () => {
		const manifest = await readManifest();
		expect(manifest.agent?.teams).toHaveLength(1);
		const team = manifest.agent!.teams![0]!;
		expect(team.id).toBe("eform-studio");
		expect(team.mode).toBe("coding");
		expect(team.members.map((member) => member.agent)).toEqual(agentIds);
		expect(team.members.every((member) => !member.role && member.responsibility.trim())).toBe(true);
		expect(team.workflowPath).toBe("agent/workflows/studio.md");
	});

	it("ships all manifest-declared prompt and workflow resources", async () => {
		const manifest = await readManifest();
		for (const resource of listPluginManifestResources(manifest)) {
			if (resource.path.startsWith("dist/")) continue;
			const info = await stat(resolve(pluginRoot, resource.path));
			expect(info.isFile() || info.isDirectory(), resource.path).toBe(true);
		}
		for (const agent of manifest.agent?.agents ?? []) {
			expect(agent.systemPromptPath).toBe(`agent/agents/${agent.id}.md`);
			const prompt = await readPluginFile(agent.systemPromptPath!);
			expect(prompt).toContain("AIMES CustomDev");
			expect(prompt.trim().length).toBeGreaterThan(200);
		}
	});

	it("keeps Skills plugin-shared and resolves both locales", async () => {
		const manifest = await readManifest();
		expect(manifest.agent?.skillPaths).toEqual(["agent/skills"]);
		expect(manifest.agent?.skillPresentation?.defaultVisibility).toBe("hidden");
		const placeholders = [
			manifest.name,
			manifest.description,
			...(manifest.agent?.agents ?? []).flatMap((agent) => [agent.name, agent.description]),
			...(manifest.agent?.teams ?? []).flatMap((team) => [team.name, team.description]),
		];
		for (const locale of ["zh", "en"]) {
			const messages = JSON.parse(await readPluginFile(`locales/${locale}.json`)) as Record<string, string>;
			for (const raw of placeholders) {
				const key = /^%([^%]+)%$/.exec(raw ?? "")?.[1];
				expect(key, `${raw} must be a locale placeholder`).toBeDefined();
				expect(messages[key!], `${key} missing in ${locale}`).toBeTruthy();
			}
		}
	});
});

describe("eform-craft shared Skills and migration", () => {
	it("integrates all five reviewed candidates and all fourteen eformSkill topics, without legacy duplicates", async () => {
		const directories = await readdir(resolve(pluginRoot, "agent/skills"));
		expect(directories.sort()).toEqual(skillNames);
		for (const name of skillNames) {
			const content = await readSkill(name);
			const header = /^---\r?\nname: ([^\r\n]+)\r?\ndescription: ("[^\r\n]+")\r?\n---/.exec(content);
			expect(header, name).not.toBeNull();
			expect(header![1]).toBe(name);
			const description: unknown = JSON.parse(header![2]!);
			expect(typeof description).toBe("string");
			expect(String(description).length).toBeLessThanOrEqual(1024);
			expect(content).toContain("来源");
		}
	});

	it("has no broken packaged Markdown links or hardcoded workstation paths", async () => {
		for (const path of ["README.md", ...(await markdownFiles("agent"))]) {
			const content = await readPluginFile(path);
			expect(content, path).not.toMatch(/[A-Z]:[\\/]/i);
			for (const match of content.matchAll(/\]\(([^)]+)\)/g)) {
				const target = match[1]!.split("#")[0]!;
				if (!target || /^[a-z]+:\/\//i.test(target)) continue;
				const info = await stat(resolve(pluginRoot, dirname(path), target));
				expect(info.isFile(), `${path} -> ${target}`).toBe(true);
			}
		}
	});

	it("keeps each shared domain rule under one authoritative Skill", async () => {
		const skills = await Promise.all(skillNames.map(async (name) => ({ name, text: await readSkill(name) })));
		expect(skills.filter(({ text }) => text.includes("UNIX_TIMESTAMP()")).map(({ name }) => name)).toEqual([
			"database-change-control",
		]);
		expect(skills.filter(({ text }) => text.includes("creator_id")).map(({ name }) => name)).toEqual([
			"user-metadata-and-audit-boundary",
		]);
		expect(skills.filter(({ text }) => text.includes("t_base_organization")).map(({ name }) => name)).toEqual([
			"project-architecture-and-runtime-map",
		]);
		const metadata = await readSkill("user-metadata-and-audit-boundary");
		for (const marker of ["modifier_id", "BIGINT", "t_sys_user.id", "UserContextHolder", "不接受 DTO 提交"]) {
			expect(metadata).toContain(marker);
		}
		const database = await readSkill("database-change-control");
		expect(database).toContain("秒级");
		expect(database).toContain("Workshop");
	});

	it("limits Workshop UI rules and retains verified evidence without inventing CustomDev contracts", async () => {
		const ui = await readSkill("frontend-buttons-and-forms");
		expect(ui).toContain("不是 CustomDev 强制 UI 合同");
		for (const marker of ["primary", "success", "danger", "mes-form", "#footer"]) expect(ui).toContain(marker);
		const facts = await readSkill("project-architecture-and-runtime-map");
		for (const marker of [
			"2026-11-06",
			"t_base_workshop",
			"department_id",
			"t_base_material",
			"material_code",
			"t_base_process",
			"t_base_personnel",
			"personnel_code",
			"待验证",
		]) {
			expect(facts).toContain(marker);
		}
	});

	it("removes legacy persona and injection protocols instead of advertising them as CustomDev features", async () => {
		expect((await readdir(resolve(pluginRoot, "agent/agents"))).sort()).toEqual(
			agentIds.map((id) => `${id}.md`).sort(),
		);
		for (const path of await markdownFiles("agent")) {
			const content = await readPluginFile(path);
			for (const legacy of [
				"ESIGN-ANCHOR",
				"AUDIT-ANCHOR",
				"window.EFORM",
				"__EFORM_MOCK__",
				"F_Process",
				"admin123",
			]) {
				expect(content, path).not.toContain(legacy);
			}
		}
		const readme = await readPluginFile("README.md");
		expect(readme).toContain("旧 `@esign` / `@eaudit` Agent 不再提供");
		expect(readme).toContain("自建 Team/配置需用户改绑");
		expect(readme).toContain("不是 per-agent Skill 隔离");
	});
});

describe("eform-craft workflow text contracts (not LLM behavior evaluation)", () => {
	it("routes normal team work to members and checks handoffs without redoing their work", async () => {
		const manifest = await readManifest();
		const team = manifest.agent!.teams![0]!;
		const leader = manifest.agent!.agents!.find((agent) => agent.id === team.members[0]!.agent)!;
		const prompt = await readPluginFile(leader.systemPromptPath!);
		const workflow = await readPluginFile(team.workflowPath!);
		for (const marker of [
			"主控只面向用户，不面向执行",
			"不做任何事，只传话",
			"原样转交路径",
			"不复审产物",
			"不执行测试或操作服务器",
			"交接核对",
			"缺项或失败交回责任成员",
			"常规技术问题路由给对应成员",
			"单 Agent 模式",
		])
			expect(prompt).toContain(marker);
		expect(prompt).toContain("源码准备、分支同步与全部 Git 操作归开发成员");
		expect(prompt).not.toContain("由主控在获准后亲自执行");
		expect(workflow).toContain("技术调查和执行由对应成员负责");
		expect(workflow).toContain("只核对需求映射、产物位置、证据与未执行项");
		expect(workflow).not.toContain("主控可协助但必须标明接手范围与证据");
	});

	it("allows exactly the three takeover triggers and preserves crash recovery and authorization boundaries", async () => {
		const prompt = await readPluginFile("agent/agents/eform.md");
		for (const marker of [
			"仅以下三种情况可以接手",
			"用户明确要求",
			"其他角色明确请求",
			"其他角色异常崩溃，导致无法正常接续完成任务",
			"主动兜底，不等待已崩溃成员提出请求，也不为接手本身另设用户批准门",
			"正常等待、耗时较长、普通报错或技术阻塞不构成第三种情况",
			"确认原成员不再操作同一写域",
			"只接续未完成部分，不从头重做或重复已产生的副作用",
			"副作用结果不明时先核实，不盲目重放",
			"接手不扩大当前授权",
			"仍按正式流程交给相应角色验证",
		])
			expect(prompt).toContain(marker);
		const workflow = await readPluginFile("agent/workflows/studio.md");
		expect(workflow).toContain("接手只按主控 Prompt 的三种条件执行");
		expect(workflow).toContain("不因接手跳过本地测试或部署后核对");
	});

	it("aligns coordinator descriptions across the manifest, locales and ability card", async () => {
		const manifest = await readManifest();
		const responsibility = manifest.agent!.teams![0]!.members[0]!.responsibility;
		const zh = JSON.parse(await readPluginFile("locales/zh.json")) as Record<string, string>;
		const en = JSON.parse(await readPluginFile("locales/en.json")) as Record<string, string>;
		type FeatureBlock = { items: { description: string }[] };
		const ability = JSON.parse(await readPluginFile("ability.json")) as {
			detail: { blocks: FeatureBlock[]; i18n: { en: { blocks: FeatureBlock[] } } };
		};
		for (const description of [zh["agent.eform.description"], ability.detail.blocks[0]!.items[0]!.description]) {
			for (const marker of ["不代做成员工作", "用户要求", "成员请求", "崩溃无法接续"]) {
				expect(description).toContain(marker);
			}
		}
		for (const description of [
			responsibility,
			en["agent.eform.description"],
			ability.detail.i18n.en.blocks[0]!.items[0]!.description,
		]) {
			for (const marker of [
				"Does not perform members' work",
				"user request",
				"member request",
				"crash prevents continuation",
			]) {
				// 名册里的职责是句中片段，句首大小写与 locale 文案不同；只比语义文本，不比大小写。
				expect(description.toLowerCase()).toContain(marker.toLowerCase());
			}
		}
	});

	it("delivers one shared operation contract to members and routes standalone agents to it", async () => {
		const manifest = await readManifest();
		const team = manifest.agent!.teams![0]!;
		expect(team.members[0]?.instructionsPath).toBeUndefined();
		for (const member of team.members.slice(1)) expect(member.instructionsPath).toBe("agent/operating-contract.md");
		for (const id of agentIds) {
			expect(await readPluginFile(`agent/agents/${id}.md`)).toContain("../operating-contract.md");
		}
		expect(await readPluginFile(team.workflowPath!)).toContain("../operating-contract.md");
	});

	it("preserves the common source-attachment-to-engineering handoffs and test-server acceptance order", async () => {
		const workflow = await readPluginFile("agent/workflows/studio.md");
		const stages = [
			"## 1. 环境预检",
			"## 2. 需求与规格",
			"## 3. 开发",
			"## 4. 本地测试",
			"## 5. 校验占位（跳过）",
			"## 6. dev 集成",
			"## 7. dev 资源包构建与部署信息卡",
		];
		let previous = -1;
		for (const stage of stages) {
			const index = workflow.indexOf(stage);
			expect(index, stage).toBeGreaterThan(previous);
			previous = index;
		}
		for (const marker of ["team_delegate_task", "team_wait_tasks", "自包含", "重复副作用"]) {
			expect(workflow).toContain(marker);
		}
		expect(workflow).not.toContain("创建指向 `dev` 的远端 PR");
		expect(workflow).toContain("推送成功且无冲突即视为集成完成");
		const requirements = await readPluginFile("agent/agents/requirements.md");
		expect(requirements.indexOf("entity-form-attachment-parsing")).toBeLessThan(
			requirements.indexOf("requirements-design-to-delivery"),
		);
		expect(requirements).toContain("没有表单附件的一般二开");
		expect(requirements).toContain("原型是需求材料，不替代");
		expect(requirements).toContain("form-field-specification-and-base-data");
	});

	it("routes requirements through the entity gate before assigning non-entity standard types", async () => {
		const manifest = await readManifest();
		const agent = manifest.agent!.agents!.find((item) => item.id === "requirements")!;
		const prompt = await readPluginFile(agent.systemPromptPath!);
		const skill = await readSkill("form-field-specification-and-base-data");
		const first = skill.indexOf("## 第一步：实体判定门");
		const second = skill.indexOf("## 第二步：标准类型分配");
		expect(first).toBeGreaterThanOrEqual(0);
		expect(second).toBeGreaterThan(first);
		for (const marker of [
			"每个字段（包括明细行字段）",
			"只有确认不是实体引用的字段才进入第二步",
			"单属性引用仍是实体引用",
			"介质形态不是类型证据",
			"同一实体的多个属性",
			"不因缺少编码列而降为文本",
			"保留前导零",
		])
			expect(skill).toContain(marker);
		expect(prompt).toContain("先过实体判定门，再给非实体字段分配标准类型");
		expect(prompt).toContain("原型沿用同一字段规格");
		expect(await readSkill("requirements-design-to-delivery")).toContain("两步判定");
		expect(await readPluginFile("agent/workflows/studio.md")).toContain("两步判定");
	});

	it("separates semantic field typing from verified implementation mapping without demo fallback types", async () => {
		const skill = await readSkill("form-field-specification-and-base-data");
		for (const marker of [
			"Schema 核验不是两步判型的前置条件",
			"语义不确定时标待确认",
			"目标类型待验证",
			"不把不确定字段强行定为 object 或 string",
			"不假设所有引用都存整个对象",
			"不凭属性标签相似擅自合并字段或删除已有列",
			"classXxx",
			"BigDecimal",
			"Integer",
			"BigInt",
			"Boolean",
			"signature",
			"只读授权",
		])
			expect(skill).toContain(marker);
		expect(skill).toContain("品名 | 物料实体引用");
		expect(skill).toContain("批号 | 非实体纯编码 | string");
		expect(skill).toContain("不把原型虚构对象形状当作正式 API 合同");
	});

	it("documents each conditional Skill's positive and negative trigger", async () => {
		const signature = await readSkill("electronic-signature-field-implementation");
		for (const marker of [
			"同时确认",
			"最终需求字段清单",
			"明确要求新增/修改",
			"仅有 signature 字段",
			"均不触发",
			"先由需求角色",
			"人员/用户类型字段配对",
			"手写签名板",
			"账号与密码",
			"服务端校验",
			"不存储、不写日志",
			"不代签",
			"立即清空",
			"重新签署",
			"不承诺法律效力",
		])
			expect(signature).toContain(marker);
		const field = await readSkill("form-field-specification-and-base-data");
		for (const marker of [
			"classXxx",
			"独立 `signature`",
			"不并行输出旧",
			"实际数据库标准列名",
			"已有列直接沿用",
			"非展示关联",
		])
			expect(field).toContain(marker);
		const lifecycle = await readSkill("form-record-lifecycle");
		expect(lifecycle).toContain("只有需求或已核实项目行为显示状态流转时才调用");
		expect(lifecycle).toContain("不是 CustomDev 默认");
		const audit = await readSkill("operation-audit-domain");
		expect(audit).toContain("已有统一表单操作审计平台");
		expect(audit).toContain("唯一权威依据是目标项目的操作审计接入文档");
		expect(audit).toContain("写入后不可改");
		expect(audit).toContain("为真才上报");
		expect(audit).toContain("成功与失败都要留痕");
		expect(audit).toContain("错误码与失败原因写进 remark");
		expect(audit).toContain("不随业务事务回滚");
		expect(audit).toContain("纸面签字栏");
		expect(audit).toContain("不在循环里查开关或逐条写");
		expect(audit).toContain("只增不改不删");
		expect(audit).toContain("不自建另一套记录方式");
	});

	it("documents Runtime dual roots, Nacos failure and secret boundaries, without adding host gates", async () => {
		const contract = await readPluginFile("agent/operating-contract.md");
		for (const marker of [
			"Runtime",
			"per-project AI workspace",
			"project-config.md",
			"不自行拼接",
			"不继续依赖",
			"明确不存在",
			"读取失败",
			"配置冲突",
			"环境身份不明",
			"任何情况下都不修改 Nacos",
			"不连接生产数据库",
			"不复制到 Skill、源码、日志、提交说明或普通输出",
			"DBX `aimes`",
			"不执行写入或 DDL",
			"不是 per-agent Skill 隔离",
			"不是实现于宿主的不可绕过硬门禁",
		]) {
			expect(contract).toContain(marker);
		}
	});

	it("requires t_custom_ on new tables and every new column while preserving existing objects", async () => {
		const database = await readSkill("database-change-control");
		for (const marker of [
			"新建二开表与新增二开列必须以 `t_custom_` 开头",
			"主键、组织、时间、创建/修改人和逻辑删除等公共列也不豁免",
			"已有表名、已有列名直接沿用",
			"已有表上新增二开列仍须使用此前缀",
			"不为满足前缀重命名存量对象或新增同义列",
			"t_dcp_",
			"不是通用二开命名规则",
			"不自动给 Java 属性、DTO、JSON 参数或页面标签加前缀",
			"t_custom_id",
			"t_custom_deleted",
		])
			expect(database).toContain(marker);
		const metadata = await readSkill("user-metadata-and-audit-boundary");
		expect(metadata).toContain("t_custom_creator_id");
		expect(metadata).toContain("t_custom_modifier_id");
		expect(metadata).toContain("t_sys_user.id");
		expect(await readPluginFile("agent/agents/developer.md")).toContain("新增二开表/列统一 `t_custom_`");
		expect(await readPluginFile("agent/agents/tester.md")).toContain("新表/新增列的 `t_custom_` 前缀");
	});

	it("requires explicit ORM and organization mappings instead of assuming old defaults handle prefixed columns", async () => {
		const backend = await readSkill("backend-crud-and-api-contract");
		expect(backend).toContain("默认下划线转驼峰不等于前缀剥离");
		expect(backend).toContain("主键、逻辑删除、Mapper/XML、DTO/API");
		const org = await readSkill("organization-scope-and-data-permission");
		expect(org).toContain("t_custom_org_id");
		expect(org).toContain("表注册、过滤、可信填充、更新守卫");
		expect(org).toContain("不能关闭组织过滤");
		const field = await readSkill("form-field-specification-and-base-data");
		expect(field).toContain("新增列的 `t_custom_` 命名");
		expect(field).toContain("已有列不追溯改名");
	});

	it("requires paired rollback SQL throughout development, testing and deployment handoff", async () => {
		const database = await readSkill("database-change-control");
		for (const marker of [
			"每份正向 SQL 必须同时交付配套回退 SQL",
			"缺少配套回退 SQL 不得标为交付完成",
			"不得以备份说明或前向修复代替回退脚本",
			"双向标注对应脚本",
			"同步更新配套回退 SQL",
		])
			expect(database).toContain(marker);
		const manifest = await readManifest();
		for (const id of ["developer", "tester", "deployer"]) {
			const agent = manifest.agent!.agents!.find((item) => item.id === id)!;
			const prompt = await readPluginFile(agent.systemPromptPath!);
			expect(prompt).toContain("配套回退 SQL");
			expect(prompt).toContain("database-change-control");
		}
		const card = await readPluginFile(deploymentCardPath);
		for (const marker of ["正向 SQL 对应项", "回退 SQL 路径与摘要", "回退执行状态/验证证据"]) {
			expect(card).toContain(marker);
		}
		expect(await readPluginFile("agent/workflows/studio.md")).toContain("配套回退 SQL");
		expect(await readSkill("build-release-and-rollback")).toContain("配套回退 SQL");
	});

	it("requires real rollback behavior, partial-execution guards and honest isolated verification", async () => {
		const database = await readSkill("database-change-control");
		for (const marker of [
			"只撤销本次实际生效的变更",
			"正向未执行、已跳过或仅部分执行",
			"已有同名对象",
			"原值/备份",
			"不能生成真实有效回退 SQL 时标阻塞",
			"空文件、仅注释或 SELECT 1",
			"不自动执行回退",
			"隔离数据库",
			"原状态→正向→回退→恢复比对",
			"静态检查不能证明可恢复",
		])
			expect(database).toContain(marker);
		expect(await readPluginFile("agent/agents/tester.md")).toContain("未获授权不执行");
		expect(await readPluginFile(deploymentCardPath)).toContain("不能把备份/前向修复当作配套脚本已齐全");
	});

	it("routes team and standalone deployers to one full-stack card without replacing the shared contract", async () => {
		const manifest = await readManifest();
		const team = manifest.agent!.teams![0]!;
		const member = team.members.find((item) => item.agent === "deployer")!;
		const agent = manifest.agent!.agents!.find((item) => item.id === member.agent)!;
		expect(member.instructionsPath).toBe("agent/operating-contract.md");
		expect(member.responsibility).toContain("deployment card");
		const prompt = await readPluginFile(agent.systemPromptPath!);
		expect(prompt).toContain("必须读取");
		expect(prompt).toContain("../docs/deployment-card.md");
		expect(prompt).toContain("Team 与单 Agent 模式均适用");
		expect(prompt).toContain("数据库变更、前后端资源替换、服务重启、菜单/按钮及权限");
		expect(await readSkill("build-release-and-rollback")).toContain("../../docs/deployment-card.md");
		expect(await readPluginFile(team.workflowPath!)).toContain("../docs/deployment-card.md");
		expect(await markdownFiles("agent")).toContain(deploymentCardPath);
	});

	it("ships a fixed card covering version, database, backend, frontend, service, menu and rollback handoffs", async () => {
		expect(await markdownFiles("agent")).toContain(deploymentCardPath);
		const card = await readPluginFile(deploymentCardPath);
		const template = card.split("<!-- deployment-card-template:start -->")[1]!;
		expect(template).toBeDefined();
		const sections = [
			"## 一、交付版本与当前状态",
			"## 二、目标环境与制品清单",
			"## 三、备份与执行计划",
			"## 四、数据库变更",
			"## 五、替换后端资源",
			"## 六、替换前端资源",
			"## 七、重启目标服务",
			"## 八、菜单、按钮与权限配置",
			"## 九、验收与回滚",
			"## 十、未执行项与待确认项",
		];
		let previous = -1;
		for (const section of sections) {
			const index = template.indexOf(section);
			expect(index, section).toBeGreaterThan(previous);
			previous = index;
		}
		for (const marker of [
			"dev 集成提交",
			"SQL 脚本与摘要",
			"前置条件/执行顺序",
			"后端 JAR",
			"依赖/资源",
			"源制品 → 目标路径",
			"停止命令",
			"启动命令",
			"按钮动作/权限编码",
			"name/entry/activeRule/base",
			"角色授权",
			"脚本已写 / 已执行 / 已回查",
			"数据库恢复",
			"后端/依赖/前端恢复",
		])
			expect(template).toContain(marker);
	});

	it("keeps card filling honest and deployment/database permissions unchanged", async () => {
		expect(await markdownFiles("agent")).toContain(deploymentCardPath);
		const card = await readPluginFile(deploymentCardPath);
		for (const marker of [
			"只替换占位值",
			"不得删除必填区块",
			"待确认（缺什么）",
			"不适用（原因）",
			"章节顺序不是执行顺序",
			"不填密码、Token、连接串或配置正文",
			"DBX 不执行写入或 DDL",
			"不修改 Nacos",
			"先核对已有项",
			"不扩大角色权限",
			"只重启目标 CustomDev 服务",
			"缺权限/资料/安全远程能力",
			"无法安全恢复时报告停止点",
		])
			expect(card).toContain(marker);
		expect(card).toContain("不能把计划步骤写成已执行");
		expect(card).toContain("仅 dev 测试环境，不做生产部署");
	});

	it("routes an empty project root to the developer instead of the coordinator", async () => {
		const prompt = await readPluginFile("agent/agents/eform.md");
		for (const marker of [
			"空目录或尚未初始化 Git",
			"主控只把处理选项转达用户",
			"优先按 project-config 的仓库地址",
			"克隆/拉取到声明的项目根",
			"不得未经用户选择就改用其他路径的既有检出顶替当前项目根",
			"源码准备、分支同步与全部 Git 操作归开发成员",
			"主控不亲自克隆、拉取、提交或推送",
			"不接手需求、开发、测试、部署等成员工作",
		])
			expect(prompt).toContain(marker);
		expect(prompt).not.toContain("由主控在获准后亲自执行");
		const workflow = await readPluginFile("agent/workflows/studio.md");
		for (const marker of [
			"项目根是空目录或不是 Git 仓库时",
			"优先按 project-config 的远端地址克隆/拉取到项目根",
			"不得自行改用其他目录的既有检出顶替",
			"主控不执行任何环境操作",
			"归开发成员",
			"用户未选择前不派实现任务",
		])
			expect(workflow).toContain(marker);
		expect(workflow).not.toContain("由主控在用户批准后亲自执行");
		const contract = await readPluginFile("agent/operating-contract.md");
		for (const marker of [
			"源码待准备",
			"优先按 project-config 的远端地址克隆/拉取到声明项目根",
			"不得改用远端相同的其他检出顶替声明项目根",
			"被指定复用的检出先核对分支与基线并记录",
			"由开发成员在获准后执行",
			"源码准备、分支同步与全部 Git 写操作归",
			"主控不执行任何 Git 操作",
		])
			expect(contract).toContain(marker);
		expect(contract).not.toContain("由主控在获准后亲自执行");
		const acceptance = await readPluginFile("test/acceptance-cases.md");
		expect(acceptance).toContain("空目录冷启动");
		expect(acceptance).toContain("由开发执行");
	});

	it("keeps the agreed Git sequence, risk-based tests and build-then-card handoff", async () => {
		const contract = await readPluginFile("agent/operating-contract.md");
		for (const marker of [
			"有未提交改动先报告",
			"询问要新建的分支名",
			"每项涉及 `dev`",
			"任务级全权",
			"不插入额外的本地复测",
			"在本地把私有分支合入 `dev`",
			"推送成功且无冲突即视为集成完成",
			"完整 CustomDev",
			"computer-use",
			"本地行为测试",
			"不停止同机其他服务",
			"只交付 dev 前后端资源包与部署信息卡",
			"不处理生产 `main` 分支",
		])
			expect(contract).toContain(marker);
		expect(contract).not.toContain("创建指向 `dev` 的远端 PR");
		const developer = await readPluginFile("agent/agents/developer.md");
		expect(developer).toContain("源码准备与全部 Git 写操作归你");
		expect(developer).toContain("在本地把私有分支合入 `dev`");
		expect(developer).toContain("不创建远端 PR");
		const tester = await readPluginFile("agent/agents/tester.md");
		expect(tester).toContain("不可用/失败时说明原因");
		expect(tester).toContain("不等于跳过本地测试或部署后核对");
		expect(tester).toContain("部署后核对清单");
		const deployer = await readPluginFile("agent/agents/deployer.md");
		expect(deployer).toContain("回滚路径");
		expect(deployer).toContain("不猜目录/命令");
		expect(deployer).toContain("不连接、不替换、不重启测试服务器");
		expect(deployer).toContain("卡面交付不等于已部署");
	});
});
