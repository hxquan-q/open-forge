// Copyright The Open Forge contributors.
import { isAllowedBrowserTabUrl } from "@vetta/coding-agent/function-extensions";
import { isReportableBrowserViewBounds } from "../../shared/browser-view-bounds.js";
import type {
	DesktopBrowserViewBounds,
	DesktopBrowserViewControlAction,
	DesktopBrowserViewEventEnvelope,
	DesktopBrowserViewState,
} from "../../shared/browser-view-ipc.js";
import { getInAppBrowserSessionController } from "./webview-session-controller.js";
import { bindInAppBrowserViewContents } from "./webview-session-host.js";

/**
 * `loadURL` 在导航被后继导航取代或手动停止时以 `ERR_ABORTED (-3)` 拒绝，
 * 与 `did-fail-load` 的 -3 同义：那是让位，不是加载失败。
 */
function isAbortedNavigation(error: unknown): boolean {
	const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
	return /\bERR_ABORTED\b|\(-3\)/.test(message);
}

/** Electron WebContentsView 的最小面，测试用 fake 注入。 */
export interface BrowserViewHandle {
	readonly webContents: BrowserViewContents;
	setBounds(bounds: DesktopBrowserViewBounds): void;
	setVisible(visible: boolean): void;
}

export interface BrowserViewContents {
	readonly id: number;
	isDestroyed(): boolean;
	getURL(): string;
	getTitle(): string;
	loadURL(url: string): Promise<void>;
	/** Electron 39 起导航历史挂在 contents.navigationHistory，旧 goBack/canGoBack 直属方法已废弃。 */
	readonly navigationHistory: {
		canGoBack(): boolean;
		canGoForward(): boolean;
		goBack(): void;
		goForward(): void;
	};
	reload(): void;
	stop(): void;
	setWindowOpenHandler(handler: (details: { url: string }) => { action: "deny" | "allow" }): void;
	on(event: string, listener: (...args: unknown[]) => void): void;
	once(event: string, listener: (...args: unknown[]) => void): void;
	executeJavaScript(code: string): Promise<unknown>;
	capturePage(rect?: { x: number; y: number; width: number; height: number }): Promise<unknown>;
	close(): void;
}

export interface BrowserViewHostWindow {
	contentView: {
		addChildView(view: BrowserViewHandle): void;
		removeChildView(view: BrowserViewHandle): void;
	};
	isDestroyed(): boolean;
}

export type BrowserViewEventSink = (envelope: DesktopBrowserViewEventEnvelope) => void;

export interface BrowserViewHostDeps {
	readonly getWindow: () => BrowserViewHostWindow | null;
	readonly createView: () => BrowserViewHandle;
	readonly send: BrowserViewEventSink;
}

interface ViewRecord {
	view: BrowserViewHandle;
	attached: boolean;
	visible: boolean;
	/** 拖拽期指针穿透：为 true 时原生 view 暂时隐去，事件落到 DOM 兜底 overlay。 */
	passthrough: boolean;
	loading: boolean;
	failed: boolean;
	/** 已经发出、getURL() 尚未落到该地址的目标。重复 attach 同一地址不再 loadURL。 */
	pendingUrl: string | null;
	/** 最近使用的单调序号（attach/detach/visible 切换时刷新），detached 驱逐按它取最老。 */
	lastUsedAt: number;
	/** 变为不可见或最近一次确认仍有 agent 活动的时间；可见/挂窗时为 null。 */
	idleSince: number | null;
	/** 隐藏期间保留的最后有效矩形，供休眠重建后复位。 */
	bounds: DesktopBrowserViewBounds | null;
	/** 最近请求或确认的页面地址；controller 无成功导航记录时用于恢复在途页面。 */
	lastUrl: string | null;
}

/**
 * Electron 41 的 WebContentsView 在 contents 被 close()/随窗口销毁后，`view.webContents`
 * 会变成 undefined（不再保留可读 `isDestroyed()` 的旧对象）。所有对 webContents 的读取都
 * 必须经过这里；否则一次闲置驱逐就会让后续所有 workspace 的浏览器 IPC 全部抛错。
 */
