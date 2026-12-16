// Copyright The Open Forge contributors.
import type { ComputerUseInput } from "@vetta/coding-agent/function-extensions";
import type { ComputerWindow } from "../../shared/computer-use.js";

export type ComputerBackendCommand =
	| { readonly op: "restore"; readonly target: ComputerWindow }
	| { readonly op: "prepare_input"; readonly input: ComputerUseInput }
	| { readonly op: "execute"; readonly input: ComputerUseInput };
export interface ComputerBackendResult {
	readonly ok: boolean;
	readonly code?: string;
	readonly text?: string;
	readonly needsYield?: boolean;
	readonly image?: { readonly data: string; readonly mimeType: "image/png" };
	readonly observationId?: string;
	readonly progress?: { readonly completed: number; readonly total: number };
}
export interface ComputerBackend {
	invoke(command: ComputerBackendCommand, signal?: AbortSignal): Promise<ComputerBackendResult>;
	/** Resolves only after the operation has stopped and held inputs have been released. */
	interrupt(): Promise<void>;
	dispose(): Promise<void>;
}
export interface HiddenWindowLedger {
	load(): Promise<readonly ComputerWindow[]>;
	save(windows: readonly ComputerWindow[]): Promise<void>;
}
export interface ComputerDisplay {
	/** Minimizes the visible main window and notifies the owner on user recall. */
	yield(onRecall: () => void): ComputerDisplayYield;
	/** Temporarily removes Vetta from screen capture while it stays visible on screen, so observations match the input surface. */
	exclude(): (() => void) | undefined;
}

export interface ComputerDisplayYield {
	/** End tracking. Only an owned window can be restored or offered as an explicit return action. */
	release(mode: "restore" | "keep" | "unconfirmed"): (() => void) | undefined;
}
