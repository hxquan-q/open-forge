// Modified by The Open Forge contributors.
import { homedir, tmpdir } from "node:os";
import { isAbsolute, join, posix, relative, resolve } from "node:path";
import {
	type CodingAgentSessionExecutionEnvironmentContext,
	type CodingAgentSessionExecutionEnvironmentFactory,
	type CodingAgentToolEnvironmentFactory,
	createCodingAgentEditPathPolicy,
	createCodingAgentSessionCommandEnvironment,
	createCodingAgentWritePathPolicy,
} from "@vetta/coding-agent/composition";
import {
	CONFIG_DIR_NAME,
	getAgentDir,
	getKnowledgeDir,
	getSceneDir,
	getUserSkillsDir,
	getVettaHomePath,
} from "@vetta/coding-agent/config";
import { CODING_AGENT_READ_TOOL_OPTIONS } from "@vetta/coding-agent/host";
import { SettingsRuntime } from "@vetta/coding-agent/settings";
import {
	createNodeDetachedProcessRegistry,
	createNodeFileToolRegistrations,
	createNodeHostCodingToolEnvironment,
	createNodeHostSessionCommandEnvironment,
	createNodePathBoundaryClassifier,
	createNodeSandboxCodingToolEnvironment,
	createNodeShellEnvironment,
	createNodeSpecializedToolRegistrations,
	getNodeShellCommandPrefix,
	resolveNodeShell,
} from "@vetta/runtime-node/coding";
import { NodeScopedTextStorage } from "@vetta/runtime-node/host";
import { clearSessionGrants } from "@vetta/runtime-node/sandbox";
import { createSshCodingToolEnvironment, createSshPathPolicies } from "@vetta/runtime-ssh";
import { parseProjectLocation } from "@vetta/ssh-transport";
import { resolveCodeProjectAiWorkspace } from "./code-project-ai-workspace.js";
import { ensureCodeProjectAiWorkspace } from "./code-project-ai-workspace-storage.js";
import { createCodeProjectFilePolicies } from "./code-project-file-policy.js";
import { resolveProjectSettingsPath } from "./project-settings-path.js";
import { getDesktopReviewSnapshotStore, registerDesktopReviewSnapshotSession } from "./review-snapshot-runtime.js";
import { resolveDesktopSshConnection } from "./ssh-connection-resolver.js";

const DETACHED_PROCESSES_FILE = "detached-processes.v1.json";

/**
 * Desktop Composition Root selection of Coding Agent's tool implementations.
 *
 * 远程项目（cwd 是 `ssh://<hostId>/<路径>`）换成 SSH 实现，工具逻辑仍是同一份；
 * 传进去的是解析出来的远端绝对路径，而不是 URI——工具内部所有相对路径解析都基于它。
 */
export const createDesktopCodingAgentToolEnvironment: CodingAgentToolEnvironmentFactory = async (context) => {
	const workspace = await resolveSessionCodeWorkspace(context);
	const location = parseProjectLocation(context.cwd);
	if (location.kind === "ssh") {
		const policies = createSshPathPolicies(location.remotePath, {
			workspaceToolRoot: workspace?.toolRoot,
		});
		return createSshCodingToolEnvironment({
			connection: resolveDesktopSshConnection(location.hostId),
			remoteCwd: location.remotePath,
			editPathPolicy: policies.editPathPolicy,
			writePathPolicy: policies.writePathPolicy,
			readPathPolicy: policies.readPathPolicy,
			searchPathPolicy: policies.searchPathPolicy,
			localWorkspaceRoot: workspace?.directory,
			localWorkspaceToolRoot: workspace?.toolRoot,
			readOptions: { ...CODING_AGENT_READ_TOOL_OPTIONS, availableSkillNames: context.availableSkillNames },
			localReadRoots: workspace ? [workspace.directory] : resolveLocalReadRoots(context.agentDir),
			// PDF / OCR / 文档转换依赖本机的引擎：远端文件取回本机处理，产物再传回去。
			createLocalFileToolRegistrations: (localCwd, { ocrExecutionGate }) =>
				createNodeSpecializedToolRegistrations(localCwd, { executionGate: ocrExecutionGate }),
		});
	}
	const host = createDesktopNodeToolHost(context.cwd, context.agentDir);
	const filePolicies = workspace
		? createCodeProjectFilePolicies(context.cwd, workspace.directory, {
				edit: host.editPathPolicy,
				write: host.writePathPolicy,
			})
		: undefined;
	return createNodeHostCodingToolEnvironment({
		cwd: context.cwd,
		toolsDirectory: host.toolsDirectory,
		resolveShell: host.resolveShell,
		environment: host.environment,
		protectedDirectories: host.protectedCommandDirectories,
		editPathPolicy: filePolicies?.edit ?? host.editPathPolicy,
		writePathPolicy: filePolicies?.write ?? host.writePathPolicy,
		readPathPolicy: filePolicies?.read,
		configurationSource: context.configurationSource,
		readOptions: { ...CODING_AGENT_READ_TOOL_OPTIONS, availableSkillNames: context.availableSkillNames },
	});
};

