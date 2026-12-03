// Modified by The Open Forge contributors.
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import {
	RUNTIME_CANARY_FIRST_WRITE_CONTENT,
	RUNTIME_CANARY_FIRST_WRITE_PATH,
} from "../src/main/app-debug/runtime-canary/contracts.js";
const packaged = process.env.VETTA_E2E_PACKAGED === "1";
const runtimeCanaryDisabled = process.env.VETTA_E2E_RUNTIME_CANARY === "0";

describe("Vetta Desktop packaged resources", () => {
	(packaged ? it : it.skip)("loads the remote desktop host entry from the packaged layout", async () => {
		const result = await browser.electron.execute(async (electron) => {
			const appRoot = electron.app.getAppPath();
			const host = new electron.BrowserWindow({
				show: false,
				webPreferences: {
					contextIsolation: true,
					nodeIntegration: false,
					preload: `${appRoot}/preload/remote-desktop.js`,
				},
			});
			try {
				await host.loadFile(`${appRoot}/renderer/remote-desktop-host.html`, {
					query: {
						target: "ws://127.0.0.1:1/v1/desktop/packaged-smoke/host#pairing=invalid",
						sessionId: "packaged-smoke",
					},
				});
				return {
					url: host.webContents.getURL(),
					appRoot,
				};
			} finally {
				if (!host.isDestroyed()) host.destroy();
			}
		});

		expect(result.url).toContain("remote-desktop-host.html");
		expect(result.appRoot).toContain("app.asar");
	});
});

