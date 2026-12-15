// Copyright The Open Forge contributors.
import { mkdir, mkdtemp, readFile, rm, rmdir, stat, symlink, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
	emptyCodeProjectConfig,
	readExportableCodeProjectConfig,
	resolveCodeProjectAiWorkspace,
} from "@vetta/runtime-desktop";
import { afterEach, describe, expect, it } from "vitest";
import {
	deleteCodeProjectAiWorkspace,
	ensureCodeProjectAiWorkspace,
	type LegacyProjectFilePort,
	readCodeProjectConfig,
	writeCodeProjectConfig,
} from "./code-project-ai-workspace.js";

const temporaryRoots: string[] = [];

afterEach(async () => {
	for (const root of temporaryRoots.splice(0)) await rm(root, { recursive: true, force: true });
});

describe("ensureCodeProjectAiWorkspace Memory/Journal migration", () => {
	it("copies each legacy file before removing its source", async () => {
		const { project, vettaHome } = await fixture();
		const files = memoryFiles({ "MEMORY.md": "memory", "JOURNAL.md": "journal" });

		const workspace = await ensureCodeProjectAiWorkspace(project, { vettaHome, legacyFiles: files.port });

		expect(workspace.migration).toEqual({ "MEMORY.md": "migrated", "JOURNAL.md": "migrated" });
		expect(await readFile(join(workspace.directory, "MEMORY.md"), "utf8")).toBe("memory");
		expect(await readFile(join(workspace.directory, "JOURNAL.md"), "utf8")).toBe("journal");
		expect(files.sources.size).toBe(0);
	});

	it("does not overwrite a destination conflict or remove its source, while migrating the other file", async () => {
		const { project, vettaHome } = await fixture();
		const directory = resolveCodeProjectAiWorkspace(project, { vettaHome }).directory;
		await mkdir(directory, { recursive: true });
		await writeFile(join(directory, "MEMORY.md"), "existing destination");
		const files = memoryFiles({ "MEMORY.md": "legacy memory", "JOURNAL.md": "legacy journal" });

		const workspace = await ensureCodeProjectAiWorkspace(project, { vettaHome, legacyFiles: files.port });

		expect(workspace.migration).toEqual({ "MEMORY.md": "conflict", "JOURNAL.md": "migrated" });
		expect(await readFile(join(directory, "MEMORY.md"), "utf8")).toBe("existing destination");
		expect(files.sources.get("MEMORY.md")).toBe("legacy memory");
		expect(files.sources.has("JOURNAL.md")).toBe(false);
	});

	it("keeps a failed source and continues the independent file migration", async () => {
		const { project, vettaHome } = await fixture();
		const sources = new Map([["JOURNAL.md", "journal"]]);
		const files: LegacyProjectFilePort = {
			read: async (_cwd, fileName) => {
				if (fileName === "MEMORY.md") throw new Error("read failed");
				const content = sources.get(fileName);
				return content === undefined ? undefined : Buffer.from(content);
			},
			remove: async (_cwd, fileName) => {
				sources.delete(fileName);
			},
		};

		const workspace = await ensureCodeProjectAiWorkspace(project, { vettaHome, legacyFiles: files });

		expect(workspace.migration).toEqual({ "MEMORY.md": "copy-failed", "JOURNAL.md": "migrated" });
		expect(await readFile(join(workspace.directory, "JOURNAL.md"), "utf8")).toBe("journal");
		expect(sources.get("JOURNAL.md")).toBeUndefined();
	});

	it("keeps the old source when cleanup fails after the destination copy", async () => {
		const { project, vettaHome } = await fixture();
		const files: LegacyProjectFilePort = {
			read: async () => Buffer.from("legacy"),
			remove: async () => {
				throw new Error("remove failed");
			},
		};

		const workspace = await ensureCodeProjectAiWorkspace(project, { vettaHome, legacyFiles: files });

		expect(workspace.migration["MEMORY.md"]).toBe("source-retained");
		expect(await readFile(join(workspace.directory, "MEMORY.md"), "utf8")).toBe("legacy");
	});

	it("rejects a workspace directory that is a symlink", async () => {
		const { project, vettaHome } = await fixture();
		const directory = resolveCodeProjectAiWorkspace(project, { vettaHome }).directory;
		const outside = join(vettaHome, "outside");
		await mkdir(dirname(directory), { recursive: true });
		await mkdir(outside, { recursive: true });
		await symlink(outside, directory, process.platform === "win32" ? "junction" : "dir");

		await expect(ensureCodeProjectAiWorkspace(project, { vettaHome })).rejects.toThrow("real directory");
	});

	it("does not migrate the old project-local configuration file", async () => {
		const { project, vettaHome } = await fixture();
		const oldConfig = join(project, ".vetta", "allstar", "project-config.md");
		await mkdir(dirname(oldConfig), { recursive: true });
		await writeFile(oldConfig, "legacy project config");

		expect(await readCodeProjectConfig(project, { vettaHome })).toEqual({
			config: emptyCodeProjectConfig(),
			pending: false,
			saved: false,
			legacy: false,
		});
		await expect(stat(resolveCodeProjectAiWorkspace(project, { vettaHome }).directory)).rejects.toMatchObject({
			code: "ENOENT",
		});
		expect(await readFile(oldConfig, "utf8")).toBe("legacy project config");
	});

	it("previews legacy Markdown without writing, backs it up byte-for-byte and can restore it on rollback", async () => {
		const { project, vettaHome } = await fixture();
		const options = { vettaHome };
		const directory = resolveCodeProjectAiWorkspace(project, options).directory;
		const markdown = join(directory, "project-config.md");
		const backup = join(directory, "project-config.legacy.md");
		const json = join(directory, "project-config.json");
		const original = Buffer.from("\uFEFF# Project\r\n\r\n  arbitrary text\r\n");
		await mkdir(directory, { recursive: true });
		await writeFile(markdown, original);
		const preview = await readCodeProjectConfig(project, options);
		expect(preview).toEqual({
			config: emptyCodeProjectConfig(),
			pending: false,
			saved: false,
			legacy: true,
			unreviewed: original.toString(),
		});
		await expect(stat(json)).rejects.toMatchObject({ code: "ENOENT" });
		await expect(stat(backup)).rejects.toMatchObject({ code: "ENOENT" });
		const config = { ...preview.config, notes: "Reviewed details" };
		await writeCodeProjectConfig(project, config, options);
		expect(await readFile(backup)).toEqual(original);
		expect(await readFile(markdown, "utf8")).toBe("## 其他\n\nReviewed details\n");
		expect(await readCodeProjectConfig(project, options)).toEqual({
			config,
			pending: false,
			saved: true,
			legacy: false,
		});
		await writeCodeProjectConfig(project, config, options);
		expect(await readFile(backup)).toEqual(original);

		await writeFile(markdown, await readFile(backup));
		await unlink(json);
		expect(await readFile(markdown)).toEqual(original);
		expect(await readCodeProjectConfig(project, options)).toEqual(preview);
	});

	it("reads old structured configs without rewriting and saves migrated server notes without losing paths", async () => {
		const { project, vettaHome } = await fixture();
		const options = { vettaHome };
		const { directory } = resolveCodeProjectAiWorkspace(project, options);
		const json = join(directory, "project-config.json");
		const markdown = join(directory, "project-config.md");
		const raw = JSON.stringify({
			...emptyCodeProjectConfig(),
			servers: [{ name: "Test", sharedFolder: "/fixture/share", password: "fixture-only" }],
		});
		await mkdir(directory, { recursive: true });
		await writeFile(json, raw);
		const { config, saved } = await readCodeProjectConfig(project, options);
		expect(saved).toBe(true);
		expect(await readFile(json, "utf8")).toBe(raw);
		const notes = "本机共享文件夹: /fixture/share";
		expect(config.servers).toEqual([{ name: "Test", notes, password: "fixture-only" }]);
		expect(await readExportableCodeProjectConfig(project, options)).toEqual({
			...config,
			servers: [{ name: "Test", notes }],
		});
		await writeCodeProjectConfig(project, config, options);
		expect(JSON.parse(await readFile(json, "utf8"))).toEqual(config);
		expect((await readCodeProjectConfig(project, options)).config).toEqual(config);
		const projection = await readFile(markdown, "utf8");
		expect(projection).toContain(notes);
		expect(projection).not.toMatch(/sharedFolder|fixture-only/);
	});

	it("reports partial saves, exports the last committed version and repairs the projection on retry", async () => {
		const { project, vettaHome } = await fixture();
		const options = { vettaHome };
		const directory = resolveCodeProjectAiWorkspace(project, options).directory;
		const markdown = join(directory, "project-config.md");
		const previous = { ...emptyCodeProjectConfig(), notes: "previous" };
		const candidate = { ...previous, notes: "new", servers: [{ host: "example.invalid", password: "fixture-only" }] };
		await writeCodeProjectConfig(project, previous, options);
		await unlink(markdown);
		await mkdir(markdown);
		await expect(writeCodeProjectConfig(project, candidate, options)).rejects.toMatchObject({ code: "projection" });
		expect(await readCodeProjectConfig(project, options)).toEqual({
			config: candidate,
			pending: true,
			saved: true,
			legacy: false,
		});
		expect(await readExportableCodeProjectConfig(project, options)).toEqual(previous);
		await rmdir(markdown);
		await writeCodeProjectConfig(project, candidate, options);
		expect(await readCodeProjectConfig(project, options)).toEqual({
			config: candidate,
			pending: false,
			saved: true,
			legacy: false,
		});
		expect(await readExportableCodeProjectConfig(project, options)).toEqual({
			...candidate,
			servers: [{ host: "example.invalid" }],
		});
		expect(await readFile(markdown, "utf8")).toContain('"ip": "example.invalid"');
		expect(await readFile(markdown, "utf8")).not.toMatch(/password|fixture-only/);
	});

	it("orders exports on either side of a concurrent successful save", async () => {
		const { project, vettaHome } = await fixture();
		const options = { vettaHome };
		const previous = { ...emptyCodeProjectConfig(), notes: "previous" };
		const next = { ...previous, notes: "next" };
		await writeCodeProjectConfig(project, previous, options);
		const before = readExportableCodeProjectConfig(project, options);
		const save = writeCodeProjectConfig(project, next, options);
		const after = readExportableCodeProjectConfig(project, options);
		await expect(Promise.all([before, save, after])).resolves.toEqual([previous, undefined, next]);
	});

	it("hard-deleting a project removes its AI workspace and only its own", async () => {
		const { project, vettaHome } = await fixture();
		const options = { vettaHome };
		const other = join(dirname(project), "other-project");
		const workspace = resolveCodeProjectAiWorkspace(project, options);
		const otherWorkspace = resolveCodeProjectAiWorkspace(other, options);
		await writeCodeProjectConfig(project, emptyCodeProjectConfig(), options);
		await ensureCodeProjectAiWorkspace(other, options);

		await deleteCodeProjectAiWorkspace(project, options);

		await expect(stat(workspace.directory)).rejects.toMatchObject({ code: "ENOENT" });
		await expect(stat(otherWorkspace.directory)).resolves.toBeDefined();
		// 从未建过工作区的项目重复硬删除不报错，与流程重试语义兼容。
		await expect(deleteCodeProjectAiWorkspace(join(dirname(project), "ghost"), options)).resolves.toBeUndefined();
	});
});

async function fixture(): Promise<{ readonly project: string; readonly vettaHome: string }> {
	const root = await mkdtemp(join(tmpdir(), "code-project-workspace-"));
	temporaryRoots.push(root);
	const project = join(root, "project");
	const vettaHome = join(root, "vetta-home");
	return { project, vettaHome };
}

function memoryFiles(initial: Readonly<Record<string, string>>): {
	readonly port: LegacyProjectFilePort;
	readonly sources: Map<string, string>;
} {
	const sources = new Map(Object.entries(initial));
	return {
		sources,
		port: {
			read: async (_cwd, fileName) => {
				const content = sources.get(fileName);
				return content === undefined ? undefined : Buffer.from(content);
			},
			remove: async (_cwd, fileName) => {
				sources.delete(fileName);
			},
		},
	};
}
