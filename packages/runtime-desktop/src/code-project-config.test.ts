// Copyright The Open Forge contributors.
import { describe, expect, it } from "vitest";
import {
	importCodeProjectConfig,
	previewLegacyCodeProjectConfig,
	renderCodeProjectConfigMarkdown,
} from "./code-project-config.js";

const git = {
	name: "git repository",
	address: ["https://example.invalid/repo.git", "git@example.invalid:repo.git"],
	devMergeBranch: "dev",
	privateBranch: "feature",
};
const environment = {
	name: "test environment",
	address: "https://test.example.invalid",
	account: "fixture",
	password: "test-value-only",
};
const server = {
	name: "test server",
	ip: "server.example.invalid",
	type: "linux",
	distFolder: "/srv/dist",
	theLocalSharedFolder: "/fixture/share",
};

describe("legacy Code project configuration", () => {
	it("classifies either Git address order and projects preset-compatible deployment fields", () => {
		const entries = [git, environment, server];
		const preview = importCodeProjectConfig(JSON.stringify(entries));
		expect(
			importCodeProjectConfig(
				JSON.stringify([{ ...git, address: [...git.address].reverse() }, environment, server]),
			),
		).toEqual(preview);
		expect(preview.config).toEqual({
			version: 1,
			git: { sshUrl: git.address[1], httpsUrl: git.address[0], devMergeBranch: "dev", privateBranch: "feature" },
			environments: [
				{
					name: environment.name,
					url: environment.address,
					username: environment.account,
					password: environment.password,
				},
			],
			servers: [
				{
					name: server.name,
					host: server.ip,
					os: server.type,
					distFolder: server.distFolder,
					sharedFolder: server.theLocalSharedFolder,
				},
			],
			notes: "",
		});
		const projection = renderCodeProjectConfigMarkdown(preview.config);
		for (const text of [
			"Git 配置",
			"测试环境",
			"测试服务器",
			git.address[0],
			"privateBranch",
			environment.address,
			server.ip,
			"distFolder",
			"theLocalSharedFolder",
		]) {
			expect(projection).toContain(text);
		}
		expect(projection).not.toMatch(/password|test-value-only/);
	});

	it("keeps prose and unknown fields from fenced arrays out of notes until review", () => {
		const database = { name: "database", custom: "unreviewed-database-entry" };
		const text = `# Legacy\r\nText to review\r\n\r\n\`\`\`json\r\n${JSON.stringify([{ ...git, unknown: "unreviewed-git-entry" }, database])}\r\n\`\`\`\r\n`;
		const preview = previewLegacyCodeProjectConfig(text);
		expect(preview.config.git.sshUrl).toBe(git.address[1]);
		for (const part of ["Text to review", "unreviewed-git-entry", "unreviewed-database-entry"]) {
			expect(preview.unreviewed).toContain(part);
			expect(renderCodeProjectConfigMarkdown(preview.config)).not.toContain(part);
		}
		expect(preview.config.notes).toBe("");
	});
});