function liveContentsOf(record: ViewRecord): BrowserViewContents | undefined {
	const contents = record.view.webContents as BrowserViewContents | undefined;
	return contents && !contents.isDestroyed() ? contents : undefined;
}

/** 非活动 view 上限：对齐 TASK-0039 插件 pinned 页签同型（每个 view 是一个独立渲染进程）。 */
const MAX_DETACHED_BROWSER_VIEWS = 3;
/** 隐藏的 browser guest 各自持有渲染进程；闲置后销毁，重新打开时由 renderer 携带地址恢复。 */
export const DETACHED_BROWSER_VIEW_IDLE_MS = 5 * 60_000;

/**
 * 按 workspace 持有 WebContentsView 的内置浏览器宿主（TASK-0072）。
 * view 常驻存活但有界：不可见后先摘窗保活，数量超限或闲置超时再销毁；
 * 重新可见时按 controller/最近请求地址重建。renderer 占位矩形经 bounds/visible
 * 上报驱动摆放；导航与事件状态经 IPC 往返。
 */
export class InAppBrowserViewHost {
	private readonly views = new Map<string, ViewRecord>();
	private lastUsedSeq = 0;
	private idleSweepTimer: ReturnType<typeof setTimeout> | null = null;

	constructor(private readonly deps: BrowserViewHostDeps) {}

	attach(request: {
		workspaceId: string;
		bounds: DesktopBrowserViewBounds;
		url?: string;
		visible?: boolean;
	}): DesktopBrowserViewState | null {
		const win = this.deps.getWindow();
		if (!win || win.isDestroyed()) return null;
		const record = this.ensureView(request.workspaceId);
		record.visible = request.visible ?? true;
		record.passthrough = false;
		record.lastUsedAt = ++this.lastUsedSeq;
		if (record.visible) {
			this.mountRecord(win, record, request.bounds);
		} else {
			this.applyBounds(record, request.bounds);
			if (record.idleSince === null) record.idleSince = Date.now();
		}
		this.applyVisible(record);
		const requestedUrl = request.url?.trim();
		const restoreUrl = getInAppBrowserSessionController().getSession(request.workspaceId).pageUrl.trim();
		const url = requestedUrl || restoreUrl || record.lastUrl || undefined;
		if (url && !record.visible) record.lastUrl = url;
		if (record.visible && url && this.shouldStartLoad(record, url)) this.startLoad(request.workspaceId, record, url);
		this.enforceDetachedLimit();
		this.scheduleDetachedIdleSweep();
		const contents = liveContentsOf(record);
		return contents ? this.stateOf(request.workspaceId, record, contents) : null;
	}

	setBounds(workspaceId: string, bounds: DesktopBrowserViewBounds): void {
		const record = this.views.get(workspaceId);
		if (!record) return;
		this.applyBounds(record, bounds);
	}

	setVisible(workspaceId: string, visible: boolean): void {
		const record = this.views.get(workspaceId);
		if (!record) return;
		record.visible = visible;
		if (!visible) {
			record.lastUsedAt = ++this.lastUsedSeq;
			this.unmountRecord(record);
			return;
		}
		record.lastUsedAt = ++this.lastUsedSeq;
		this.ensureLiveView(workspaceId, record);
		const win = this.deps.getWindow();
		if (win && !win.isDestroyed() && record.bounds) this.mountRecord(win, record, record.bounds);
		this.restorePageIfNeeded(workspaceId, record);
		this.applyVisible(record);
	}

	detach(workspaceId: string): void {
		const record = this.views.get(workspaceId);
		if (!record) return;
		record.lastUsedAt = ++this.lastUsedSeq;
		this.unmountRecord(record);
	}

