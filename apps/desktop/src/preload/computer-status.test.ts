// @vitest-environment jsdom
// Copyright The Open Forge contributors.
import { beforeEach, expect, it, vi } from "vitest";
import { computerStatusDocumentHtml } from "../main/computer-use/computer-status-document.js";
import { type ComputerStatusView, computerStatusChannels } from "../shared/computer-use-status.js";
import { bindComputerStatus, type ComputerStatusIpc } from "./computer-status-controller.js";

const electron = vi.hoisted(() => ({
	stateHandlers: [] as Array<(event: unknown, view: ComputerStatusView) => void>,
	ipcRenderer: {
		on: vi.fn(),
		send: vi.fn(),
	},
}));

vi.mock("electron", () => ({ ipcRenderer: electron.ipcRenderer }));

function renderBar() {
	document.documentElement.innerHTML = computerStatusDocumentHtml
		.replace(/^<!doctype html>\s*/i, "")
		.replace(/<meta[^>]*>\s*/gi, "");
	electron.stateHandlers.length = 0;
	const sent: Array<{ channel: string; payload: unknown }> = [];
	const ipc = {
		on: (channel: string, handler: (event: unknown, view: ComputerStatusView) => void) => {
			if (channel === computerStatusChannels.state) electron.stateHandlers.push(handler);
		},
		send: (channel: string, payload: unknown) => {
			sent.push({ channel, payload });
		},
	} as unknown as ComputerStatusIpc;
	bindComputerStatus(document, ipc);
	const status = document.querySelector<HTMLElement>('[role="status"]')!;
	const primary = document.querySelector<HTMLButtonElement>('button[data-action="primary"]')!;
	const dock = document.querySelector<HTMLButtonElement>('button[data-action="dock"]')!;
	const push = (view: ComputerStatusView) => {
		for (const handler of electron.stateHandlers) handler({}, view);
	};
	return { status, primary, dock, sent, push };
}

const baseView: ComputerStatusView = {
	version: 3,
	label: "Operating",
	stopLabel: "Stop",
	canStop: true,
	anchor: "top-right",
	dockLabel: "Move to next corner",
	cycleAnchorLabel: "Move to next corner (currently: top-right)",
	dragLabel: "Drag to move the status bar",
};

beforeEach(() => {
	electron.ipcRenderer.on.mockReset();
	electron.ipcRenderer.send.mockReset();
});

it("renders the status, dock and primary actions from the view with a non-drag button area", () => {
	const bar = renderBar();
	expect(bar.status.getAttribute("role")).toBe("status");
	bar.push(baseView);
	expect(bar.status.textContent).toBe("Operating");
	expect(bar.status.title).toBe(baseView.dragLabel);
	expect(bar.dock.hidden).toBe(false);
	expect(bar.dock.textContent).toBe("Move to next corner");
	expect(bar.dock.getAttribute("aria-label")).toBe(baseView.cycleAnchorLabel);
	expect(bar.dock.title).toBe(baseView.cycleAnchorLabel);
	expect(bar.primary.textContent).toBe("Stop");
	expect(bar.primary.hidden).toBe(false);
	expect(bar.primary.closest(".actions")).not.toBeNull();
	expect(bar.dock.closest(".actions")).not.toBeNull();
	expect(bar.status.closest(".actions")).toBeNull();
});

it("sends owner-scoped dock, stop and return actions, and hides primary when neither action applies", () => {
	const bar = renderBar();
	bar.push(baseView);
	bar.dock.click();
	expect(bar.sent).toEqual([{ channel: computerStatusChannels.cycleAnchor, payload: 3 }]);

	bar.push({ ...baseView, version: 4 });
	bar.primary.click();
	expect(bar.sent.at(-1)).toEqual({ channel: computerStatusChannels.stop, payload: 4 });

	bar.push({ ...baseView, version: 5, canStop: false, returnLabel: "Return" });
	expect(bar.primary.textContent).toBe("Return");
	expect(bar.primary.hidden).toBe(false);
	bar.primary.click();
	expect(bar.sent.at(-1)).toEqual({ channel: computerStatusChannels.returnToChat, payload: 5 });

	// After an owner change the dock click carries the new version; no action leaks to the old owner.
	bar.push({ ...baseView, version: 6, anchor: "bottom-left", cycleAnchorLabel: "Move (currently: bottom-left)" });
	bar.dock.click();
	expect(bar.sent.at(-1)).toEqual({ channel: computerStatusChannels.cycleAnchor, payload: 6 });
	expect(bar.dock.getAttribute("aria-label")).toBe("Move (currently: bottom-left)");

	bar.push({ ...baseView, version: 7, canStop: false });
	expect(bar.primary.hidden).toBe(true);
	const before = bar.sent.length;
	bar.primary.click();
	expect(bar.sent.length).toBe(before);
});

it("exports the inline document with a CSP that blocks scripts and a draggable surface with non-drag controls", () => {
	expect(computerStatusDocumentHtml).toContain("default-src 'none'");
	const style = /<style>([\s\S]*?)<\/style>/.exec(computerStatusDocumentHtml)?.[1] ?? "";
	const dragRule = /-webkit-app-region:\s*drag/;
	const noDragRule = /-webkit-app-region:\s*no-drag/;
	const bodyRules = /body\s*\{([^}]*)\}/.exec(style)?.[1] ?? "";
	expect(bodyRules).toMatch(dragRule);
	expect(/\.actions\s*\{([^}]*)\}/.exec(style)?.[1] ?? "").toMatch(noDragRule);
	expect(/button\s*\{([^}]*)\}/.exec(style)?.[1] ?? "").toMatch(noDragRule);
	expect(computerStatusDocumentHtml).not.toContain("<script");
});

it("mounts the preload entrypoint and forwards dock clicks from the rendered bar to ipcRenderer", async () => {
	vi.resetModules();
	electron.ipcRenderer.on.mockImplementation(
		(channel: string, handler: (event: unknown, view: ComputerStatusView) => void) => {
			if (channel === computerStatusChannels.state) electron.stateHandlers.push(handler);
		},
	);
	document.documentElement.innerHTML = computerStatusDocumentHtml
		.replace(/^<!doctype html>\s*/i, "")
		.replace(/<meta[^>]*>\s*/gi, "");
	let ready: (() => void) | undefined;
	vi.spyOn(window, "addEventListener").mockImplementation(((
		event: string,
		listener: EventListenerOrEventListenerObject,
	) => {
		if (event === "DOMContentLoaded") ready = listener as () => void;
	}) as never);

	await import("./computer-status.js");
	expect(ready).toBeTypeOf("function");
	ready?.();
	for (const handler of electron.stateHandlers) handler({}, baseView);
	document.querySelector<HTMLButtonElement>('button[data-action="dock"]')?.click();
	expect(electron.ipcRenderer.send.mock.calls).toEqual([[computerStatusChannels.cycleAnchor, 3]]);
	expect(document.querySelector<HTMLElement>('[role="status"]')?.textContent).toBe("Operating");
});
