// Copyright The Open Forge contributors.
import { type Static, Type } from "@sinclair/typebox";

const strict = { additionalProperties: false } as const;
export const ComputerWindowSchema = Type.Object(
	{
		id: Type.String({ minLength: 1, maxLength: 128 }),
		hwnd: Type.String({ pattern: "^[0-9]+$" }),
		pid: Type.Integer({ minimum: 1 }),
		started: Type.String({ minLength: 1, maxLength: 40 }),
		instance: Type.String({ pattern: "^[1-9][0-9]{0,19}$" }),
		className: Type.String({ maxLength: 256 }),
		exe: Type.String({ maxLength: 4096 }),
		title: Type.String({ maxLength: 4096 }),
		hidden: Type.Boolean(),
		showCommand: Type.Integer({ minimum: 0, maximum: 11 }),
	},
	strict,
);
export type ComputerWindow = Static<typeof ComputerWindowSchema>;
export type ComputerUseAvailability =
	| { readonly available: true }
	| {
			readonly available: false;
			readonly reason: "unsupported_platform" | "backend_not_bundled" | "backend_integrity_failed" | "stop_failed";
	  };

export interface ComputerUseSessionChoice {
	readonly enabled: boolean;
	/** Volatile generation from main; not a tool grant and never part of a PromptRequest. */
	readonly generation?: string;
}

export const ComputerUseSessionSchema = Type.String({ minLength: 1, maxLength: 512 });

export interface ComputerUseApi {
	availability(): Promise<ComputerUseAvailability>;
	readChoice(sessionId: string): Promise<ComputerUseSessionChoice | undefined>;
	setChoice(sessionId: string, enabled: boolean): Promise<ComputerUseSessionChoice>;
}
export const COMPUTER_USE_CHANNELS = {
	availability: "vetta:computer-use:availability",
	readChoice: "vetta:computer-use:read-choice",
	setChoice: "vetta:computer-use:set-choice",
	promptFromComposer: "vetta:session:prompt-from-composer",
} as const;
