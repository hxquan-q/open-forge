// Modified by The Open Forge contributors.
import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import nodePath from "node:path";
import type { DesktopCommandResult } from "../shared/desktop-command.js";
import type { DocToPdfDetectedBackend, DocToPdfOperations } from "../tools/doc-to-pdf/doc-to-pdf-tool.js";
import { createNodeCommandProcessHost, type NodeCommandProcessPort } from "./command-process.js";

const PROCESS_TIMEOUT_MS = 60_000;
const PROCESS_MAX_BUFFER_BYTES = 1024 * 1024;

export interface NodeDocToPdfOperationsOptions {
	readonly platform?: NodeJS.Platform;
	readonly commandProcess?: NodeCommandProcessPort;
	/** `detect` 用：后端安装探测（macOS 应用包等）。 */
	readonly fileExists?: (filePath: string) => Promise<boolean>;
	/** 产物校验用：返回 `undefined` 表示文件不存在或不可读。 */
	readonly fileStat?: (filePath: string) => Promise<{ readonly sizeBytes: number } | undefined>;
}

/** Microsoft Office/WPS 的本地宿主操作；Runtime Tool 只消费 DocToPdfOperations。 */
export function createNodeDocToPdfOperations(options: NodeDocToPdfOperationsOptions = {}): DocToPdfOperations {
	const platform = options.platform ?? process.platform;
	const commandProcess = options.commandProcess ?? createNodeCommandProcessHost();
	const exists = options.fileExists ?? defaultFileExists;
	const fileStat = options.fileStat ?? defaultFileStat;
	return {
		detect: () => detectBackend(platform, commandProcess, exists),
		convert: (inputPath, outputPath, backend) =>
			convertDocument(platform, commandProcess, inputPath, outputPath, backend, exists, fileStat),
	};
}

async function detectBackend(
	platform: NodeJS.Platform,
	commandProcess: NodeCommandProcessPort,
	fileExists: (filePath: string) => Promise<boolean>,
): Promise<DocToPdfDetectedBackend | null> {
	if (platform === "darwin") {
		if (await fileExists("/Applications/Microsoft Word.app")) {
			return { type: "msoffice", label: "Microsoft Office (macOS)" };
		}
		if (await fileExists("/Applications/wpsoffice.app")) {
			return { type: "wps", label: "WPS Office (macOS)" };
		}
		return null;
	}
	if (platform === "win32") {
		if (
			await commandSucceeds(commandProcess, "powershell", [
				"-NoProfile",
				"-NonInteractive",
				"-Command",
				"Get-ItemProperty HKLM:\\SOFTWARE\\Microsoft\\Office\\*\\Word -ErrorAction Stop",
			])
		) {
			return { type: "msoffice", label: "Microsoft Office (Windows)" };
		}
		if (await commandSucceeds(commandProcess, "which", ["winword"])) {
			return { type: "msoffice", label: "Microsoft Office (Windows)" };
		}
		if (
			await commandSucceeds(commandProcess, "powershell", [
				"-NoProfile",
				"-NonInteractive",
				"-Command",
				"Get-ItemProperty HKLM:\\SOFTWARE\\Kingsoft\\Office -ErrorAction Stop",
			])
		) {
			return { type: "wps", label: "WPS Office (Windows)" };
		}
		if (await commandSucceeds(commandProcess, "which", ["wps"])) {
			return { type: "wps", label: "WPS Office (Windows)" };
		}
		return null;
	}
	if (platform === "linux" && (await commandSucceeds(commandProcess, "which", ["wps"]))) {
		return { type: "wps", label: "WPS Office (Linux)" };
	}
	return null;
}

interface ConversionCommand {
	readonly executable: string;
	readonly args: readonly string[];
	readonly detached?: boolean;
}

function buildConversionCommand(
	platform: NodeJS.Platform,
	inputPath: string,
	outputPath: string,
	backend: DocToPdfDetectedBackend,
): ConversionCommand {
	if (backend.type === "msoffice" && platform === "darwin") {
		const script = `
tell application "Microsoft Word"
	set wasRunning to running
	open POSIX file "${escapeAppleScript(inputPath)}"
	set theDoc to active document
	save as theDoc file format format PDF file name POSIX file "${escapeAppleScript(outputPath)}"
	close theDoc saving no
	if not wasRunning then quit
end tell`;
		return { executable: "osascript", args: ["-e", script] };
	}
	if (backend.type === "msoffice" && platform === "win32") {
		const script = `
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$word = New-Object -ComObject Word.Application
$word.Visible = $false
try {
	$doc = $word.Documents.Open(${toWordPathLiteral(inputPath)})
	$doc.SaveAs2(${toWordPathLiteral(outputPath)}, 17)
	$doc.Close()
} finally {
	$word.Quit()
	[System.Runtime.Interopservices.Marshal]::ReleaseComObject($word) | Out-Null
}`;
		// On Windows, a detached PowerShell can exit 0 without running the Word script (BUG-0227).
		return { executable: "powershell", args: ["-NoProfile", "-NonInteractive", "-Command", script], detached: false };
	}
	if (backend.type === "wps" && platform === "darwin") {
		return {
			executable: "/Applications/wpsoffice.app/Contents/MacOS/wps",
			args: ["--headless", "--convert-to", "pdf", "--outdir", nodePath.dirname(outputPath), inputPath],
		};
	}
	if (backend.type === "wps" && platform === "win32") {
		const script = `
$wps = New-Object -ComObject WPS.Application
$wps.Visible = $false
try {
	$doc = $wps.Documents.Open("${escapeWindowsPath(inputPath)}")
	$doc.ExportAsFixedFormat("${escapeWindowsPath(outputPath)}", 0)
	$doc.Close()
} finally {
	$wps.Quit()
	[System.Runtime.Interopservices.Marshal]::ReleaseComObject($wps) | Out-Null
}`;
		return { executable: "powershell", args: ["-NoProfile", "-NonInteractive", "-Command", script] };
	}
	if (backend.type === "wps" && platform === "linux") {
		return {
			executable: "wps",
			args: ["--headless", "--convert-to", "pdf", "--outdir", nodePath.dirname(outputPath), inputPath],
		};
	}
	throw new Error(
		`${backend.type === "msoffice" ? "Microsoft Office" : "WPS Office"} conversion is not supported on ${platform}`,
	);
}

