// Modified by The Open Forge contributors.
import { ipcMain } from "electron";
import {
	deleteCodeProjectAiWorkspace,
	readCodeProjectConfig,
	writeCodeProjectConfig,
} from "../projects/code-project-ai-workspace.js";
import {
	chooseCodeConfigExport,
	chooseCodeConfigImport,
	codeConfigResult,
} from "../projects/code-project-config-files.js";
import { getDesktopProjectService } from "../projects/project-service-instance.js";

const CHANNELS = {
	LIST: "vetta:projects:list",
	CREATE: "vetta:projects:create",
	OPEN: "vetta:projects:open",
	RENAME: "vetta:projects:rename",
	ARCHIVE: "vetta:projects:archive",
	UNARCHIVE: "vetta:projects:unarchive",
	REMOVE: "vetta:projects:remove",
	/** ADR-0151：把已存在目录登记进版块册（allstarProjects，第二册）。 */
	OPEN_ALLSTAR: "vetta:projects:open-allstar",
	REMOVE_ALLSTAR: "vetta:projects:remove-allstar",
	READ_CODE_CONFIG: "vetta:projects:read-code-config",
	WRITE_CODE_CONFIG: "vetta:projects:write-code-config",
	IMPORT_CODE_CONFIG: "vetta:projects:import-code-config",
	EXPORT_CODE_CONFIG: "vetta:projects:export-code-config",
	DELETE_CODE_WORKSPACE: "vetta:projects:delete-code-workspace",
} as const;

function asString(value: unknown): string {
	return typeof value === "string" ? value : "";
}

function asOptionalString(value: unknown): string | undefined {
	return typeof value === "string" && value.length > 0 ? value : undefined;
}

function requireNonEmptyString(value: unknown, field: string): string {
	if (typeof value !== "string" || value.trim().length === 0) throw new Error(`Invalid ${field}`);
	return value;
}

/**
 * 项目增删改查的渲染进程入口。
 *
 * 渲染进程此前自己 `config.get()` → 改数组 → `config.set()`，与插件/Action 走的
 * ProjectService 形成两条并行写路径：校验（绝对路径、必须是目录）只有后者做，
 * 变更广播也只有后者发。这里把渲染进程接回同一个服务，写入只剩一条路径。
 */
export function registerProjectsIpc(): () => void {
	ipcMain.handle(CHANNELS.LIST, () => getDesktopProjectService().list());

	ipcMain.handle(CHANNELS.CREATE, (_event, input: unknown) => {
		const raw = (input ?? {}) as Record<string, unknown>;
		return getDesktopProjectService().create(asString(raw.name), asOptionalString(raw.path));
	});

	ipcMain.handle(CHANNELS.OPEN, (_event, input: unknown) => {
		const raw = (input ?? {}) as Record<string, unknown>;
		return getDesktopProjectService().open(asString(raw.path), asOptionalString(raw.name));
	});

	ipcMain.handle(CHANNELS.RENAME, (_event, input: unknown) => {
		const raw = (input ?? {}) as Record<string, unknown>;
		return getDesktopProjectService().rename(asString(raw.path), asString(raw.name));
	});

	ipcMain.handle(CHANNELS.ARCHIVE, (_event, path: unknown) => getDesktopProjectService().archive(asString(path)));

	ipcMain.handle(CHANNELS.UNARCHIVE, (_event, path: unknown) => getDesktopProjectService().unarchive(asString(path)));

	ipcMain.handle(CHANNELS.REMOVE, (_event, path: unknown) => getDesktopProjectService().remove(asString(path)));

	// ADR-0151 第二册：版块项目与普通项目是两套独立条目，同路径可双册各一条。
	ipcMain.handle(CHANNELS.OPEN_ALLSTAR, (_event, input: unknown) => {
		const raw = (input ?? {}) as Record<string, unknown>;
		return getDesktopProjectService().open(asString(raw.path), asOptionalString(raw.name), "allstar");
	});

	ipcMain.handle(CHANNELS.REMOVE_ALLSTAR, (_event, path: unknown) =>
		getDesktopProjectService().remove(asString(path), "allstar"),
	);

	ipcMain.handle(CHANNELS.READ_CODE_CONFIG, (_event, projectCwd: unknown) =>
		codeConfigResult(() => readCodeProjectConfig(requireNonEmptyString(projectCwd, "projectCwd"))),
	);

	ipcMain.handle(CHANNELS.WRITE_CODE_CONFIG, (_event, input: unknown) => {
		if (typeof input !== "object" || input === null) throw new Error("Invalid Code project config");
		const record = input as Record<string, unknown>;
		return codeConfigResult(() =>
			writeCodeProjectConfig(requireNonEmptyString(record.projectCwd, "projectCwd"), record.config),
		);
	});
	ipcMain.handle(CHANNELS.IMPORT_CODE_CONFIG, (event) => chooseCodeConfigImport(event.sender));
	ipcMain.handle(CHANNELS.EXPORT_CODE_CONFIG, (event, projectCwd: unknown) =>
		chooseCodeConfigExport(event.sender, requireNonEmptyString(projectCwd, "projectCwd")),
	);

	ipcMain.handle(CHANNELS.DELETE_CODE_WORKSPACE, (_event, projectCwd: unknown) =>
		deleteCodeProjectAiWorkspace(requireNonEmptyString(projectCwd, "projectCwd")),
	);

	return () => {
		for (const channel of Object.values(CHANNELS)) ipcMain.removeHandler(channel);
	};
}