	async navigate(workspaceId: string, url: string): Promise<{ ok: true } | { ok: false; code: string }> {
		const record = this.views.get(workspaceId);
		if (!record) return { ok: false, code: "no_view" };
		if (!isAllowedBrowserTabUrl(url)) return { ok: false, code: "policy_denied" };
		this.ensureLiveView(workspaceId, record);
		const contents = liveContentsOf(record);
		if (!contents) return { ok: false, code: "no_view" };
		const win = this.deps.getWindow();
		if (record.visible && win && !win.isDestroyed() && record.bounds) this.mountRecord(win, record, record.bounds);
		if (!record.attached) {
			record.idleSince = Date.now();
			this.scheduleDetachedIdleSweep();
		}
		if (!this.shouldStartLoad(record, url)) return { ok: true };
		const view = record.view;
		record.pendingUrl = url;
		record.lastUrl = url;
		try {
			await contents.loadURL(url);
			if (record.view !== view) return { ok: true };
			if (record.pendingUrl === url) record.pendingUrl = null;
			return { ok: true };
		} catch (error) {
			if (record.view !== view) return { ok: true };
			if (record.pendingUrl === url) record.pendingUrl = null;
			if (isAbortedNavigation(error) || !liveContentsOf(record)) return { ok: true };
			record.failed = true;
			record.loading = false;
			this.emit(workspaceId, record);
			return { ok: false, code: "load_failed" };
		}
	}

	control(workspaceId: string, action: DesktopBrowserViewControlAction): void {
		const record = this.views.get(workspaceId);
		if (!record) return;
		const contents = liveContentsOf(record);
		if (!contents) {
			if (action !== "reload") return;
			this.ensureLiveView(workspaceId, record);
			const win = this.deps.getWindow();
			if (win && !win.isDestroyed() && record.bounds) this.mountRecord(win, record, record.bounds);
			this.restorePageIfNeeded(workspaceId, record);
			return;
		}
		switch (action) {
			case "back":
				if (contents.navigationHistory.canGoBack()) contents.navigationHistory.goBack();
				break;
			case "forward":
				if (contents.navigationHistory.canGoForward()) contents.navigationHistory.goForward();
				break;
			case "reload":
				contents.reload();
				break;
			case "stop":
				contents.stop();
				break;
		}
	}

	setInputPassthrough(workspaceId: string, passthrough: boolean): void {
		const record = this.views.get(workspaceId);
		if (!record || !liveContentsOf(record)) return;
		record.passthrough = passthrough;
		this.applyVisible(record);
	}

	/**
	 * 实际可见性 = 请求可见且不在穿透期。Electron 没有 per-view 的 ignore-mouse
	 * API（`setIgnoreMouseEvents` 只在 `BaseWindow`/`BrowserWindow` 上，
	 * `WebContentsView`/`View`/`WebContents` 均无，electron#23863 未实现）；
	 * 窗口级 ignore+forward 会把真实点击泄漏给下层应用窗口。拖拽期暂时隐去
	 * 原生 view 是唯一安全的让位手段：页面保活不销毁，DOM 兜底 overlay 自然
	 * 收到掠过该区域的事件（BUG-0086）。
	 */
	private applyVisible(record: ViewRecord): void {
		record.view.setVisible(record.visible && !record.passthrough);
	}

	private restorePageIfNeeded(workspaceId: string, record: ViewRecord): void {
		const controllerUrl = getInAppBrowserSessionController().getSession(workspaceId).pageUrl.trim();
		const pageUrl = record.lastUrl ?? (controllerUrl && controllerUrl !== "about:blank" ? controllerUrl : "");
		if (!pageUrl || pageUrl === "about:blank") return;
		if (this.shouldStartLoad(record, pageUrl)) this.startLoad(workspaceId, record, pageUrl);
	}

	private mountRecord(win: BrowserViewHostWindow, record: ViewRecord, bounds: DesktopBrowserViewBounds): void {
		if (!record.attached) {
			win.contentView.addChildView(record.view);
			record.attached = true;
		}
		record.idleSince = null;
		this.applyBounds(record, bounds);
		this.applyVisible(record);
		this.scheduleDetachedIdleSweep();
	}

	private unmountRecord(record: ViewRecord): void {
		const win = this.deps.getWindow();
		const wasAttached = record.attached;
		if (record.attached && win && !win.isDestroyed()) win.contentView.removeChildView(record.view);
		record.view.setVisible(false);
		record.attached = false;
		record.visible = false;
		if (wasAttached || record.idleSince === null) record.idleSince = Date.now();
		this.enforceDetachedLimit();
		this.scheduleDetachedIdleSweep();
	}

