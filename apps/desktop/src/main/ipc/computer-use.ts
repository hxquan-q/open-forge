// Copyright The Open Forge contributors.
import { Value } from "@sinclair/typebox/value";
import type { WebContents } from "electron";
import { ipcMain } from "electron";
import { COMPUTER_USE_CHANNELS, type ComputerUseApi, ComputerUseSessionSchema } from "../../shared/computer-use.js";

export function isComputerUseSender(event: Electron.IpcMainInvokeEvent, main: WebContents): boolean {
	return event.sender === main && event.senderFrame === main.mainFrame;
}

export function assertComputerUseSender(event: Electron.IpcMainInvokeEvent, main: WebContents): void {
	if (!isComputerUseSender(event, main)) throw new Error("unauthorized");
}

export function registerComputerUseIpc(main: WebContents, service: ComputerUseApi): () => void {
	ipcMain.handle(COMPUTER_USE_CHANNELS.availability, (event) => {
		assertComputerUseSender(event, main);
		return service.availability();
	});
	ipcMain.handle(COMPUTER_USE_CHANNELS.readChoice, (event, sessionId: unknown) => {
		assertComputerUseSender(event, main);
		if (!Value.Check(ComputerUseSessionSchema, sessionId)) throw new Error("invalid_input");
		return service.readChoice(sessionId);
	});
	ipcMain.handle(COMPUTER_USE_CHANNELS.setChoice, (event, sessionId: unknown, enabled: unknown) => {
		assertComputerUseSender(event, main);
		if (!Value.Check(ComputerUseSessionSchema, sessionId) || typeof enabled !== "boolean")
			throw new Error("invalid_input");
		return service.setChoice(sessionId, enabled);
	});
	return () => {
		ipcMain.removeHandler(COMPUTER_USE_CHANNELS.availability);
		ipcMain.removeHandler(COMPUTER_USE_CHANNELS.readChoice);
		ipcMain.removeHandler(COMPUTER_USE_CHANNELS.setChoice);
	};
}
