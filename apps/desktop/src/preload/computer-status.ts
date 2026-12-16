// Copyright The Open Forge contributors.
import { ipcRenderer } from "electron";
import { type ComputerStatusView, computerStatusChannels } from "../shared/computer-use-status.js";

window.addEventListener("DOMContentLoaded", () => {
	const status = document.querySelector("p");
	const button = document.querySelector("button");
	if (!status || !button) return;
	let current: ComputerStatusView | undefined;
	ipcRenderer.on(computerStatusChannels.state, (_event, next: ComputerStatusView) => {
		current = next;
		status.textContent = next.label;
		button.textContent = next.returnLabel ?? next.stopLabel;
		button.hidden = !next.canStop && next.returnLabel === undefined;
	});
	button.addEventListener("click", () => {
		if (current?.canStop) ipcRenderer.send(computerStatusChannels.stop, current.version);
		else if (current?.returnLabel !== undefined)
			ipcRenderer.send(computerStatusChannels.returnToChat, current.version);
	});
});