describe("Vetta Desktop packaged host transport", () => {
	(packaged ? it : it.skip)("establishes the preload Host MessagePort for session subscriptions", async () => {
		const result = await browser.electron.execute(async (electron) => {
			const appRoot = electron.app.getAppPath();
			const probeCwd = electron.app.getPath("temp");
			// 独立 about:blank 窗口复用同一份 packaged preload，但不启动业务 renderer；
			// 这样测试可以像 vite hostApi facade 一样先领取令牌，直接探测 Host 传输层。
			const probe = new electron.BrowserWindow({
				show: false,
				webPreferences: {
					contextIsolation: true,
					nodeIntegration: false,
					preload: `${appRoot}/preload/index.js`,
				},
			});
			try {
				await probe.loadURL("about:blank");
				return await probe.webContents.executeJavaScript(`(async () => {
					const errorMessage = (error) => {
						if (error instanceof Error) return error.message;
						if (!error || typeof error !== "object") return String(error);
						const describe = (value, depth) => {
							if (value instanceof Error) return value.message;
							if (!value || typeof value !== "object" || depth <= 0) return String(value);
							try {
								return Object.getOwnPropertyNames(value).map((key) => key + "=" + describe(value[key], depth - 1)).join(";");
							} catch (inspectError) {
								return String(inspectError);
							}
						};
						return describe(error, 3);
					};
					let stage = "start";
					let created;
					let token;
					const api = window.vetta;
					const cleanupSession = async () => {
						if (!created) return;
						await api.session.dispose(token, created.sessionId).catch(() => {});
						await api.session.delete(token, created.sessionPath).catch(() => {});
					};
					try {
						if (!api?.hostAccess?.claim || typeof api.session?.subscribe !== "function") {
							return { ok: false, stage: "preload-api", message: "window.vetta session API is unavailable" };
						}
						stage = "claim-token";
						token = api.hostAccess.claim();
						stage = "session-create";
						created = await api.session.create(token, { cwd: ${JSON.stringify(probeCwd)}, scenario: "conversation" }, "conversation");
						stage = "subscribe-call";
						const pendingSubscribe = api.session.subscribe(token, created.sessionId, () => {});
						stage = "subscribe-await";
						const unsubscribe = await pendingSubscribe;
						if (typeof unsubscribe !== "function") {
							return { ok: false, stage: "subscribe-result", message: "session.subscribe did not return an unsubscribe function" };
						}
						unsubscribe();
						stage = "session-dispose";
						await api.session.dispose(token, created.sessionId);
						stage = "session-delete";
						await api.session.delete(token, created.sessionPath);
						created = undefined;
						return { ok: true };
					} catch (error) {
						await cleanupSession();
						return { ok: false, stage: stage, message: errorMessage(error) };
					}
				})()`);
			} finally {
				if (!probe.isDestroyed()) probe.destroy();
			}
		});

		expect(result).toEqual({ ok: true });
	});
	(packaged && !runtimeCanaryDisabled ? it : it.skip)("executes the first development prompt through the Host transport and lands its file", async () => {
		const workspace = process.env.VETTA_E2E_RUNTIME_CANARY_WORKSPACE ?? "";
		if (workspace) rmSync(join(workspace, RUNTIME_CANARY_FIRST_WRITE_PATH), { force: true });
		const result = await browser.electron.execute(async (electron) => {
			const appRoot = electron.app.getAppPath();
			const workspace = process.env.VETTA_E2E_RUNTIME_CANARY_WORKSPACE ?? "";
			const modelKey = process.env.VETTA_E2E_RUNTIME_CANARY_MODEL_KEY ?? "";
			const firstWritePrompt = process.env.VETTA_E2E_RUNTIME_CANARY_FIRST_WRITE_PROMPT ?? "";
			const firstWriteComplete = process.env.VETTA_E2E_RUNTIME_CANARY_FIRST_WRITE_COMPLETE ?? "";
			if (!workspace || !modelKey || !firstWritePrompt || !firstWriteComplete) {
				return { ok: false, stage: "fixture", message: "runtime canary fixture environment is incomplete" };
			}
			const probe = new electron.BrowserWindow({
				show: false,
				webPreferences: {
					contextIsolation: true,
					nodeIntegration: false,
					preload: `${appRoot}/preload/index.js`,
				},
			});
			try {
				await probe.loadURL("about:blank");
				return await probe.webContents.executeJavaScript(`(async () => {
					const errorMessage = (error) => {
						if (error instanceof Error) return error.message;
						if (!error || typeof error !== "object") return String(error);
						try { return JSON.stringify(error); } catch { return String(error); }
					};
					let stage = "start";
					let created;
					let token;
					let unsubscribe;
					const api = window.vetta;
					const cleanupSession = async (ignoreErrors) => {
						const failures = [];
						const capture = async (label, operation) => {
							try {
								await operation();
							} catch (error) {
								failures.push(label + ": " + errorMessage(error));
							}
						};
						if (typeof unsubscribe === "function") await capture("unsubscribe", async () => unsubscribe());
						if (created) {
							await capture("dispose", () => api.session.dispose(token, created.sessionId));
							await capture("delete", () => api.session.delete(token, created.sessionPath));
						}
						if (failures.length > 0 && !ignoreErrors) throw new Error("session cleanup failed: " + failures.join("; "));
					};
					try {
						if (!api?.hostAccess?.claim || typeof api.session?.prompt !== "function") {
							return { ok: false, stage: "preload-api", message: "window.vetta session API is unavailable" };
						}
						stage = "claim-token";
						token = api.hostAccess.claim();
						stage = "session-create";
						created = await api.session.create(
							token,
							{
								cwd: ${JSON.stringify(workspace)},
								executionMode: "full-access",
								agentMode: "coding",
								capabilityProfile: "coding",
								scenario: "project",
							},
							"other",
						);
						stage = "subscribe";
						const events = [];
						unsubscribe = await api.session.subscribe(token, created.sessionId, (event) => {
							events.push(JSON.stringify(event));
						});
						stage = "prompt";
						const outcome = await api.session.prompt(token, created.sessionId, {
							text: ${JSON.stringify(firstWritePrompt)},
							modelKey: ${JSON.stringify(modelKey)},
						});
						if (outcome?.status !== "completed") {
							throw new Error("prompt outcome was not completed: " + JSON.stringify(outcome));
						}
						stage = "await-completion-event";
						const deadline = Date.now() + 20000;
						const hasTerminalEvents = () =>
							events.some((event) => event.includes(${JSON.stringify(firstWriteComplete)})) &&
							events.some((event) => event.includes('"type":"session.lifecycle"') && event.includes('"phase":"agent_end"'));
						while (!hasTerminalEvents()) {
							if (Date.now() >= deadline) {
								throw new Error("timed out waiting for the completion event; tail=" + events.slice(-8).join(" | "));
							}
							await new Promise((resolve) => setTimeout(resolve, 100));
						}
						stage = "cleanup";
						await cleanupSession(false);
						created = undefined;
						return { ok: true };
					} catch (error) {
						await cleanupSession(true);
						return { ok: false, stage, message: errorMessage(error) };
					}
				})()`);
			} finally {
				if (!probe.isDestroyed()) probe.destroy();
			}
		});

		expect(result).toEqual({ ok: true });
		expect(readFileSync(join(workspace, RUNTIME_CANARY_FIRST_WRITE_PATH), "utf8")).toBe(RUNTIME_CANARY_FIRST_WRITE_CONTENT);
	});

});