/**
 * Desktop Composition Root selection of Session-local command and sandbox implementations.
 *
 * 远程项目没有可用的沙箱：seatbelt 与 bubblewrap 都是本机进程语义，对远端命令不起
 * 任何作用。这里返回与工具环境同一套 SSH 实现并且**不提供** sandbox，宁可让上层在
 * 需要沙箱时失败，也不给出一个名义上开着、实际不设防的沙箱。
 */
export const createDesktopCodingAgentSessionExecutionEnvironment: CodingAgentSessionExecutionEnvironmentFactory =
	async (context) => {
		const workspace = await resolveSessionCodeWorkspace(context);
		const location = parseProjectLocation(context.cwd);
		if (location.kind === "ssh") {
			const policies = createSshPathPolicies(location.remotePath, {
				workspaceToolRoot: workspace?.toolRoot,
			});
			const environment = createSshCodingToolEnvironment({
				connection: resolveDesktopSshConnection(location.hostId),
				remoteCwd: location.remotePath,
				editPathPolicy: policies.editPathPolicy,
				writePathPolicy: policies.writePathPolicy,
				readPathPolicy: policies.readPathPolicy,
				searchPathPolicy: policies.searchPathPolicy,
				readOptions: { ...CODING_AGENT_READ_TOOL_OPTIONS, availableSkillNames: context.availableSkillNames },
				localWorkspaceRoot: workspace?.directory,
				localWorkspaceToolRoot: workspace?.toolRoot,
				localReadRoots: workspace ? [workspace.directory] : resolveLocalReadRoots(context.agentDir),
			});
			return {
				registrations: environment.registrations,
				backgroundService: environment.backgroundService,
				// 返回一个不提供工具集的沙箱，而不是假装沙箱存在：本机的 seatbelt/bubblewrap
				// 对远端命令毫无作用，给出「名义上开着、实际不设防」的沙箱比明确没有更危险。
				sandbox: { createToolSet: () => undefined },
				dispose: () => environment.dispose(),
			};
		}
		const host = createDesktopNodeToolHost(context.cwd, context.agentDir);
		const filePolicies = workspace
			? createCodeProjectFilePolicies(context.cwd, workspace.directory, {
					edit: host.editPathPolicy,
					write: host.writePathPolicy,
				})
			: undefined;
		// 审查快照只挂本机会话执行环境：远端项目的 before 字节在远端机器上，
		// 本机快照库回滚时写不回去，宁可不产出 review 也不给出不可回滚的假入口。
		registerDesktopReviewSnapshotSession(context.sessionId, context.agentDir);
		const reviewSnapshots = {
			store: getDesktopReviewSnapshotStore(context.agentDir),
			sessionId: context.sessionId,
		};
		const command = createNodeHostSessionCommandEnvironment({
			cwd: context.cwd,
			resolveShell: host.resolveShell,
			environment: host.environment,
			sessionEnvironment: createCodingAgentSessionCommandEnvironment(context.sessionId, context.env),
			protectedDirectories: host.protectedCommandDirectories,
			// 命令留在后台的进程（`&`、`nohup`）被收编成后台任务；记在 Vetta 主目录里，重开这个会话还能看到、能停止。
			detachedProcessRegistry: createNodeDetachedProcessRegistry({
				filePath: join(getVettaHomePath(), DETACHED_PROCESSES_FILE),
				sessionId: context.sessionId,
			}),
		});
		return {
			registrations: [
				...createNodeFileToolRegistrations({
					cwd: context.cwd,
					editPathPolicy: filePolicies?.edit ?? host.editPathPolicy,
					writePathPolicy: filePolicies?.write ?? host.writePathPolicy,
					readPathPolicy: filePolicies?.read,
					configurationSource: context.configurationSource,
					readOptions: { ...CODING_AGENT_READ_TOOL_OPTIONS, availableSkillNames: context.availableSkillNames },
					reviewSnapshots,
				}),
				...command.registrations,
			],
			backgroundService: command.backgroundService,
			sandbox: {
				createToolSet: (options) =>
					createNodeSandboxCodingToolEnvironment({
						...options,
						cwd: context.cwd,
						resolveShell: host.resolveShell,
						environment: command.commandEnvironment,
						protectedDirectories: host.protectedCommandDirectories,
						editPathPolicy: filePolicies?.edit ?? host.editPathPolicy,
						writePathPolicy: filePolicies?.write ?? host.writePathPolicy,
						readPathPolicy: filePolicies?.read,
						configurationSource: context.configurationSource,
						readOptions: { ...CODING_AGENT_READ_TOOL_OPTIONS, availableSkillNames: context.availableSkillNames },
						reviewSnapshots,
					}),
				// ADR-0133 §5(TM-07):mode flip 时清掉本会话 grant 缓存。
				// 远程分支不提供本机沙箱,自然也没有可清的 grant。
				clearSessionGrants,
			},
			dispose: () => command.dispose(),
		};
	};

