// Copyright The Open Forge contributors.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DesktopBrowserViewBounds, DesktopBrowserViewEventEnvelope } from "../../shared/browser-view-ipc.js";
import {
	type BrowserViewContents,
	type BrowserViewHandle,
	type BrowserViewHostWindow,
	configureInAppBrowserViewHostDeps,
	DETACHED_BROWSER_VIEW_IDLE_MS,
	getInAppBrowserViewHost,
	InAppBrowserViewHost,
	resetInAppBrowserViewHostForTests,
} from "./browser-view-host.js";
import {
	getInAppBrowserSessionController,
	resetInAppBrowserSessionControllerForTests,
} from "./webview-session-controller.js";

const BOUNDS: DesktopBrowserViewBounds = { x: 10, y: 20, width: 400, height: 300 };

class FakeContents implements BrowserViewContents {
	static nextId = 1;
	readonly id = FakeContents.nextId++;
	url = "about:blank";
	title = "";
	destroyed = false;
	loads: string[] = [];
	/** 置上后 loadURL 先记入 loads，等这个 promise 才把 getURL() 改成目标地址。 */
	static nextLoadGate: Promise<void> | null = null;
	loadGate: Promise<void> | null = FakeContents.nextLoadGate;
	reloads = 0;
	stops = 0;
	readonly navigationHistory = {
		back: false,
		forward: false,
		goBacks: 0,
		goForwards: 0,
		canGoBack(): boolean {
			return this.back;
		},
		canGoForward(): boolean {
			return this.forward;
		},
		goBack(): void {
			this.goBacks += 1;
		},
		goForward(): void {
			this.goForwards += 1;
		},
	};
	openHandler: ((d: { url: string }) => { action: string }) | null = null;
	/** Electron 41 语义：contents 销毁后宿主 view 上的 webContents 变为 undefined。 */
	onClose?: () => void;
	private listeners = new Map<string, ((...args: unknown[]) => void)[]>();

	isDestroyed(): boolean {
		return this.destroyed;
	}
	getURL(): string {
		return this.url;
	}
	getTitle(): string {
		return this.title;
	}
	async loadURL(url: string): Promise<void> {
		this.loads.push(url);
		if (this.loadGate) await this.loadGate;
		this.url = url;
	}
	reload(): void {
		this.reloads += 1;
	}
	stop(): void {
		this.stops += 1;
	}
	setWindowOpenHandler(handler: (details: { url: string }) => { action: "deny" | "allow" }): void {
		this.openHandler = handler;
	}
	on(event: string, listener: (...args: unknown[]) => void): void {
		const list = this.listeners.get(event) ?? [];
		list.push(listener);
		this.listeners.set(event, list);
	}
	once(event: string, listener: (...args: unknown[]) => void): void {
		this.on(event, listener);
	}
	async executeJavaScript(): Promise<unknown> {
		return undefined;
	}
	async capturePage(): Promise<unknown> {
		return {};
	}
	close(): void {
		this.destroyed = true;
		this.onClose?.();
		this.fire("destroyed");
	}
	fire(event: string, ...args: unknown[]): void {
		for (const listener of this.listeners.get(event) ?? []) listener(...args);
	}
}

class FakeView implements BrowserViewHandle {
	readonly webContents = new FakeContents();
	bounds: DesktopBrowserViewBounds | null = null;
	visible = false;
	setBounds(bounds: DesktopBrowserViewBounds): void {
		this.bounds = bounds;
	}
	setVisible(visible: boolean): void {
		this.visible = visible;
	}
}

