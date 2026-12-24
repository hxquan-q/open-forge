// Copyright The Open Forge contributors.
import type { IpcRenderer } from "electron";
import { COMPUTER_USE_CHANNELS } from "../../shared/computer-use.js";
import type { DesktopApi } from "../api.js";

export function createComputerUseApi(ipc: IpcRenderer): Pick<DesktopApi, "computerUse"> {
	return {
		computerUse: {
			availability: () => ipc.invoke(COMPUTER_USE_CHANNELS.availability),
			readChoice: (sessionId) => ipc.invoke(COMPUTER_USE_CHANNELS.readChoice, sessionId),
			setChoice: (sessionId, enabled) => ipc.invoke(COMPUTER_USE_CHANNELS.setChoice, sessionId, enabled),
		},
	};
}
