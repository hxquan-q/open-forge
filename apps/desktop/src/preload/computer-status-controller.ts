// Copyright The Open Forge contributors.
import type { IpcRenderer } from "electron";
import { type ComputerStatusView, computerStatusChannels } from "../shared/computer-use-status.js";

export type ComputerStatusIpc = Pick<IpcRenderer, "on" | "send">;

/** Renders status views and forwards button actions; only the Electron ipc boundary is injected. */
export function bindComputerStatus(document: Document, ipc: ComputerStatusIpc): void {
	const status = document.querySelector<HTMLElement>('[role="status"]');
	const primary = document.querySelector<HTMLButtonElement>('button[data-action="primary"]');
	const dock = document.querySelector<HTMLButtonElement>('button[data-action="dock"]');
	if (!status || !primary || !dock) return;
	let current: ComputerStatusView | undefined;
	ipc.on(computerStatusChannels.state, (_event, next: ComputerStatusView) => {
		current = next;
		status.textContent = next.label;
		status.title = next.dragLabel;
		primary.textContent = next.returnLabel ?? next.stopLabel;
		primary.hidden = !next.canStop && next.returnLabel === undefined;
		dock.textContent = next.dockLabel;
		dock.title = next.cycleAnchorLabel;
		dock.setAttribute("aria-label", next.cycleAnchorLabel);
		dock.hidden = false;
	});
	dock.addEventListener("click", () => {
		if (current) ipc.send(computerStatusChannels.cycleAnchor, current.version);
	});
	primary.addEventListener("click", () => {
		if (current?.canStop) ipc.send(computerStatusChannels.stop, current.version);
		else if (current?.returnLabel !== undefined) ipc.send(computerStatusChannels.returnToChat, current.version);
	});
}