/** Electron 41 实测形态：contents 销毁后 `view.webContents` 是 undefined，不能再读 isDestroyed()。 */
class Electron41FakeView implements BrowserViewHandle {
	readonly contents = new FakeContents();
	bounds: DesktopBrowserViewBounds | null = null;
	visible = false;
	private attachedContents: FakeContents | null = this.contents;
	constructor() {
		this.contents.onClose = () => {
			this.attachedContents = null;
		};
	}
	get webContents(): FakeContents {
		return this.attachedContents as FakeContents;
	}
	setBounds(bounds: DesktopBrowserViewBounds): void {
		this.bounds = bounds;
	}
	setVisible(visible: boolean): void {
		this.visible = visible;
	}
	fireDestroyed(): void {
		this.contents.destroyed = true;
		this.attachedContents = null;
		this.contents.fire("destroyed");
	}
}

class FakeWindow implements BrowserViewHostWindow {
	added: BrowserViewHandle[] = [];
	removed: BrowserViewHandle[] = [];
	destroyed = false;
	contentView = {
		addChildView: (view: BrowserViewHandle) => this.added.push(view),
		removeChildView: (view: BrowserViewHandle) => this.removed.push(view),
	};
	isDestroyed(): boolean {
		return this.destroyed;
	}
}

function makeHost() {
	const win = new FakeWindow();
	const views: FakeView[] = [];
	const events: DesktopBrowserViewEventEnvelope[] = [];
	const host = new InAppBrowserViewHost({
		getWindow: () => win,
		createView: () => {
			const view = new FakeView();
			views.push(view);
			return view;
		},
		send: (envelope) => events.push(envelope),
	});
	return { host, win, views, events };
}

function makeElectron41Host() {
	const win = new FakeWindow();
	const views: Electron41FakeView[] = [];
	const events: DesktopBrowserViewEventEnvelope[] = [];
	const host = new InAppBrowserViewHost({
		getWindow: () => win,
		createView: () => {
			const view = new Electron41FakeView();
			views.push(view);
			return view;
		},
		send: (envelope) => events.push(envelope),
	});
	return { host, win, views, events };
}

beforeEach(() => {
	resetInAppBrowserSessionControllerForTests();
	FakeContents.nextLoadGate = null;
});