async function resolveSessionCodeWorkspace(
	context: Pick<
		CodingAgentSessionExecutionEnvironmentContext,
		"cwd" | "agentMode" | "projectIdentity" | "projectAiWorkspaceRoot" | "projectAiWorkspaceToolRoot"
	>,
) {
	if (context.agentMode !== "coding") return undefined;
	const identity = context.projectIdentity ?? context.cwd;
	const resolved = resolveCodeProjectAiWorkspace(identity);
	const expectedToolRoot = parseProjectLocation(identity).kind === "ssh" ? resolved.toolRoot : resolved.directory;
	if (
		(context.projectAiWorkspaceRoot !== undefined &&
			resolve(resolved.directory) !== resolve(context.projectAiWorkspaceRoot)) ||
		(context.projectAiWorkspaceToolRoot !== undefined && expectedToolRoot !== context.projectAiWorkspaceToolRoot)
	) {
		throw new Error("Code session project AI workspace does not match its project identity");
	}
	assertSessionCwdWithinProject(identity, context.cwd);
	await ensureCodeProjectAiWorkspace(identity);
	return resolved;
}

function assertSessionCwdWithinProject(projectIdentity: string, sessionCwd: string): void {
	const project = parseProjectLocation(projectIdentity);
	const session = parseProjectLocation(sessionCwd);
	if (project.kind !== session.kind) throw new Error("Code session cwd does not match its project identity");
	if (project.kind === "ssh" && session.kind === "ssh") {
		const relativePath = posix.relative(project.remotePath, session.remotePath);
		if (
			project.hostId !== session.hostId ||
			(relativePath !== "" &&
				(relativePath === ".." || relativePath.startsWith("../") || posix.isAbsolute(relativePath)))
		) {
			throw new Error("Code session cwd is outside its project identity");
		}
		return;
	}
	if (project.kind === "local" && session.kind === "local") {
		const relativePath = relative(resolve(project.path), resolve(session.path));
		if (
			relativePath !== "" &&
			(relativePath === ".." ||
				relativePath.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) ||
				isAbsolute(relativePath))
		) {
			throw new Error("Code session cwd is outside its project identity");
		}
	}
}

/**
 * Desktop 侧受管编码工具（fd/rg）缓存目录的唯一事实源：会话工厂与诊断导出共用。
 */
export function resolveDesktopCodingToolsDirectory(configuredAgentDir?: string): string {
	return join(configuredAgentDir ?? getAgentDir(), "bin");
}

function createDesktopNodeToolHost(cwd: string, configuredAgentDir?: string) {
	const agentDir = configuredAgentDir ?? getAgentDir();
	const settingsPath = join(agentDir, "settings.json");
	const toolsDirectory = resolveDesktopCodingToolsDirectory(agentDir);
	const settings = SettingsRuntime.fromStorage(
		new NodeScopedTextStorage({
			global: settingsPath,
			project: resolveProjectSettingsPath(cwd, agentDir),
		}),
	);
	const protectedCommandDirectories = [
		resolve(agentDir, "skills"),
		resolve(getUserSkillsDir()),
		resolve(getSceneDir()),
		resolve(cwd, CONFIG_DIR_NAME, "skills"),
	];
	const pathClassifier = createNodePathBoundaryClassifier({
		readOnlyDirectories: [
			...protectedCommandDirectories,
			resolve(homedir(), ".agents", "skills"),
			resolve(cwd, ".agents", "skills"),
		],
		managedDirectory: join(getKnowledgeDir(), "wiki"),
	});
	const boundaries = {
		isProtectedSkillOrScenePath: pathClassifier.isReadOnlyPath,
		isKnowledgeWikiPath: pathClassifier.isManagedPath,
	};
	const resolveShell = () => {
		const shell = resolveNodeShell({ customShellPath: settings.getShellPath(), settingsPath });
		return { ...shell, commandPrefix: getNodeShellCommandPrefix(shell.executable) };
	};

	return {
		toolsDirectory,
		resolveShell,
		environment: () => createNodeShellEnvironment(toolsDirectory),
		protectedCommandDirectories,
		editPathPolicy: createCodingAgentEditPathPolicy(boundaries),
		writePathPolicy: createCodingAgentWritePathPolicy(boundaries),
	};
}

/**
 * 远程会话里仍要从本机读取的目录：宿主交给模型的本机路径都落在这几处。
 *
 * - Vetta 主目录：粘贴图片的缓存、用户技能、场景、会话产物。
 * - agent 目录：通常在主目录之下，自定义位置时单独列出。
 * - 系统临时目录：被截断的命令输出的完整日志、远端后台任务的本地日志。
 * - 应用资源目录：随应用分发的预设插件技能。
 */
function resolveLocalReadRoots(configuredAgentDir: string | undefined): readonly string[] {
	const roots = [
		getVettaHomePath(),
		configuredAgentDir ?? getAgentDir(),
		getUserSkillsDir(),
		getSceneDir(),
		tmpdir(),
		// Electron 主进程才有；CLI 与测试里是 undefined。
		(process as NodeJS.Process & { resourcesPath?: string }).resourcesPath,
	];
	return roots.filter((root): root is string => typeof root === "string" && root.length > 0);
}
