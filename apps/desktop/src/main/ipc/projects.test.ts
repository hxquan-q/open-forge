// Copyright The Open Forge contributors.
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { emptyCodeProjectConfig, resolveCodeProjectAiWorkspace } from "@vetta/runtime-desktop";
import type { IpcRenderer } from "electron";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createProjectApi } from "../../preload/apis/project.js";
import { registerProjectsIpc } from "./projects.js";

const ipc = vi.hoisted(() => ({
	handlers: new Map<string, (...args: unknown[]) => unknown>(),
	open: vi.fn(),
	save: vi.fn(),
}));

vi.mock("electron", () => ({
	BrowserWindow: { fromWebContents: () => null },
	dialog: { showOpenDialog: ipc.open, showSaveDialog: ipc.save },
	ipcMain: {
		handle: (channel: string, handler: (...args: unknown[]) => unknown) => ipc.handlers.set(channel, handler),
		removeHandler: (channel: string) => ipc.handlers.delete(channel),
	},
}));
vi.mock("../projects/project-service-instance.js", () => ({ getDesktopProjectService: vi.fn() }));

function renderer() {
	return createProjectApi({
		async invoke(channel: string, input?: unknown) {
			const handler = ipc.handlers.get(channel);
			if (!handler) throw new Error(`Missing IPC channel: ${channel}`);
			return handler({ sender: {} }, input);
		},
	} as IpcRenderer).project;
}

let root: string;
let cleanup: () => void;

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "forge-config-ipc-"));
	vi.stubEnv("VETTA_HOME", join(root, "home"));
	ipc.open.mockReset();
	ipc.save.mockReset();
	cleanup = registerProjectsIpc();
});

afterEach(async () => {
	cleanup();
	vi.unstubAllEnvs();
	await rm(root, { recursive: true, force: true });
});

describe("Code project configuration IPC through preload", () => {
	it("round-trips local and SSH identities and imports an export into another workspace without credentials", async () => {
		const api = renderer();
		const a = join(root, "project-a");
		const b = "ssh://fixture-host/srv/project-b";
		const config = { ...emptyCodeProjectConfig(), environments: [{ name: "test", password: "fixture-only" }] };
		await expect(api.writeCodeConfig({ projectCwd: a, config })).resolves.toEqual({ kind: "ok", value: undefined });
		await expect(api.readCodeConfig(a)).resolves.toMatchObject({ kind: "ok", value: { config, saved: true } });

		const path = join(root, "export.json");
		ipc.save.mockResolvedValueOnce({ canceled: false, filePath: path });
		await expect(api.exportCodeConfig(a)).resolves.toEqual({ kind: "ok", value: true });
		const exported = { ...config, environments: [{ name: "test" }] };
		expect(JSON.parse(await readFile(path, "utf8"))).toEqual(exported);
		ipc.open.mockResolvedValueOnce({ canceled: false, filePaths: [path] });
		const preview = await api.importCodeConfig();
		expect(preview).toEqual({ kind: "ok", value: { config: exported } });
		if (preview.kind !== "ok" || !preview.value) throw new Error("Expected imported preview");
		await expect(stat(resolveCodeProjectAiWorkspace(b).directory)).rejects.toMatchObject({ code: "ENOENT" });
		await api.writeCodeConfig({ projectCwd: b, config: preview.value.config });
		await expect(api.readCodeConfig(b)).resolves.toMatchObject({
			kind: "ok",
			value: { config: exported, saved: true },
		});
	});

	it("cancellation, invalid syntax and unsupported versions leave existing bytes unchanged", async () => {
		const api = renderer();
		const projectCwd = join(root, "project");
		await api.writeCodeConfig({ projectCwd, config: emptyCodeProjectConfig() });
		const workspace = resolveCodeProjectAiWorkspace(projectCwd).directory;
		const json = join(workspace, "project-config.json");
		const notes = join(workspace, "project-config.md");
		const original = await readFile(json);
		const originalNotes = await readFile(notes);
		ipc.open.mockResolvedValueOnce({ canceled: true, filePaths: [] });
		ipc.save.mockResolvedValueOnce({ canceled: true });
		await expect(api.importCodeConfig()).resolves.toEqual({ kind: "ok", value: null });
		await expect(api.exportCodeConfig(projectCwd)).resolves.toEqual({ kind: "ok", value: false });
		const path = join(root, "import.json");
		ipc.open.mockResolvedValue({ canceled: false, filePaths: [path] });
		await writeFile(path, "{ invalid json");
		await expect(api.importCodeConfig()).resolves.toEqual({ kind: "error", code: "invalid" });
		await writeFile(path, '{"version":2}');
		await expect(api.importCodeConfig()).resolves.toEqual({ kind: "error", code: "version" });
		const write = ipc.handlers.get("vetta:projects:write-code-config");
		await expect(write?.({}, { projectCwd, config: { version: 1, git: { sshUrl: 1 } } })).resolves.toEqual({
			kind: "error",
			code: "invalid",
		});
		expect(await readFile(json)).toEqual(original);
		expect(await readFile(notes)).toEqual(originalNotes);
	});

	it("hard-delete cleanup still validates the project path and unregisters the IPC handlers", async () => {
		const api = renderer();
		const projectCwd = join(root, "project");
		await api.writeCodeConfig({ projectCwd, config: emptyCodeProjectConfig() });
		await expect(api.deleteCodeWorkspace("")).rejects.toThrow("Invalid projectCwd");
		await api.deleteCodeWorkspace(projectCwd);
		await expect(stat(resolveCodeProjectAiWorkspace(projectCwd).directory)).rejects.toMatchObject({ code: "ENOENT" });
		cleanup();
		expect(ipc.handlers.has("vetta:projects:delete-code-workspace")).toBe(false);
	});
});