describe("InAppBrowserViewHost", () => {
	it("attach 按 workspace 建 view、挂窗、摆位并加载初始 URL；重复 attach 复用同一 view", async () => {
		const { host, win, views } = makeHost();
		const state = host.attach({ workspaceId: "ws-1", bounds: BOUNDS, url: "https://a.example" });
		expect(state?.workspaceId).toBe("ws-1");
		expect(views).toHaveLength(1);
		expect(win.added).toEqual([views[0]]);
		expect(views[0].bounds).toEqual(BOUNDS);
		expect(views[0].visible).toBe(true);
		await vi.waitFor(() => expect(views[0].webContents.loads).toEqual(["https://a.example"]));

		const again = host.attach({ workspaceId: "ws-1", bounds: { ...BOUNDS, x: 50 } });
		expect(views).toHaveLength(1);
		expect(win.added).toHaveLength(1);
		expect(views[0].bounds?.x).toBe(50);
		expect(again?.url).toBe("https://a.example");
	});

	it("attach 携带 visible:false 时不挂窗也不显示，重新可见再挂载", () => {
		const { host, win, views } = makeHost();
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS, visible: false, url: "https://lazy.example" });
		expect(win.added).toEqual([]);
		expect(views[0].visible).toBe(false);
		expect(views[0].webContents.loads).toEqual([]);
		// 后续可见性仍由 update 驱动；隐藏 attach 不提前加载，恢复可见时按需加载。
		host.setVisible("ws-1", true);
		expect(win.added).toEqual([views[0]]);
		expect(views[0].visible).toBe(true);
		expect(views[0].webContents.loads).toEqual(["https://lazy.example"]);
	});

	it("在途的同一 URL 不第二次 loadURL，0 尺寸也不覆盖上一次有效矩形", async () => {
		let releaseLoad: (() => void) | undefined;
		FakeContents.nextLoadGate = new Promise((resolve) => {
			releaseLoad = resolve;
		});
		const { host, views } = makeHost();
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS, url: "http://localhost:8080/" });
		expect(views[0].webContents.url).toBe("about:blank");
		expect(views[0].webContents.loads).toEqual(["http://localhost:8080/"]);

		host.attach({
			workspaceId: "ws-1",
			bounds: { x: 0, y: 0, width: 0, height: 0 },
			url: "http://localhost:8080/",
		});
		host.setBounds("ws-1", { x: 1, y: 2, width: 0, height: 10 });
		expect(views[0].webContents.loads).toEqual(["http://localhost:8080/"]);
		expect(views[0].bounds).toEqual(BOUNDS);

		releaseLoad?.();
		await vi.waitFor(() => expect(views[0].webContents.url).toBe("http://localhost:8080/"));
		host.attach({ workspaceId: "ws-1", bounds: { ...BOUNDS, x: 8 }, url: "http://localhost:8080/" });
		expect(views[0].webContents.loads).toEqual(["http://localhost:8080/"]);
		expect(views[0].bounds?.x).toBe(8);
	});

	it("attach 时 URL 与当前页不同才加载（view 常驻，不每回重挂页面）", async () => {
		const { host, views } = makeHost();
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS, url: "https://a.example" });
		await vi.waitFor(() => expect(views[0].webContents.loads).toHaveLength(1));
		views[0].webContents.url = "https://b.example"; // 页内导航后的现状
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS, url: "https://b.example" });
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS, url: "https://c.example" });
		await vi.waitFor(() => expect(views[0].webContents.loads).toContain("https://c.example"));
		expect(views[0].webContents.loads).toEqual(["https://a.example", "https://c.example"]);
	});

	it("导航/加载事件把 toolbar 状态推给 renderer", () => {
		const { host, views, events } = makeHost();
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
		const contents = views[0].webContents;
		contents.fire("did-start-loading");
		expect(events.at(-1)?.state).toMatchObject({ workspaceId: "ws-1", loading: true, failed: false });
		contents.navigationHistory.back = true;
		contents.url = "https://x.example";
		contents.fire("did-navigate", {}, "https://x.example");
		expect(events.at(-1)?.state).toMatchObject({ url: "https://x.example", canBack: true, loading: false });
	});

	it("did-fail-load 主帧非 -3 → failed；子帧与 ABORTED 不误报", () => {
		const { host, views, events } = makeHost();
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
		const contents = views[0].webContents;
		contents.fire("did-fail-load", {}, -3, "aborted", "https://x.example", true);
		contents.fire("did-fail-load", {}, -6, "not found", "https://sub.example", false);
		expect(events.every((e) => !e.state.failed)).toBe(true);
		contents.fire("did-fail-load", {}, -105, "name not resolved", "https://x.example", true);
		expect(events.at(-1)?.state.failed).toBe(true);
	});

	it("navigate 放行 http/https/file，仍拒绝脚本协议；未知 workspace 返回 no_view", async () => {
		const { host, views } = makeHost();
		expect(await host.navigate("ws-ghost", "https://a.example")).toEqual({ ok: false, code: "no_view" });
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
		// 只使用 fake WebContents，不读取实际磁盘；保留原样本验证已批准的 file 协议合同。
		expect(await host.navigate("ws-1", "file:///etc/passwd")).toEqual({ ok: true });
		expect(await host.navigate("ws-1", "javascript:alert(1)")).toEqual({ ok: false, code: "policy_denied" });
		expect(await host.navigate("ws-1", "https://ok.example")).toEqual({ ok: true });
		expect(views[0].webContents.loads).toEqual(["file:///etc/passwd", "https://ok.example"]);
	});

	it("control 映射 back/forward/reload/stop；不可回退/前进时不调用 navigationHistory", () => {
		const { host, views } = makeHost();
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
		const contents = views[0].webContents;
		const history = contents.navigationHistory;
		host.control("ws-1", "back");
		host.control("ws-1", "forward");
		expect(history.goBacks).toBe(0);
		expect(history.goForwards).toBe(0);
		history.back = true;
		history.forward = true;
		host.control("ws-1", "back");
		host.control("ws-1", "forward");
		host.control("ws-1", "reload");
		host.control("ws-1", "stop");
		expect(history.goBacks).toBe(1);
		expect(history.goForwards).toBe(1);
		expect(contents.reloads).toBe(1);
		expect(contents.stops).toBe(1);
	});

	it("detach 摘窗保活：contents 不销毁，重新 attach 直接复用", () => {
		const { host, win, views } = makeHost();
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
		host.detach("ws-1");
		expect(win.removed).toEqual([views[0]]);
		expect(views[0].visible).toBe(false);
		expect(views[0].webContents.destroyed).toBe(false);
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
		expect(views).toHaveLength(1);
		expect(win.added).toHaveLength(2);
	});

	it("面板拖拽期 setInputPassthrough 隐藏原生 view 让位给 DOM 兜底 overlay，结束后按请求可见性恢复", () => {
		// Electron 39 没有 per-view 的 ignore-mouse API（setIgnoreMouseEvents 只在
		// BaseWindow/BrowserWindow 上，electron#23863 未实现 view 级版本）；穿透只能
		// 通过暂时隐去原生 view 实现，页面保活不销毁（BUG-0086）。
		const { host, views } = makeHost();
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS, visible: true });
		host.setInputPassthrough("ws-1", true);
		expect(views[0].visible).toBe(false);
		expect(views[0].webContents.destroyed).toBe(false);
		host.setInputPassthrough("ws-1", false);
		expect(views[0].visible).toBe(true);
	});

	it("穿透中收到 visible:false 更新时请求态保留，穿透结束不误恢复为可见", () => {
		const { host, views } = makeHost();
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS, visible: true });
		host.setInputPassthrough("ws-1", true);
		// 穿透期间 tab 切走 / 失败覆盖层升起：请求可见性翻 false，不能丢。
		host.setVisible("ws-1", false);
		host.setInputPassthrough("ws-1", false);
		expect(views[0].visible).toBe(false);
	});

	it("attach 即不可见的 view 穿透开关不改变其可见性", () => {
		const { host, views } = makeHost();
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS, visible: false });
		host.setInputPassthrough("ws-1", true);
		host.setInputPassthrough("ws-1", false);
		expect(views[0].visible).toBe(false);
	});

	it("detached view 超过上限按最久未用驱逐销毁，attached 永不驱逐（BUG-0094）", async () => {
		const { host, views } = makeHost();
		// 4 个工作区各开一次浏览器后切走：detached=4 > 上限 3，最早 detach 的被回收。
		for (const id of ["ws-1", "ws-2", "ws-3", "ws-4"]) {
			host.attach({ workspaceId: id, bounds: BOUNDS });
			host.detach(id);
		}
		expect(views[0].webContents.destroyed).toBe(true);
		expect(host.getState("ws-1")).toBeNull();
		expect(views[1].webContents.destroyed).toBe(false);
		expect(views[2].webContents.destroyed).toBe(false);
		expect(views[3].webContents.destroyed).toBe(false);

		// 被逐工作区重新 attach：新 view 创建并按 attach url 重新加载（可逆恢复）。
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS, url: "https://a.example" });
		expect(views).toHaveLength(5);
		await vi.waitFor(() => expect(views[4].webContents.loads).toEqual(["https://a.example"]));
	});

	it("当前 attach 的 view 永不参与驱逐；刚 detach 的最新的也不会被逐", () => {
		const { host, views } = makeHost();
		for (const id of ["ws-1", "ws-2", "ws-3", "ws-4"]) {
			host.attach({ workspaceId: id, bounds: BOUNDS });
			host.detach(id);
		}
		// ws-1 已在上限外被逐；重挂 ws-2 使其成为 attached，再建一个新 detached。
		host.attach({ workspaceId: "ws-2", bounds: BOUNDS });
		host.attach({ workspaceId: "ws-5", bounds: BOUNDS });
		host.detach("ws-5");
		// detached: ws-3、ws-4、ws-5 正好在上限内；ws-2 attached 不被驱逐。
		expect(views[1].webContents.destroyed).toBe(false);
		for (const view of views.slice(2)) expect(view.webContents.destroyed).toBe(false);
	});

	it("detached view 闲置达到阈值后销毁，重新 attach 按 renderer 携带 URL 重建", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(1_000_000);
		try {
			const { host, views } = makeHost();
			host.attach({ workspaceId: "ws-1", bounds: BOUNDS, url: "https://a.example" });
			host.detach("ws-1");
			vi.advanceTimersByTime(DETACHED_BROWSER_VIEW_IDLE_MS - 1);
			expect(views[0].webContents.destroyed).toBe(false);

			vi.advanceTimersByTime(1);
			expect(views[0].webContents.destroyed).toBe(true);
			expect(host.getState("ws-1")).toBeNull();

			host.attach({ workspaceId: "ws-1", bounds: BOUNDS, url: "https://a.example" });
			expect(views).toHaveLength(2);
			expect(views[1].webContents.loads).toEqual(["https://a.example"]);
		} finally {
			vi.useRealTimers();
		}
	});

	it("agent 在面板未挂载时打开的页面，休眠后重新 attach 无 renderer URL 也能恢复", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(1_000_000);
		try {
			const { host, views } = makeHost();
			host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
			await views[0].webContents.loadURL("https://agent-only.example");
			getInAppBrowserSessionController().bumpRevision("ws-1", { url: "https://agent-only.example" });
			host.detach("ws-1");
			vi.advanceTimersByTime(DETACHED_BROWSER_VIEW_IDLE_MS);
			expect(views[0].webContents.destroyed).toBe(true);

			host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
			expect(views).toHaveLength(2);
			expect(views[1].webContents.loads).toEqual(["https://agent-only.example"]);
		} finally {
			vi.useRealTimers();
		}
	});

	it("已完成的 agent browser_tab 活动也会顺延闲置计时", () => {
		vi.useFakeTimers();
		vi.setSystemTime(1_000_000);
		try {
			const { host, views } = makeHost();
			host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
			host.detach("ws-1");
			vi.advanceTimersByTime(60_000);
			const owner = { sessionId: "agent-session", turnId: "turn-1" };
			const activity = getInAppBrowserSessionController().beginAgentAction("ws-1", "snapshot", owner);
			if (!activity.ok) throw new Error("expected lease");
			activity.lease.dispose();
			getInAppBrowserSessionController().endTurn(owner);

			vi.advanceTimersByTime(DETACHED_BROWSER_VIEW_IDLE_MS - 60_000);
			expect(views[0].webContents.destroyed).toBe(false);
			vi.advanceTimersByTime(60_000 - 1);
			expect(views[0].webContents.destroyed).toBe(false);
			vi.advanceTimersByTime(1);
			expect(views[0].webContents.destroyed).toBe(true);
		} finally {
			vi.useRealTimers();
		}
	});

	it("detached view 有 agent browser_tab 活动时不休眠，并把闲置计时顺延到活动观察点之后", () => {
		vi.useFakeTimers();
		vi.setSystemTime(1_000_000);
		try {
			const { host, views } = makeHost();
			host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
			host.detach("ws-1");
			const owner = { sessionId: "agent-session", turnId: "turn-1" };
			const activity = getInAppBrowserSessionController().beginAgentAction("ws-1", "snapshot", owner);
			if (!activity.ok) throw new Error("expected lease");

			vi.advanceTimersByTime(DETACHED_BROWSER_VIEW_IDLE_MS);
			expect(views[0].webContents.destroyed).toBe(false);
			activity.lease.dispose();
			getInAppBrowserSessionController().endTurn(owner);
			vi.advanceTimersByTime(DETACHED_BROWSER_VIEW_IDLE_MS - 1);
			expect(views[0].webContents.destroyed).toBe(false);
			vi.advanceTimersByTime(1);
			expect(views[0].webContents.destroyed).toBe(true);
		} finally {
			vi.useRealTimers();
		}
	});

	it("休眠后 reload 重建并只恢复页面，不用空页 reload 打断恢复", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(1_000_000);
		try {
			const { host, views } = makeHost();
			host.attach({ workspaceId: "ws-1", bounds: BOUNDS, url: "https://a.example" });
			host.detach("ws-1");
			vi.advanceTimersByTime(DETACHED_BROWSER_VIEW_IDLE_MS);
			expect(views[0].webContents.destroyed).toBe(true);

			host.control("ws-1", "reload");
			expect(views).toHaveLength(2);
			await vi.advanceTimersByTimeAsync(0);
			expect(views[1].webContents.loads).toEqual(["https://a.example"]);
			expect(views[1].webContents.reloads).toBe(0);
		} finally {
			vi.useRealTimers();
		}
	});

	it("可见重新 attach 无 renderer/controller 地址时按最近请求恢复", () => {
		vi.useFakeTimers();
		vi.setSystemTime(1_000_000);
		try {
			const { host, views } = makeHost();
			host.attach({ workspaceId: "ws-1", bounds: BOUNDS, url: "https://inflight.example" });
			host.detach("ws-1");
			vi.advanceTimersByTime(DETACHED_BROWSER_VIEW_IDLE_MS);
			expect(views[0].webContents.destroyed).toBe(true);

			host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
			expect(views).toHaveLength(2);
			expect(views[1].webContents.loads).toEqual(["https://inflight.example"]);
		} finally {
			vi.useRealTimers();
		}
	});

	it("隐藏页签导航不重新挂窗，并把闲置计时从导航活动重算", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(1_000_000);
		try {
			const { host, win, views } = makeHost();
			host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
			host.setVisible("ws-1", false);
			expect(win.added).toHaveLength(1);
			vi.advanceTimersByTime(60_000);

			expect(await host.navigate("ws-1", "https://hidden.example")).toEqual({ ok: true });
			expect(win.added).toHaveLength(1);
			vi.advanceTimersByTime(DETACHED_BROWSER_VIEW_IDLE_MS - 1);
			expect(views[0].webContents.destroyed).toBe(false);
			vi.advanceTimersByTime(1);
			expect(views[0].webContents.destroyed).toBe(true);
		} finally {
			vi.useRealTimers();
		}
	});

	it("pinned 页签仅隐藏也进入闲置计时，重新可见时按 controller 地址恢复", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(1_000_000);
		try {
			const { host, win, views } = makeHost();
			host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
			host.setVisible("ws-1", false);
			expect(win.removed).toEqual([views[0]]);
			host.setVisible("ws-1", true);
			expect(views).toHaveLength(1);
			expect(win.added).toHaveLength(2);
			host.setVisible("ws-1", false);
			expect(views[0].webContents.destroyed).toBe(false);

			await views[0].webContents.loadURL("https://agent.example");
			getInAppBrowserSessionController().bumpRevision("ws-1", { url: "https://agent.example" });
			vi.advanceTimersByTime(DETACHED_BROWSER_VIEW_IDLE_MS);
			expect(views[0].webContents.destroyed).toBe(true);

			host.setVisible("ws-1", true);
			expect(views).toHaveLength(2);
			expect(win.added.at(-1)).toBe(views[1]);
			expect(views[1].webContents.loads).toEqual(["https://agent.example"]);
		} finally {
			vi.useRealTimers();
		}
	});

	it("view 销毁后 getState 为 null，重新 attach 重建新 view", () => {
		const { host, views } = makeHost();
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
		views[0].webContents.destroyed = true;
		views[0].webContents.fire("destroyed");
		expect(host.getState("ws-1")).toBeNull();
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
		expect(views).toHaveLength(2);
	});

	it("不同 workspace 各自持 view；无窗口时 attach 返回 null", () => {
		const { host, views } = makeHost();
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
		host.attach({ workspaceId: "ws-2", bounds: BOUNDS });
		expect(views).toHaveLength(2);
		const emptyHost = new InAppBrowserViewHost({
			getWindow: () => null,
			createView: () => new FakeView(),
			send: () => undefined,
		});
		expect(emptyHost.attach({ workspaceId: "ws", bounds: BOUNDS })).toBeNull();
	});

	it("装配前的 getInAppBrowserViewHost 报明确错误，不自解析运行时相对路径依赖", () => {
		resetInAppBrowserViewHostForTests();
		// 回归：宿主此前用 createRequire(import.meta.url)("../window-manager.js") 取窗口，
		// main 单文件 bundle 下该路径不存在，attach 在 IPC 处理器里整条抛错（BUG-0050）。
		expect(() => getInAppBrowserViewHost().attach({ workspaceId: "ws-1", bounds: BOUNDS })).toThrow(/not configured/);

		const win = new FakeWindow();
		const views: FakeView[] = [];
		configureInAppBrowserViewHostDeps({
			getWindow: () => win,
			createView: () => {
				const view = new FakeView();
				views.push(view);
				return view;
			},
		});
		expect(getInAppBrowserViewHost().attach({ workspaceId: "ws-1", bounds: BOUNDS })?.workspaceId).toBe("ws-1");
		expect(win.added).toEqual([views[0]]);
		resetInAppBrowserViewHostForTests();
	});

	it("attach 的 loadURL 被后继导航中止（ERR_ABORTED）时不报失败，真实失败推给 renderer", async () => {
		const { host, views, events } = makeHost();
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
		const contents = views[0].webContents;

		contents.loadURL = async (url: string) => {
			throw new Error(`ERR_ABORTED (-3) loading '${url}'`);
		};
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS, url: "https://a.example" });
		await Promise.resolve();
		expect(events.every((envelope) => !envelope.state.failed)).toBe(true);

		contents.loadURL = async (url: string) => {
			throw new Error(`ERR_NAME_NOT_RESOLVED (-105) loading '${url}'`);
		};
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS, url: "https://nope.example" });
		await vi.waitFor(() => expect(events.at(-1)?.state.failed).toBe(true));
	});

	it("navigate 被中止视为让位（ok:true），真实失败才回 load_failed 并推失败态", async () => {
		const { host, views, events } = makeHost();
		host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
		const contents = views[0].webContents;

		contents.loadURL = async (url: string) => {
			throw new Error(`ERR_ABORTED (-3) loading '${url}'`);
		};
		expect(await host.navigate("ws-1", "https://b.example")).toEqual({ ok: true });
		expect(events.filter((envelope) => envelope.state.failed)).toEqual([]);

		contents.loadURL = async (url: string) => {
			throw new Error(`ERR_CONNECTION_REFUSED (-102) loading '${url}'`);
		};
		expect(await host.navigate("ws-1", "https://c.example")).toEqual({ ok: false, code: "load_failed" });
		expect(events.at(-1)?.state).toMatchObject({ failed: true, loading: false });
	});

	describe("Electron 41 view.webContents 销毁后为 undefined 的回归", () => {
		it("闲置驱逐后定时器不崩溃，其它 workspace 操作正常，被逐 workspace attach 重建", async () => {
			vi.useFakeTimers();
			vi.setSystemTime(1_000_000);
			try {
				const { host, views } = makeElectron41Host();
				host.attach({ workspaceId: "ws-1", bounds: BOUNDS, url: "https://a.example" });
				host.detach("ws-1");
				// 旧实现：close() 后 view.webContents 已是 undefined，evict 末尾的
				// scheduleDetachedIdleSweep 读 isDestroyed 直接抛 TypeError。
				vi.advanceTimersByTime(DETACHED_BROWSER_VIEW_IDLE_MS);
				expect(views[0].contents.destroyed).toBe(true);
				expect(host.getState("ws-1")).toBeNull();

				// 另一 workspace 的常规 IPC 不受死亡记录牵连。
				const second = host.attach({ workspaceId: "ws-2", bounds: BOUNDS, url: "https://b.example" });
				expect(second?.workspaceId).toBe("ws-2");
				host.setVisible("ws-2", false);
				host.setInputPassthrough("ws-2", true);
				expect(await host.navigate("ws-2", "https://b.example/next")).toEqual({ ok: true });
				host.control("ws-2", "reload");
				host.detach("ws-2");

				// 被逐记录按 renderer 携带 URL 重建新 view。
				const restored = host.attach({ workspaceId: "ws-1", bounds: BOUNDS, url: "https://a.example" });
				expect(restored?.workspaceId).toBe("ws-1");
				expect(views).toHaveLength(3);
				await vi.waitFor(() => expect(views[2].contents.loads).toEqual(["https://a.example"]));
			} finally {
				vi.useRealTimers();
			}
		});

		it("超过 detached 上限驱逐后，被逐 workspace 的 attach 与所有 workspace 的 update/detach 不抛错", async () => {
			const { host, win, views } = makeElectron41Host();
			for (const id of ["ws-1", "ws-2", "ws-3", "ws-4"]) {
				host.attach({ workspaceId: id, bounds: BOUNDS });
				host.detach(id);
			}
			expect(views[0].contents.destroyed).toBe(true);
			// 旧实现：驱逐后 unmountRecord 里的 enforce/schedule 再读已死亡的 webContents 抛错。
			host.setBounds("ws-1", BOUNDS);
			host.setVisible("ws-1", false);
			host.detach("ws-1");

			host.attach({ workspaceId: "ws-2", bounds: BOUNDS });
			host.setVisible("ws-2", true);
			expect(await host.navigate("ws-2", "https://ok.example")).toEqual({ ok: true });
			expect(host.getState("ws-2")?.workspaceId).toBe("ws-2");
			expect(host.getState("ws-1")).toBeNull();

			// ws-1 的死亡记录在 navigate 里按需重建，而不是抛 TypeError。
			expect(await host.navigate("ws-1", "https://rebuilt.example")).toEqual({ ok: true });
			const rebuilt = views.at(-1);
			expect(rebuilt?.contents.destroyed).toBe(false);
			expect(rebuilt?.contents.loads).toEqual(["https://rebuilt.example"]);
			// 导航发生在隐藏记录上不抢挂窗；用户回到该 workspace 时挂载的是重建后的 view。
			expect(win.added).not.toContain(rebuilt as unknown as BrowserViewHandle);
			host.attach({ workspaceId: "ws-1", bounds: BOUNDS });
			expect(win.added).toContain(rebuilt as unknown as BrowserViewHandle);
		});

		it("可见 view 的 contents 被销毁后，setVisible/control reload 重建并恢复页面", async () => {
			vi.useFakeTimers();
			vi.setSystemTime(1_000_000);
			try {
				const { host, views } = makeElectron41Host();
				host.attach({ workspaceId: "ws-1", bounds: BOUNDS, url: "https://a.example" });
				views[0].fireDestroyed();
				expect(host.getState("ws-1")).toBeNull();

				host.setVisible("ws-1", true);
				expect(views).toHaveLength(2);
				await vi.waitFor(() => expect(views[1].contents.loads).toEqual(["https://a.example"]));

				views[1].fireDestroyed();
				host.control("ws-1", "reload");
				expect(views).toHaveLength(3);
				await vi.waitFor(() => expect(views[2].contents.loads).toEqual(["https://a.example"]));
				expect(views[2].contents.reloads).toBe(0);
			} finally {
				vi.useRealTimers();
			}
		});
	});
});