	/** detached guest 闲置超时后销毁；agent browser_tab 活动持有期间绝不销毁。 */
	private evictIdleDetachedViews(): void {
		const now = Date.now();
		for (const [workspaceId, record] of this.views) {
			if (record.attached) continue;
			const contents = liveContentsOf(record);
			if (!contents) continue;
			const activity = getInAppBrowserSessionController().readAgentActivityState(workspaceId);
			if (activity.active) {
				record.idleSince = now;
				continue;
			}
			if (activity.lastAt !== null && (record.idleSince === null || activity.lastAt > record.idleSince)) {
				record.idleSince = activity.lastAt;
			}
			if (record.idleSince !== null && now - record.idleSince >= DETACHED_BROWSER_VIEW_IDLE_MS) {
				contents.close();
			}
		}
		this.scheduleDetachedIdleSweep();
	}

	private scheduleDetachedIdleSweep(): void {
		if (this.idleSweepTimer !== null) {
			clearTimeout(this.idleSweepTimer);
			this.idleSweepTimer = null;
		}
		let earliest: number | null = null;
		for (const record of this.views.values()) {
			if (record.attached || record.idleSince === null || !liveContentsOf(record)) continue;
			earliest = earliest === null ? record.idleSince : Math.min(earliest, record.idleSince);
		}
		if (earliest === null) return;
		const delay = Math.max(0, earliest + DETACHED_BROWSER_VIEW_IDLE_MS - Date.now());
		const timer = setTimeout(() => {
			this.idleSweepTimer = null;
			this.evictIdleDetachedViews();
		}, delay);
		(timer as { unref?: () => void }).unref?.();
		this.idleSweepTimer = timer;
	}

	/**
	 * detached view 上限执行：attached 永不驱逐；已 destroyed 的 tombstone 保留供地址恢复；
	 * 超限按 lastUsedAt 升序销毁最老的。`webContents.close()` 触发 `destroyed`，
	 * webview-session-host 已接线自动解绑会话控制器，无悬挂引用。
	 */
	private enforceDetachedLimit(): void {
		const detached: ViewRecord[] = [];
		for (const record of this.views.values()) {
			if (record.attached || !liveContentsOf(record)) continue;
			detached.push(record);
		}
		detached.sort((a, b) => a.lastUsedAt - b.lastUsedAt);
		while (detached.length > MAX_DETACHED_BROWSER_VIEWS) {
			const record = detached.shift() as ViewRecord;
			record.view.webContents?.close();
		}
	}

	getState(workspaceId: string): DesktopBrowserViewState | null {
		const record = this.views.get(workspaceId);
		if (!record) return null;
		const contents = liveContentsOf(record);
		return contents ? this.stateOf(workspaceId, record, contents) : null;
	}

	/** 窗口销毁/退出时清表；view 随窗口析构，仅丢引用并停发事件。 */
	disposeAll(): void {
		if (this.idleSweepTimer !== null) {
			clearTimeout(this.idleSweepTimer);
			this.idleSweepTimer = null;
		}
		for (const record of this.views.values()) {
			record.attached = false;
			record.visible = false;
		}
		this.views.clear();
	}

	private ensureLiveView(workspaceId: string, record: ViewRecord): void {
		if (liveContentsOf(record)) return;
		const previous = record.view;
		const win = this.deps.getWindow();
		if (win && !win.isDestroyed()) {
			try {
				win.contentView.removeChildView(previous);
			} catch {
				// Destroyed views may already be detached from the window hierarchy.
			}
		}
		const view = this.deps.createView();
		const contents = view.webContents as BrowserViewContents | undefined;
		if (!contents) throw new Error("In-app browser view was created without web contents");
		record.view = view;
		record.attached = false;
		record.passthrough = false;
		record.loading = false;
		record.failed = false;
		record.pendingUrl = null;
		contents.setWindowOpenHandler(({ url }) => {
			if (/^(https?|file):/i.test(url)) void contents.loadURL(url).catch(() => undefined);
			return { action: "deny" };
		});
		this.wireContents(workspaceId, view, contents, record);
		bindInAppBrowserViewContents(
			contents as unknown as Parameters<typeof bindInAppBrowserViewContents>[0],
			workspaceId,
		);
	}

