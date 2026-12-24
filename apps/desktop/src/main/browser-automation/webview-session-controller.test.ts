// Copyright The Open Forge contributors.
import { BROWSER_ELEMENT_SELECTION_SCHEMA } from "@vetta/coding-agent/function-extensions";
import { describe, expect, it, vi } from "vitest";
import type { DesktopBrowserTabEventEnvelope } from "../../shared/browser-tab-ipc.js";
import {
	type InAppBrowserNativeImage,
	InAppBrowserSessionController,
	type InAppBrowserWebContents,
} from "./webview-session-controller.js";

function fakeImage(size = { width: 200, height: 80 }): InAppBrowserNativeImage {
	const image: InAppBrowserNativeImage = {
		getSize: () => size,
		crop: () => image,
		resize: (next) => fakeImage(next),
		toPNG: () => Buffer.from("png"),
	};
	return image;
}

function fakeContents(overrides: Partial<InAppBrowserWebContents> = {}): InAppBrowserWebContents {
	return {
		id: 11,
		isDestroyed: () => false,
		getURL: () => "https://example.com/form",
		getTitle: () => "Example",
		executeJavaScript: async () => undefined,
		capturePage: async () => fakeImage(),
		...overrides,
	};
}

describe("InAppBrowserSessionController", () => {
	it("attachWebContents 把 contents 直连到具名 workspace（TASK-0072：guest 归属创建时已知）", () => {
		const controller = new InAppBrowserSessionController(() => undefined);
		const contents = fakeContents({ id: 22 });
		controller.attachWebContents("ws-9", contents);
		expect(controller.getSession("ws-9").workspaceId).toBe("ws-9");
		expect(controller.getWebContents("ws-9")).toBe(contents);
		expect(controller.workspaceIdForContents(22)).toBe("ws-9");
	});

	it("tracks whether an agent browser_tab action is active for lifecycle protection", () => {
		vi.useFakeTimers();
		vi.setSystemTime(1_000_000);
		try {
			const controller = new InAppBrowserSessionController(() => undefined);
			const owner = { sessionId: "s1", turnId: "t1" };
			expect(controller.readAgentActivityState("ws-1")).toEqual({ active: false, lastAt: null });
			const first = controller.beginAgentAction("ws-1", "snapshot", owner);
			if (!first.ok) throw new Error("expected first lease");
			expect(controller.readAgentActivityState("ws-1")).toEqual({ active: true, lastAt: 1_000_000 });
			vi.setSystemTime(1_001_000);
			const second = controller.beginAgentAction("ws-1", "click", owner);
			if (!second.ok) throw new Error("expected second lease");
			first.lease.dispose();
			expect(controller.readAgentActivityState("ws-1")).toEqual({ active: true, lastAt: 1_001_000 });
			second.lease.dispose();
			// 动作记账已清空，但 turn 租约仍持有直到 endTurn。
			expect(controller.getSession("ws-1").agentActivity).toBeUndefined();
			expect(controller.readAgentActivityState("ws-1")).toEqual({ active: true, lastAt: 1_001_000 });
			expect(controller.endTurn(owner)).toBe(true);
			expect(controller.readAgentActivityState("ws-1")).toEqual({ active: false, lastAt: 1_001_000 });
		} finally {
			vi.useRealTimers();
		}
	});

	it("同一 workspace 同一时刻只允许一个 turn owner，非 owner 得到 busy；endTurn 可跨 workspace 释放", () => {
		const controller = new InAppBrowserSessionController(() => undefined);
		const t1 = { sessionId: "s1", turnId: "t1" };
		const t2 = { sessionId: "s1", turnId: "t2" };
		const first = controller.beginAgentAction("ws-1", "snapshot", t1);
		expect(first.ok).toBe(true);
		expect(controller.beginAgentAction("ws-1", "click", t2)).toEqual({ ok: false, code: "busy", owner: t1 });
		// 另一个 workspace 不受 ws-1 租约影响。
		const elsewhere = controller.beginAgentAction("ws-2", "snapshot", t2);
		expect(elsewhere.ok).toBe(true);
		// 同一 owner 的后续动作共享租约。
		expect(controller.beginAgentAction("ws-1", "click", t1).ok).toBe(true);

		// turn 终态只释放该 owner 持有的 workspace：t2 释放 ws-2，不影响 ws-1 的 t1 租约。
		expect(controller.endTurn(t2)).toBe(true);
		expect(controller.endTurn(t2)).toBe(false);
		expect(controller.beginAgentAction("ws-1", "snapshot", t2)).toEqual({ ok: false, code: "busy", owner: t1 });

		expect(controller.endTurn(t1)).toBe(true);
		expect(controller.beginAgentAction("ws-1", "snapshot", t2).ok).toBe(true);
		expect(controller.beginAgentAction("ws-2", "snapshot", t1).ok).toBe(true);
	});

	it("用户 picker 与 agent turn 共用 workspace 租约：不会互相抢占，关闭 picker 后释放", async () => {
		const controller = new InAppBrowserSessionController(() => undefined);
		controller.attachWebContents("ws-1", fakeContents());
		const agent = { sessionId: "s1", turnId: "t1" };
		const lease = controller.beginAgentAction("ws-1", "snapshot", agent);
		if (!lease.ok) throw new Error("expected lease");
		// agent turn 持有租约时用户开启 picker 被拒，不产生抢租约状态。
		expect(await controller.setPicker("ws-1", true)).toBe(false);
		expect(controller.getSession("ws-1").pickerEnabled).toBe(false);
		expect(controller.readAgentActivityState("ws-1").active).toBe(true);
		controller.endTurn(agent);

		expect(await controller.setPicker("ws-1", true)).toBe(true);
		expect(controller.getSession("ws-1").pickerEnabled).toBe(true);
		expect(controller.readAgentActivityState("ws-1").active).toBe(true);
		const busy = controller.beginAgentAction("ws-1", "snapshot", { sessionId: "s2", turnId: "t9" });
		expect(busy).toEqual({
			ok: false,
			code: "busy",
			owner: { sessionId: "user", turnId: "picker" },
		});

		// 关闭 picker 释放 user:picker 租约，agent 恢复可操作。
		expect(await controller.setPicker("ws-1", false)).toBe(false);
		expect(controller.getSession("ws-1").pickerEnabled).toBe(false);
		expect(controller.beginAgentAction("ws-1", "snapshot", { sessionId: "s2", turnId: "t9" }).ok).toBe(true);
	});

	it("picker 开启期间 view 销毁也会释放 user:picker 租约，不把 workspace 留在 busy", async () => {
		const controller = new InAppBrowserSessionController(() => undefined);
		const contents = fakeContents();
		controller.attachWebContents("ws-1", contents);
		expect(await controller.setPicker("ws-1", true)).toBe(true);
		controller.detachWebContents(contents);
		expect(controller.readAgentActivityState("ws-1").active).toBe(false);
		expect(controller.beginAgentAction("ws-1", "snapshot", { sessionId: "s2", turnId: "t9" }).ok).toBe(true);
	});

	it("先问会话再建 view：getSession 先登记 workspace，view 创建后 attach 即联通", () => {
		const controller = new InAppBrowserSessionController(() => undefined);
		expect(controller.getWebContents("ws-2")).toBeNull();
		controller.getSession("ws-2");
		const contents = fakeContents({ id: 33 });
		controller.attachWebContents("ws-2", contents);
		expect(controller.getWebContents("ws-2")).toBe(contents);
		expect(controller.workspaceIdForContents(33)).toBe("ws-2");
	});

	it("binds a workspace webview and increments pageRevision without relocating old refs", async () => {
		const events: DesktopBrowserTabEventEnvelope[] = [];
		const controller = new InAppBrowserSessionController((event) => events.push(event));
		controller.attachWebContents("ws-1", fakeContents());
		expect(controller.getSession("ws-1")).toMatchObject({
			workspaceId: "ws-1",
			pageUrl: "https://example.com/form",
			pageRevision: 0,
		});
		const ref = controller.createElementRef("ws-1");
		expect(ref).toEqual({ id: "e1", pageRevision: 0 });
		expect(controller.bumpRevision("ws-1", { url: "https://example.com/next" })).toBe(1);
		expect(controller.validateElementRef("ws-1", ref)).toEqual({ ok: false, code: "stale_reference" });
		expect(events.some((item) => item.event.kind === "page-revision" && item.event.pageRevision === 1)).toBe(true);
	});

	it("emits a schema-valid picker capsule and keeps picker armed for a replacement pick", async () => {
		const events: DesktopBrowserTabEventEnvelope[] = [];
		let started = 0;
		const controller = new InAppBrowserSessionController((event) => events.push(event));
		controller.attachWebContents(
			"ws-1",
			fakeContents({
				executeJavaScript: async (code) => {
					if (code.includes('"start"')) {
						started += 1;
						if (started > 1) return new Promise(() => undefined);
						return {
							role: "textbox",
							accessibleName: "Email",
							attributes: { id: "email", type: "email" },
							domPath: "input#email",
							xpath: '//*[@id="email"]',
							computedStyle: { display: "inline-block" },
							outerHTML: '<input id="email" type="email">',
							surroundingText: "Email address",
							boundingRect: { x: 10, y: 20, width: 120, height: 24 },
							devicePixelRatio: 2,
						};
					}
					return { ok: true };
				},
			}),
		);
		await controller.setPicker("ws-1", true);
		await vi.waitFor(() => {
			expect(events.some((item) => item.event.kind === "picker-result")).toBe(true);
		});
		const pick = events.find((item) => item.event.kind === "picker-result");
		expect(pick?.event).toMatchObject({
			kind: "picker-result",
			context: {
				schema: BROWSER_ELEMENT_SELECTION_SCHEMA,
				payload: {
					pageUrl: "https://example.com/form",
					role: "textbox",
					domPath: "input#email",
					elementRef: { id: "e1", pageRevision: 0 },
				},
			},
		});
		expect(controller.getSession("ws-1").pickerEnabled).toBe(true);
		await vi.waitFor(() => {
			expect(started).toBe(2);
		});
	});

	it("turns picker off when the guest reports cancel and does not re-arm", async () => {
		let started = 0;
		const controller = new InAppBrowserSessionController(() => undefined);
		controller.attachWebContents(
			"ws-1",
			fakeContents({
				executeJavaScript: async (code) => {
					if (code.includes('"start"')) {
						started += 1;
						return { cancelled: true };
					}
					return { ok: true };
				},
			}),
		);
		await controller.setPicker("ws-1", true);
		await vi.waitFor(() => {
			expect(controller.getSession("ws-1").pickerEnabled).toBe(false);
		});
		expect(started).toBe(1);
	});

	it("crops by device pixels, treats a persist miss as crop_failed, and reports no session", async () => {
		const controller = new InAppBrowserSessionController(
			() => undefined,
			async () => [{ path: "C:/cache/el.png", width: 40, height: 16 }],
		);
		controller.attachWebContents("ws-1", fakeContents());
		await expect(controller.cropScreenshot("ws-1", { x: 10, y: 20, width: 20, height: 8 }, 2)).resolves.toMatchObject(
			{
				ok: true,
				path: "C:/cache/el.png",
				mimeType: "png",
				data: Buffer.from("png").toString("base64"),
			},
		);
		const miss = new InAppBrowserSessionController(
			() => undefined,
			async () => [],
		);
		miss.attachWebContents("ws-1", fakeContents());
		await expect(miss.cropScreenshot("ws-1", { x: 10, y: 20, width: 20, height: 8 }, 2)).resolves.toMatchObject({
			ok: false,
			code: "crop_failed",
		});
		await expect(controller.cropScreenshot("missing", { x: 1, y: 1, width: 2, height: 2 }, 1)).resolves.toMatchObject(
			{
				ok: false,
				code: "no_browser_session",
			},
		);
	});

	it("captureScreenshot returns inline PNG bytes for the model while still persisting to the cache", async () => {
		const persisted: unknown[] = [];
		const controller = new InAppBrowserSessionController(
			() => undefined,
			async (_sessionId, images) => {
				persisted.push(images);
				return [{ path: "C:/cache/shot.png", width: 200, height: 80 }];
			},
		);
		controller.attachWebContents("ws-1", fakeContents());
		const shot = await controller.captureScreenshot("ws-1", false);
		expect(shot).toMatchObject({
			ok: true,
			mimeType: "png",
			path: "C:/cache/shot.png",
			data: Buffer.from("png").toString("base64"),
		});
		// 缓存落盘合同不变：持久化仍收到同一份 PNG bytes。
		expect(persisted).toHaveLength(1);
		const [images] = persisted as Array<Array<{ mimeType: string; source: { kind: string; data: ArrayBuffer } }>>;
		expect(images).toHaveLength(1);
		expect(images[0]?.mimeType).toBe("image/png");
		expect(images[0]?.source.kind).toBe("bytes");
		expect(Buffer.from(images[0]!.source.data).toString("base64")).toBe(Buffer.from("png").toString("base64"));
	});

	describe("liveEdit（TASK-0085 页面内即时预览）", () => {
		const pickCapsule = {
			role: "button",
			accessibleName: "Save",
			attributes: { id: "save" },
			domPath: "button#save",
			xpath: '//*[@id="save"]',
			computedStyle: { display: "inline-block" },
			outerHTML: '<button id="save">Save</button>',
			surroundingText: "Save",
			boundingRect: { x: 10, y: 20, width: 80, height: 24 },
			devicePixelRatio: 1,
		};

		function liveEditContents(guestResult: unknown = { ok: true, edits: [], hasElement: true }) {
			let started = 0;
			return fakeContents({
				executeJavaScript: async (code) => {
					// 注入脚本尾部调用形如 `})("apply-edit",…,{deps}`；runtime 源码本身也含命令名，故只认调用点。
					const invoked = /\)\("([a-z-]+)",/.exec(code)?.[1];
					if (
						invoked === "apply-edit" ||
						invoked === "revert-edit" ||
						invoked === "revert-all-edits" ||
						invoked === "edit-state"
					) {
						return guestResult;
					}
					if (invoked === "start") {
						started += 1;
						if (started > 1) return new Promise(() => undefined);
						return pickCapsule;
					}
					return { ok: true };
				},
			});
		}

		async function pickOnce(controller: InAppBrowserSessionController, events: DesktopBrowserTabEventEnvelope[]) {
			await controller.setPicker("ws-1", true);
			await vi.waitFor(() => {
				expect(events.some((item) => item.event.kind === "picker-result")).toBe(true);
			});
		}

		it("点选命中后 apply 注入 apply-edit 脚本并回报 edits", async () => {
			const events: DesktopBrowserTabEventEnvelope[] = [];
			const controller = new InAppBrowserSessionController((event) => events.push(event));
			const scripts: string[] = [];
			let started = 0;
			const contents = fakeContents({
				executeJavaScript: async (code) => {
					scripts.push(code);
					const invoked = /\)\("([a-z-]+)",/.exec(code)?.[1];
					if (invoked === "apply-edit")
						return { ok: true, edits: [{ kind: "style", property: "color", before: "", after: "red" }] };
					if (invoked === "start") {
						started += 1;
						if (started > 1) return new Promise(() => undefined);
						return pickCapsule;
					}
					return { ok: true };
				},
			});
			controller.attachWebContents("ws-1", contents);
			await pickOnce(controller, events);
			const pick = events.find((item) => item.event.kind === "picker-result");
			const elementRef =
				pick?.event.kind === "picker-result"
					? (pick.event.context.payload as { elementRef: unknown }).elementRef
					: undefined;
			const result = await controller.liveEdit("ws-1", elementRef, {
				type: "apply",
				edit: { kind: "style", property: "color", value: "red" },
			});
			expect(result).toMatchObject({ ok: true, edits: [{ kind: "style", property: "color", after: "red" }] });
			expect(
				scripts.some((code) => code.includes(')("apply-edit",{"kind":"style","property":"color","value":"red"}')),
			).toBe(true);
		});

		it("无浏览器会话 / 非最新选中 / 翻页或停止 picker 后拒绝 stale_reference", async () => {
			const events: DesktopBrowserTabEventEnvelope[] = [];
			const controller = new InAppBrowserSessionController((event) => events.push(event));
			controller.attachWebContents("ws-1", liveEditContents());
			await pickOnce(controller, events);
			const pick = events.find((item) => item.event.kind === "picker-result");
			const elementRef =
				pick?.event.kind === "picker-result"
					? (pick.event.context.payload as { elementRef: unknown }).elementRef
					: undefined;

			await expect(controller.liveEdit("missing", elementRef, { type: "state" })).resolves.toMatchObject({
				ok: false,
				code: "no_browser_session",
			});
			await expect(
				controller.liveEdit("ws-1", { id: "e99", pageRevision: 0 }, { type: "state" }),
			).resolves.toMatchObject({ ok: false, code: "stale_reference" });

			controller.bumpRevision("ws-1", { url: "https://example.com/next" });
			await expect(controller.liveEdit("ws-1", elementRef, { type: "state" })).resolves.toMatchObject({
				ok: false,
				code: "stale_reference",
			});
		});

		it("停止 picker 后再改同一条 ref 被拒", async () => {
			const events: DesktopBrowserTabEventEnvelope[] = [];
			const controller = new InAppBrowserSessionController((event) => events.push(event));
			controller.attachWebContents("ws-1", liveEditContents());
			await pickOnce(controller, events);
			const pick = events.find((item) => item.event.kind === "picker-result");
			const elementRef =
				pick?.event.kind === "picker-result"
					? (pick.event.context.payload as { elementRef: unknown }).elementRef
					: undefined;
			await controller.setPicker("ws-1", false);
			await expect(controller.liveEdit("ws-1", elementRef, { type: "state" })).resolves.toMatchObject({
				ok: false,
				code: "stale_reference",
			});
		});

		it("guest 返回失败或脚本不可达时映射为 apply_failed", async () => {
			const events: DesktopBrowserTabEventEnvelope[] = [];
			const controller = new InAppBrowserSessionController((event) => events.push(event));
			controller.attachWebContents("ws-1", liveEditContents({ ok: false, code: "unknown_property" }));
			await pickOnce(controller, events);
			const pick = events.find((item) => item.event.kind === "picker-result");
			const elementRef =
				pick?.event.kind === "picker-result"
					? (pick.event.context.payload as { elementRef: unknown }).elementRef
					: undefined;
			await expect(
				controller.liveEdit("ws-1", elementRef, {
					type: "apply",
					edit: { kind: "style", property: "display", value: "none" },
				}),
			).resolves.toMatchObject({ ok: false, code: "apply_failed", message: "unknown_property" });
		});
	});
});
