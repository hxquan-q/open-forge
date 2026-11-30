// Modified by The Open Forge contributors.
import { describe, expect, it } from "vitest";
import { createNodeBackgroundCommandHost, createNodeForegroundCommandHost } from "../../src/coding/host/index.js";
import { createBackgroundCommandService } from "../../src/coding/shared/background-command-lifecycle.js";

const nodeShell = () => ({ executable: process.execPath, args: ["-e"] });

describe("Node local command host", () => {
	it("executes a foreground command through the injected shell", async () => {
		const host = createNodeForegroundCommandHost({ resolveShell: nodeShell });
		let output = "";
		const result = await host.operations.exec("process.stdout.write('foreground-ok')", process.cwd(), {
			onData: (data) => {
				output += Buffer.from(data).toString("utf8");
			},
			timeout: 10,
		});

		expect(result.exitCode).toBe(0);
		expect(output).toBe("foreground-ok");
	});

	it("preserves short foreground output emitted at process exit", async () => {
		const host = createNodeForegroundCommandHost({ resolveShell: nodeShell });
		for (let index = 0; index < 12; index++) {
			let output = "";
			const result = await host.operations.exec(`process.stdout.write('foreground-exit-${index}')`, process.cwd(), {
				onData: (data) => {
					output += Buffer.from(data).toString("utf8");
				},
				timeout: 10,
			});
			expect(result.exitCode).toBe(0);
			expect(output).toBe(`foreground-exit-${index}`);
		}
	});

	it("settles when a daemon keeps inherited output pipes open after the command shell exits", async () => {
		const host = createNodeForegroundCommandHost({ resolveShell: nodeShell });
		const startedAt = Date.now();
		const result = await host.operations.exec(createDaemonCommand(false), process.cwd(), {
			onData: () => {},
			timeout: 10,
		});

		expect(result.exitCode).toBe(0);
		expect(Date.now() - startedAt).toBeLessThan(4_000);
	});

	it("preserves exit output when a daemon keeps inherited output pipes open", async () => {
		const host = createNodeForegroundCommandHost({ resolveShell: nodeShell });
		let output = "";
		const result = await host.operations.exec(createDaemonCommand(false, "exit-boundary-output"), process.cwd(), {
			onData: (data) => {
				output += Buffer.from(data).toString("utf8");
			},
			timeout: 10,
		});

		expect(result.exitCode).toBe(0);
		expect(output).toBe("exit-boundary-output");
	});

	it("rejects at the deadline when a killed shell leaves daemon output pipes open", async () => {
		const host = createNodeForegroundCommandHost({ resolveShell: nodeShell });
		const startedAt = Date.now();

		await expect(
			host.operations.exec(createDaemonCommand(true), process.cwd(), {
				onData: () => {},
				timeout: 0.1,
			}),
		).rejects.toThrow("timeout:0.1");
		expect(Date.now() - startedAt).toBeLessThan(4_000);
	});

	it("owns background process output and normalization", async () => {
		const service = createBackgroundCommandService(
			createNodeBackgroundCommandHost({
				resolveShell: nodeShell,
				normalizeOutput: (value) => value.toUpperCase(),
			}),
		);
		try {
			const task = service.spawn({
				command: "process.stdout.write('background-ok')",
				cwd: process.cwd(),
				env: { ...process.env },
			});
			const result = await service.wait(task.id, { maxMs: 10_000 });

			expect(result.stillRunning).toBe(false);
			expect(result.snapshot).toMatchObject({ status: "completed", exitCode: 0 });
			expect(result.snapshot.tail).toBe("BACKGROUND-OK");
		} finally {
			await service.shutdown();
		}
	});

	it("completes a background command when a daemon keeps inherited output pipes open", async () => {
		const service = createBackgroundCommandService(createNodeBackgroundCommandHost({ resolveShell: nodeShell }));
		try {
			const startedAt = Date.now();
			const task = service.spawn({
				command: createDaemonCommand(false),
				cwd: process.cwd(),
				env: { ...process.env },
			});
			const result = await service.wait(task.id, { maxMs: 2_500 });

			expect(result.stillRunning).toBe(false);
			expect(result.snapshot).toMatchObject({ status: "completed", exitCode: 0 });
			expect(Date.now() - startedAt).toBeLessThan(4_000);
		} finally {
			await service.shutdown();
		}
	});
});

function createDaemonCommand(keepParentAlive: boolean, exitOutput?: string): string {
	const daemonScript = "setTimeout(() => process.exit(0), 5000)";
	return [
		"const { spawn } = require('node:child_process')",
		`const child = spawn(process.execPath, ['-e', ${JSON.stringify(daemonScript)}], { detached: true, stdio: ['ignore', 'inherit', 'inherit'] })`,
		"child.unref()",
		...(exitOutput ? [`process.stdout.write(${JSON.stringify(exitOutput)})`] : []),
		...(keepParentAlive ? ["setInterval(() => undefined, 1000)"] : []),
	].join(";");
}