	private ensureView(workspaceId: string): ViewRecord {
		const existing = this.views.get(workspaceId);
		if (existing && liveContentsOf(existing)) return existing;
		if (existing) {
			this.ensureLiveView(workspaceId, existing);
			return existing;
		}
		const view = this.deps.createView();
		const contents = view.webContents as BrowserViewContents | undefined;
		if (!contents) throw new Error("In-app browser view was created without web contents");
		// 与 webview 旧路径一致：window.open/target=_blank 不另开窗口，原地加载。
		contents.setWindowOpenHandler(({ url }) => {
			if (/^(https?|file):/i.test(url)) void contents.loadURL(url).catch(() => undefined);
			return { action: "deny" };
		});
		const record: ViewRecord = {
			view,
			attached: false,
			visible: false,
			passthrough: false,
			loading: false,
			failed: false,
			pendingUrl: null,
			lastUsedAt: 0,
			idleSince: null,
			bounds: null,
			lastUrl: null,
		};
		this.views.set(workspaceId, record);
		this.wireContents(workspaceId, view, contents, record);
		// 会话控制器接线（revision/picker/DOM sentinel/快捷键），workspace 直连无竞态。
		// BrowserViewContents 是测试收窄面；生产路径传入的是真实 WebContents。
		bindInAppBrowserViewContents(
			contents as unknown as Parameters<typeof bindInAppBrowserViewContents>[0],
			workspaceId,
		);
		return record;
	}

	private wireContents(
		workspaceId: string,
		view: BrowserViewHandle,
		contents: BrowserViewContents,
		record: ViewRecord,
	): void {
		const isCurrentView = (): boolean => record.view === view;
		const emit = (): void => {
			if (isCurrentView()) this.emit(workspaceId, record);
		};
		contents.on("did-start-loading", () => {
			if (!isCurrentView()) return;
			record.loading = true;
			record.failed = false;
			emit();
		});
		contents.on("did-stop-loading", emit);
		const onNavigate = (): void => {
			if (!isCurrentView()) return;
			record.failed = false;
			record.loading = false;
			const url = contents.getURL();
			if (url && url !== "about:blank") record.lastUrl = url;
			emit();
		};
		contents.on("did-navigate", onNavigate);
		contents.on("did-navigate-in-page", (_event: unknown, _url: unknown, isMainFrame?: unknown) => {
			if (isMainFrame !== false) onNavigate();
		});
		contents.on(
			"did-fail-load",
			(_event: unknown, errorCode?: unknown, _desc?: unknown, _url?: unknown, isMainFrame?: unknown) => {
				if (!isCurrentView()) return;
				// errorCode -3 (ABORTED) 多为重定向/手动停止，非真实失败。
				if (isMainFrame !== false && errorCode !== -3) {
					record.loading = false;
					record.failed = true;
					emit();
				}
			},
		);
		contents.once("destroyed", () => {
			// Electron 41 在 destroyed 触发时已把 view.webContents 清成 undefined，这里只能按
			// view 身份判断是否仍是当前记录，不能再用 contents 比较。
			if (!isCurrentView()) return;
			record.attached = false;
			record.visible = false;
			record.loading = false;
			record.failed = false;
			record.pendingUrl = null;
			if (record.idleSince === null) record.idleSince = Date.now();
		});
	}

	/** 隐藏页签的 0×0 不能覆盖上一次有效矩形，否则视图被压扁后停在错误位置。 */
	private applyBounds(record: ViewRecord, bounds: DesktopBrowserViewBounds): void {
		if (!isReportableBrowserViewBounds(bounds)) return;
		record.bounds = bounds;
		record.view.setBounds(bounds);
	}

