// Copyright The Open Forge contributors.
import { randomUUID } from "node:crypto";
import { readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import {
	CodeProjectConfigError,
	importCodeProjectConfig,
	readExportableCodeProjectConfig,
	resolveCodeProjectAiWorkspace,
} from "@vetta/runtime-desktop";
import { BrowserWindow, dialog } from "electron";
import type { CodeConfigResult } from "../../preload/api-types/project.js";

export async function codeConfigResult<T>(action: () => Promise<T>): Promise<CodeConfigResult<T>> {
	try {
		return { kind: "ok", value: await action() };
	} catch (error: unknown) {
		return { kind: "error", code: error instanceof CodeProjectConfigError ? error.code : "io" };
	}
}

export function chooseCodeConfigImport(sender: Electron.WebContents) {
	return codeConfigResult(async () => {
		const parent = BrowserWindow.fromWebContents(sender);
		const options: Electron.OpenDialogOptions = {
			properties: ["openFile"],
			filters: [{ name: "JSON", extensions: ["json"] }],
		};
		const selection = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
		const path = selection.filePaths[0];
		return selection.canceled || !path ? null : importCodeProjectConfig(await readFile(path, "utf8"));
	});
}

async function writeExportFile(path: string, content: string): Promise<void> {
	const temporary = join(dirname(path), `.${randomUUID()}.tmp`);
	try {
		await writeFile(temporary, content, { flag: "wx", mode: 0o600 });
		await rename(temporary, path);
	} finally {
		await rm(temporary, { force: true }).catch(() => undefined);
	}
}

export function chooseCodeConfigExport(sender: Electron.WebContents, projectCwd: string) {
	return codeConfigResult(async () => {
		const config = await readExportableCodeProjectConfig(projectCwd);
		const parent = BrowserWindow.fromWebContents(sender);
		const options = { defaultPath: "project-config.json", filters: [{ name: "JSON", extensions: ["json"] }] };
		const selection = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options);
		if (selection.canceled || !selection.filePath) return false;
		const root = await realpath(dirname(resolveCodeProjectAiWorkspace(projectCwd).directory));
		const parentDir = await realpath(dirname(selection.filePath));
		const targetRelative = relative(root, parentDir);
		if (
			!targetRelative ||
			(!isAbsolute(targetRelative) && targetRelative !== ".." && !targetRelative.startsWith(`..${sep}`))
		) {
			throw new CodeProjectConfigError("invalid");
		}
		// Replace rather than follow existing symlinks or write through hard links.
		await writeExportFile(selection.filePath, `${JSON.stringify(config, null, 2)}\n`);
		return true;
	});
}
