// Copyright The Open Forge contributors.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const names = ["ap-router", "ap-dev", "ap-test"];
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const catalog = JSON.parse(read("../skills-manifest.json"));
const locales = Object.fromEntries(
	["zh", "en"].map((language) => [
		language,
		JSON.parse(read(`../../../apps/desktop/src/shared/i18n/locales/${language}/skills.json`)).builtin,
	]),
);

// Shipped instruction contracts only; these checks do not evaluate model compliance.
describe("AP scope for default sessions and selected agents or teams", () => {
	it.each(names)("%s advertises optional team use without taking over its workflow", (name) => {
		const document = read(`../${name}/SKILL.md`);
		const description = document.match(/^description: (.+)$/m)?.[1] ?? "";
		expect(description).toContain("未指定 Agent/团队的默认 Code 会话");
		expect(description).toContain("已指定 Agent/团队的会话及成员任务可按需参考");
		expect(description).toContain("不覆盖自身流程、职责和明确约束");
		expect(document).toContain("按自身工作流执行，可按需使用本手册辅助当前环节");
		expect(document).toContain("不因此重新编排流程、改变成员职责或追加工序");
		expect(document).toContain("与自身明确约束冲突时，以自身约束为准");
	});

	it.each(names)("%s keeps the catalog fallback and both discovery languages in scope", (name) => {
		const description = catalog[name].description;
		expect(description).toBe(locales.zh[name].description);
		expect(description).toContain("默认 Code 会话");
		expect(description).toContain("已指定 Agent/团队时可按需参考");
		expect(description).toContain("不覆盖自身流程、职责和明确约束");
		const english = locales.en[name].description;
		expect(english).toContain("default Code sessions");
		expect(english).toContain("selected agent or team");
		expect(english).toContain("as needed");
		expect(english).toContain("workflow, roles, or constraints");
	});

	it("keeps default routing while preventing optional reference from starting another pipeline", () => {
		const router = read("../ap-router/SKILL.md");
		expect(router).toContain("分级 → 计划行 → 载体分工");
		expect(router).toContain("通用子代理（agent_type=general）");
		expect(router).toContain("下文的分级、计划行和载体分工仅用于默认 Code 会话的编排");
		expect(router).not.toContain('任何"做东西"类任务开始时调用');
	});

	it.each(["ap-dev", "ap-test"])("%s does not send selected team members back through AP routing", (name) => {
		const document = read(`../${name}/SKILL.md`);
		expect(document).toContain("第 0 步（仅默认 Code 主会话执行）");
		expect(document).toContain("已指定 Agent/团队的会话及其成员任务、通用子代理均跳过本步");
		expect(document).toContain("不因参考本手册而补 AP 计划行或重新路由");
	});
});