	/** getURL() 还停在 about:blank 时，在途的同一地址不能再 loadURL，否则会把首载中止。 */
	private shouldStartLoad(record: ViewRecord, url: string): boolean {
		const contents = liveContentsOf(record);
		if (!contents) return true;
		if (url === contents.getURL()) return false;
		return url !== record.pendingUrl;
	}

	private startLoad(workspaceId: string, record: ViewRecord, url: string): void {
		const contents = liveContentsOf(record);
		if (!contents) return;
		const view = record.view;
		record.pendingUrl = url;
		record.lastUrl = url;
		void contents.loadURL(url).then(
			() => {
				if (record.view !== view) return;
				if (record.pendingUrl === url) record.pendingUrl = null;
			},
			(error: unknown) => {
				if (record.view !== view || record.pendingUrl !== url) return;
				record.pendingUrl = null;
				this.onLoadRejected(workspaceId, record, error);
			},
		);
	}

	/**
	 * `loadURL` 的拒绝与 `did-fail-load` 是同一件事的两个出口：后者已在监听里
	 * 过滤 -3，这里同样把「被后继导航取代/手动停止」当成正常让位。真实失败此前
	 * 只改内部标记不发事件，renderer 永远收不到失败态，故补 emit。
	 */
	private onLoadRejected(workspaceId: string, record: ViewRecord, error: unknown): void {
		if (isAbortedNavigation(error) || !liveContentsOf(record)) return;
		record.failed = true;
		record.loading = false;
		this.emit(workspaceId, record);
	}

	private stateOf(workspaceId: string, record: ViewRecord, contents: BrowserViewContents): DesktopBrowserViewState {
		return {
			workspaceId,
			url: contents.getURL(),
			title: contents.getTitle(),
			canBack: contents.navigationHistory.canGoBack(),
			canForward: contents.navigationHistory.canGoForward(),
			loading: record.loading,
			failed: record.failed,
		};
	}

	private emit(workspaceId: string, record: ViewRecord): void {
		const contents = liveContentsOf(record);
		if (!contents) return;
		this.deps.send({ workspaceId, state: this.stateOf(workspaceId, record, contents) });
	}
}

let sharedHost: InAppBrowserViewHost | undefined;
let viewEventSink: BrowserViewEventSink = () => undefined;
let runtimeDeps: InAppBrowserViewHostRuntime | undefined;

export function setInAppBrowserViewEventSink(sink: BrowserViewEventSink): void {
	viewEventSink = sink;
}

/** 宿主自身拿不到的两项主进程依赖（窗口读取、view 构造），由装配点注入。 */
export interface InAppBrowserViewHostRuntime {
	readonly getWindow: () => BrowserViewHostWindow | null;
	readonly createView: () => BrowserViewHandle;
}

/**
 * 生产装配点（主进程入口注册 IPC 时调用一次）。窗口读取与 `WebContentsView`
 * 构造都必须来自静态 import 的模块：main 进程是单文件 bundle，
 * `createRequire(import.meta.url)("../window-manager.js")` 这类运行时相对路径
 * 会解析到 dist/ 根并抛「Cannot find module」，attach 整条链路随之失效（BUG-0050）。
 */
export function configureInAppBrowserViewHostDeps(deps: InAppBrowserViewHostRuntime): void {
	runtimeDeps = deps;
}

function requireRuntimeDeps(): InAppBrowserViewHostRuntime {
	if (!runtimeDeps) {
		throw new Error(
			"in-app browser view host is not configured: call configureInAppBrowserViewHostDeps at main startup",
		);
	}
	return runtimeDeps;
}

export function getInAppBrowserViewHost(): InAppBrowserViewHost {
	sharedHost ??= new InAppBrowserViewHost({
		getWindow: () => requireRuntimeDeps().getWindow(),
		createView: () => requireRuntimeDeps().createView(),
		send: (envelope) => viewEventSink(envelope),
	});
	return sharedHost;
}

export function resetInAppBrowserViewHostForTests(): void {
	sharedHost = undefined;
	viewEventSink = () => undefined;
	runtimeDeps = undefined;
}
