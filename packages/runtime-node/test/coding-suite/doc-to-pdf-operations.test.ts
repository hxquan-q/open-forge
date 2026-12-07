// Modified by The Open Forge contributors.
import type { CommandProcessPort, DesktopCommandResult } from "@vetta/runtime-node/coding";
import { describe, expect, it } from "vitest";
import { createNodeDocToPdfOperations } from "../../src/coding/host/doc-to-pdf-operations.js";

describe("Node doc-to-pdf host operations", () => {
	it("detects macOS Office installations through the file-system port", async () => {
		const operations = createNodeDocToPdfOperations({
			platform: "darwin",
			commandProcess: processFixture([]).port,
			fileExists: async (filePath) => filePath === "/Applications/Microsoft Word.app",
		});

		await expect(operations.detect()).resolves.toEqual({
			type: "msoffice",
			label: "Microsoft Office (macOS)",
		});
	});

	it("preserves Windows registry and PATH fallback order", async () => {
		const fixture = processFixture([result(1, "", "missing registry"), result(0)]);
		const operations = createNodeDocToPdfOperations({
			platform: "win32",
			commandProcess: fixture.port,
		});

		await expect(operations.detect()).resolves.toEqual({
			type: "msoffice",
			label: "Microsoft Office (Windows)",
		});
		expect(fixture.calls.map(({ executable, args }) => ({ executable, args }))).toEqual([
			{
				executable: "powershell",
				args: [
					"-NoProfile",
					"-NonInteractive",
					"-Command",
					"Get-ItemProperty HKLM:\\SOFTWARE\\Microsoft\\Office\\*\\Word -ErrorAction Stop",
				],
			},
			{ executable: "which", args: ["winword"] },
		]);
	});

	it("detects and invokes Linux WPS with the existing output contract", async () => {
		const fixture = processFixture([result(0), result(0)]);
		const operations = createNodeDocToPdfOperations({
			platform: "linux",
			commandProcess: fixture.port,
			fileStat: async (filePath) => (filePath === "/work/output.pdf" ? { sizeBytes: 1024 } : undefined),
		});
		const backend = await operations.detect();
		if (!backend) throw new Error("Expected Linux WPS backend");

		await expect(operations.convert("/work/input.docx", "/work/output.pdf", backend)).resolves.toBe(
			"/work/output.pdf",
		);
		expect(fixture.calls[1]).toMatchObject({
			executable: "wps",
			args: ["--headless", "--convert-to", "pdf", "--outdir", "/work", "/work/input.docx"],
			options: { timeoutMs: 60_000, maxBufferBytes: 1024 * 1024 },
		});
	});

	it("builds platform conversion commands and reports unsupported combinations", async () => {
		const macFixture = processFixture([result(0)]);
		const macOperations = createNodeDocToPdfOperations({
			platform: "darwin",
			commandProcess: macFixture.port,
			fileStat: async () => ({ sizeBytes: 1024 }),
		});
		await macOperations.convert("/work/input.docx", "/work/output.pdf", {
			type: "msoffice",
			label: "Microsoft Office (macOS)",
		});
		expect(macFixture.calls[0]?.executable).toBe("osascript");
		expect(macFixture.calls[0]?.args[1]).toContain(
			'save as theDoc file format format PDF file name POSIX file "/work/output.pdf"',
		);

		const unsupported = createNodeDocToPdfOperations({
			platform: "freebsd",
			commandProcess: processFixture([]).port,
		});
		await expect(unsupported.detect()).resolves.toBeNull();
		await expect(
			unsupported.convert("input.docx", "output.pdf", { type: "msoffice", label: "Office" }),
		).rejects.toThrow("Microsoft Office conversion is not supported on freebsd");
	});

	it("rejects failed conversion commands with their stderr", async () => {
		const operations = createNodeDocToPdfOperations({
			platform: "linux",
			commandProcess: processFixture([result(2, "", "conversion failed")]).port,
		});

		await expect(operations.convert("input.docx", "output.pdf", { type: "wps", label: "WPS" })).rejects.toThrow(
			"conversion failed",
		);
	});

	it("fails when Windows Word COM reports success but the output PDF was never written", async () => {
		// 复现 BUG-0227：进程退出码 0（旧实现据此返回成功）但文件从未落盘。
		const fixture = processFixture([
			result(0), // registry detect
			result(0), // tasklist probe: no pre-existing WINWORD
			result(0), // conversion command "succeeds" without writing anything
		]);
		const operations = createNodeDocToPdfOperations({
			platform: "win32",
			commandProcess: fixture.port,
			fileStat: async () => undefined,
		});

		await expect(
			operations.convert("C:/work/input.doc", "C:/work/output.pdf", {
				type: "msoffice",
				label: "Microsoft Office (Windows)",
			}),
		).rejects.toThrow(/Output PDF was not written.*C:\/work\/output\.pdf/s);
	});

	it("diagnoses a missing output directory when the artifact is absent", async () => {
		const fixture = processFixture([
			result(0), // registry detect
			result(0), // tasklist probe
			result(0), // conversion
		]);
		const operations = createNodeDocToPdfOperations({
			platform: "win32",
			commandProcess: fixture.port,
			fileStat: async () => undefined,
			fileExists: async () => false,
		});

		await expect(
			operations.convert("C:/work/input.doc", "C:/missing-dir/output.pdf", {
				type: "msoffice",
				label: "Microsoft Office (Windows)",
			}),
		).rejects.toThrow(/Output PDF was not written.*Output directory exists: no/s);
	});

	it("rejects a zero-byte output PDF", async () => {
		const fixture = processFixture([
			result(0), // registry detect
			result(0), // tasklist probe
			result(0), // conversion
		]);
		const operations = createNodeDocToPdfOperations({
			platform: "win32",
			commandProcess: fixture.port,
			fileStat: async () => ({ sizeBytes: 0 }),
		});

		await expect(
			operations.convert("C:/work/input.doc", "C:/work/output.pdf", {
				type: "msoffice",
				label: "Microsoft Office (Windows)",
			}),
		).rejects.toThrow(/Output PDF written by Microsoft Office \(Windows\) is empty \(0 bytes\)/);
	});

	it("succeeds when Windows Word COM writes a non-empty PDF and skips cleanup", async () => {
		const fixture = processFixture([
			result(0), // tasklist probe
			result(0), // conversion
		]);
		const operations = createNodeDocToPdfOperations({
			platform: "win32",
			commandProcess: fixture.port,
			fileStat: async (filePath) => (filePath === "C:/work/output.pdf" ? { sizeBytes: 4096 } : undefined),
		});

		await expect(
			operations.convert("C:/work/input.doc", "C:/work/output.pdf", {
				type: "msoffice",
				label: "Microsoft Office (Windows)",
			}),
		).resolves.toBe("C:/work/output.pdf");
		// 成功路径不触发 taskkill。
		expect(fixture.calls.map(({ executable }) => executable)).not.toContain("taskkill");
		const conversion = fixture.calls[1];
		expect(conversion).toMatchObject({ executable: "powershell", options: { detached: false, timeoutMs: 60_000 } });
		expect(fixture.calls[0]?.options).not.toHaveProperty("detached");
		expect(conversion?.args.slice(0, 2)).toEqual(["-NoProfile", "-NonInteractive"]);
		expect(conversion?.args[3]).toContain(String.raw`$doc.SaveAs2('C:\work\output.pdf', 17)`);
	});

	it.each([
		{
			input: "C:/docs/检 1110.doc",
			output: String.raw`D:\reports/验收.pdf`,
			wordInput: String.raw`C:\docs\检 1110.doc`,
			wordOutput: String.raw`D:\reports\验收.pdf`,
		},
		{
			input: "//server/share/O'Brien ‘终版’ $draft.doc",
			output: "//server/share/表单/O'Brien $draft.pdf",
			wordInput: String.raw`\\server\share\O''Brien ‘‘终版’’ $draft.doc`,
			wordOutput: String.raw`\\server\share\表单\O''Brien $draft.pdf`,
		},
	])("passes native literal paths to Windows Word: $input", async ({ input, output, wordInput, wordOutput }) => {
		const fixture = processFixture([result(0), result(0)]);
		const operations = createNodeDocToPdfOperations({
			platform: "win32",
			commandProcess: fixture.port,
			fileStat: async (path) => (path === output ? { sizeBytes: 4096 } : undefined),
		});

		await expect(
			operations.convert(input, output, { type: "msoffice", label: "Microsoft Office (Windows)" }),
		).resolves.toBe(output);
		const script = fixture.calls[1]?.args[3];
		expect(script).toContain(`$word.Documents.Open('${wordInput}')`);
		expect(script).toContain(`$doc.SaveAs2('${wordOutput}', 17)`);
	});

	it("leaves the Windows WPS conversion launch mode unchanged", async () => {
		const fixture = processFixture([result(0), result(0)]);
		const operations = createNodeDocToPdfOperations({
			platform: "win32",
			commandProcess: fixture.port,
			fileStat: async () => ({ sizeBytes: 4096 }),
		});

		await expect(
			operations.convert("C:/work/input.doc", "C:/work/output.pdf", { type: "wps", label: "WPS Office (Windows)" }),
		).resolves.toBe("C:/work/output.pdf");
		expect(fixture.calls[1]?.options).not.toHaveProperty("detached");
	});

	it("verifies artifacts for the macOS WPS and Linux WPS backends too", async () => {
		const macFixture = processFixture([result(0)]);
		const macOperations = createNodeDocToPdfOperations({
			platform: "darwin",
			commandProcess: macFixture.port,
			fileStat: async () => undefined,
		});
		await expect(
			macOperations.convert("/work/input.docx", "/work/output.pdf", { type: "wps", label: "WPS Office (macOS)" }),
		).rejects.toThrow(/Output PDF was not written/);

		const linuxFixture = processFixture([result(0), result(0)]);
		const linuxOperations = createNodeDocToPdfOperations({
			platform: "linux",
			commandProcess: linuxFixture.port,
			fileStat: async () => undefined,
		});
		await expect(
			linuxOperations.convert("/work/input.docx", "/work/output.pdf", { type: "wps", label: "WPS Office (Linux)" }),
		).rejects.toThrow(/Output PDF was not written/);
	});

	it("terminates a self-launched Office process after a failed Windows conversion", async () => {
		const fixture = processFixture([
			result(0), // tasklist probe: WINWORD absent before conversion (self-launched)
			result(1, "", "COM failure"), // conversion fails
			result(0, '"WINWORD.EXE","1234"'), // tasklist after failure: lingering process
			result(0), // taskkill succeeds
		]);
		const operations = createNodeDocToPdfOperations({
			platform: "win32",
			commandProcess: fixture.port,
		});

		await expect(
			operations.convert("C:/work/input.doc", "C:/work/output.pdf", {
				type: "msoffice",
				label: "Microsoft Office (Windows)",
			}),
		).rejects.toThrow("COM failure");

		const taskkill = fixture.calls.find(({ executable }) => executable === "taskkill");
		expect(taskkill?.args).toEqual(["/IM", "WINWORD.EXE", "/F"]);
	});

	it("does not terminate Office when the user already had it running before conversion", async () => {
		const fixture = processFixture([
			result(0, '"WINWORD.EXE","1234"'), // tasklist probe: user had WINWORD open
			result(1, "", "COM failure"), // conversion fails
		]);
		const operations = createNodeDocToPdfOperations({
			platform: "win32",
			commandProcess: fixture.port,
		});

		await expect(
			operations.convert("C:/work/input.doc", "C:/work/output.pdf", {
				type: "msoffice",
				label: "Microsoft Office (Windows)",
			}),
		).rejects.toThrow("COM failure");

		expect(fixture.calls.map(({ executable }) => executable)).not.toContain("taskkill");
	});

	it("runs Windows WPS detection with a profile-free non-interactive PowerShell", async () => {
		const fixture = processFixture([result(1, "", "missing registry"), result(1), result(0), result(1)]);
		const operations = createNodeDocToPdfOperations({
			platform: "win32",
			commandProcess: fixture.port,
		});

		await expect(operations.detect()).resolves.toEqual({ type: "wps", label: "WPS Office (Windows)" });
		const registryProbe = fixture.calls[2];
		expect(registryProbe?.executable).toBe("powershell");
		expect(registryProbe?.args.slice(0, 2)).toEqual(["-NoProfile", "-NonInteractive"]);
	});
});

interface ProcessCall {
	readonly executable: string;
	readonly args: readonly string[];
	readonly options: Parameters<CommandProcessPort["run"]>[2];
}

function processFixture(results: readonly DesktopCommandResult[]): {
	readonly port: CommandProcessPort;
	readonly calls: ProcessCall[];
} {
	const calls: ProcessCall[] = [];
	let index = 0;
	return {
		calls,
		port: {
			async run(executable, args, options) {
				calls.push({ executable, args, options });
				const next = results[index];
				index += 1;
				if (!next) throw new Error(`Missing process fixture result for ${executable}`);
				return next;
			},
		},
	};
}

function result(code: number | null, stdout = "", stderr = ""): DesktopCommandResult {
	return { code, stdout, stderr };
}