/** COM 拉起的 Office 进程独立于 powershell 进程树，进程树终止杀不到它；仅 win32 参与清理。 */
const WINDOWS_OFFICE_PROCESS_IMAGES: Record<DocToPdfDetectedBackend["type"], string> = {
	msoffice: "WINWORD.EXE",
	wps: "wps.exe",
};

async function convertDocument(
	platform: NodeJS.Platform,
	commandProcess: NodeCommandProcessPort,
	inputPath: string,
	outputPath: string,
	backend: DocToPdfDetectedBackend,
	directoryExists: (filePath: string) => Promise<boolean>,
	fileStat: (filePath: string) => Promise<{ readonly sizeBytes: number } | undefined>,
): Promise<string> {
	const command = buildConversionCommand(platform, inputPath, outputPath, backend);
	const win32 = platform === "win32";
	// 探测失败按“用户可能自己开着”处理：宁可不清理，也不误杀用户的 Office 实例。
	const officeImage = win32 ? WINDOWS_OFFICE_PROCESS_IMAGES[backend.type] : undefined;
	const preExistingOffice = officeImage ? await isProcessRunning(commandProcess, officeImage) : false;
	try {
		const result = await runProcess(commandProcess, command.executable, command.args, command.detached);
		if (result.code !== 0) {
			throw new Error(result.stderr.trim() || `${command.executable} exited with code ${result.code}`);
		}
	} catch (error) {
		if (officeImage && !preExistingOffice) {
			await terminateLingeringProcess(commandProcess, officeImage);
		}
		throw error;
	}
	await ensureOutputArtifact(outputPath, backend.label, directoryExists, fileStat);
	return outputPath;
}

async function ensureOutputArtifact(
	outputPath: string,
	backendLabel: string,
	directoryExists: (filePath: string) => Promise<boolean>,
	fileStat: (filePath: string) => Promise<{ readonly sizeBytes: number } | undefined>,
): Promise<void> {
	const artifact = await fileStat(outputPath);
	if (!artifact) {
		const directoryReady = await directoryExists(nodePath.dirname(outputPath));
		throw new Error(
			`Output PDF was not written by ${backendLabel} even though the conversion command succeeded: ${outputPath}` +
				`\nOutput directory exists: ${directoryReady ? "yes" : "no"}`,
		);
	}
	if (artifact.sizeBytes <= 0) {
		throw new Error(`Output PDF written by ${backendLabel} is empty (0 bytes): ${outputPath}`);
	}
}

async function isProcessRunning(commandProcess: NodeCommandProcessPort, image: string): Promise<boolean> {
	try {
		const result = await runProcess(commandProcess, "tasklist", [
			"/FI",
			`IMAGENAME eq ${image}`,
			"/FO",
			"CSV",
			"/NH",
		]);
		return result.stdout.toLowerCase().includes(image.toLowerCase());
	} catch {
		return true;
	}
}

async function terminateLingeringProcess(commandProcess: NodeCommandProcessPort, image: string): Promise<void> {
	if (!(await isProcessRunning(commandProcess, image))) {
		return;
	}
	try {
		await runProcess(commandProcess, "taskkill", ["/IM", image, "/F"]);
	} catch {
		// 尽力而为：清理失败不应掩盖原始转换错误。
	}
}

async function commandSucceeds(
	commandProcess: NodeCommandProcessPort,
	executable: string,
	args: readonly string[],
): Promise<boolean> {
	try {
		return (await runProcess(commandProcess, executable, args)).code === 0;
	} catch {
		return false;
	}
}

function runProcess(
	commandProcess: NodeCommandProcessPort,
	executable: string,
	args: readonly string[],
	detached?: boolean,
): Promise<DesktopCommandResult> {
	return commandProcess.run(executable, args, {
		timeoutMs: PROCESS_TIMEOUT_MS,
		maxBufferBytes: PROCESS_MAX_BUFFER_BYTES,
		...(detached === undefined ? {} : { detached }),
	});
}

async function defaultFileExists(filePath: string): Promise<boolean> {
	try {
		await access(filePath, constants.F_OK);
		return true;
	} catch {
		return false;
	}
}

async function defaultFileStat(filePath: string): Promise<{ readonly sizeBytes: number } | undefined> {
	try {
		const info = await stat(filePath);
		if (!info.isFile()) {
			return undefined;
		}
		return { sizeBytes: info.size };
	} catch {
		return undefined;
	}
}

function escapeAppleScript(value: string): string {
	return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function toWordPathLiteral(value: string): string {
	// PowerShell treats smart single quotes as delimiters too, but does not escape backslashes.
	return `'${nodePath.win32.normalize(value).replace(/['\u2018\u2019\u201A\u201B]/g, (quote) => quote + quote)}'`;
}

function escapeWindowsPath(value: string): string {
	return value.replace(/\\/g, "\\\\");
}
