// Copyright The Open Forge contributors.
import type { IpcMainInvokeEvent, IpcRenderer, WebContents } from "electron";
import { describe, expect, it, vi } from "vitest";
import { createComputerUseApi } from "../../preload/apis/computer-use.js";
import { COMPUTER_USE_CHANNELS } from "../../shared/computer-use.js";
import { registerComputerUseIpc } from "./computer-use.js";

const { handlers } = vi.hoisted(() => ({
	handlers: new Map<string, (event: IpcMainInvokeEvent, ...input: unknown[]) => unknown>(),
}));
vi.mock("electron", () => ({
	ipcMain: {
		handle: (channel: string, handler: (event: IpcMainInvokeEvent, ...input: unknown[]) => unknown) =>
			handlers.set(channel, handler),
		removeHandler: (channel: string) => handlers.delete(channel),
	},
}));

function fixture() {
	const frame = {};
	const main = { mainFrame: frame } as unknown as WebContents;
	const event = { sender: main, senderFrame: frame } as unknown as IpcMainInvokeEvent;
	const saved = new Map([["code", false]]);
	const dispose = registerComputerUseIpc(main, {
		availability: async () => ({ available: true }),
		readChoice: async (sessionId) => (saved.has(sessionId) ? { enabled: saved.get(sessionId) === true } : undefined),
		setChoice: async (sessionId, enabled) => {
			if (!saved.has(sessionId)) throw new Error("unauthorized");
			saved.set(sessionId, enabled);
			return { enabled };
		},
	});
	const ipc = {
		invoke: async (channel: string, ...input: unknown[]) => handlers.get(channel)?.(event, ...input),
	} as unknown as IpcRenderer;
	return { dispose, api: createComputerUseApi(ipc).computerUse, event };
}

describe("computer use preload to main contract", () => {
	it("reads availability and changes only the specified eligible session", async () => {
		const f = fixture();
		try {
			await expect(f.api.availability()).resolves.toEqual({ available: true });
			await expect(f.api.readChoice("code")).resolves.toEqual({ enabled: false });
			await expect(f.api.setChoice("code", true)).resolves.toEqual({ enabled: true });
			await expect(f.api.readChoice("code")).resolves.toEqual({ enabled: true });
			await expect(f.api.readChoice("team")).resolves.toBeUndefined();
			await expect(f.api.setChoice("team", true)).rejects.toThrow("unauthorized");
		} finally {
			f.dispose();
		}
		expect(handlers.size).toBe(0);
	});
	it("rejects malformed data, plugin frames and non-main windows", () => {
		const f = fixture();
		try {
			const setChoice = handlers.get(COMPUTER_USE_CHANNELS.setChoice);
			if (!setChoice) throw new Error("Expected setChoice IPC handler");
			expect(() => setChoice(f.event, "code", { enabled: true })).toThrow("invalid_input");
			expect(() => setChoice({ ...f.event, senderFrame: {} } as IpcMainInvokeEvent, "code", true)).toThrow(
				"unauthorized",
			);
			expect(() => setChoice({ ...f.event, sender: {} } as IpcMainInvokeEvent, "code", true)).toThrow(
				"unauthorized",
			);
		} finally {
			f.dispose();
		}
	});
});
