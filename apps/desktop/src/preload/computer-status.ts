// Copyright The Open Forge contributors.
import { ipcRenderer } from "electron";
import { type ComputerStatusView, computerStatusChannels } from "../shared/computer-use-status.js";

window.addEventListener("DOMContentLoaded", () => {
	const status = document.querySelector("p");
	const stop = document.querySelector("button");
	if (!status || !stop) return;
	let current: ComputerStatusView | undefined;
	ipcRenderer.on(computerStatusChannels.state, (_event, next: ComputerStatusView) => {
		current = next;
		status.textContent = next.label;
		stop.textContent = next.stopLabel;
		stop.hidden = !next.canStop;
	});
	stop.addEventListener("click", () => {
		if (current?.canStop) ipcRenderer.send(computerStatusChannels.stop, current.version);
	});
});
