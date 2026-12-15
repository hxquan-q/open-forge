// Copyright The Open Forge contributors.

import { type ComputerUseRequest, readComputerUseInput } from "@vetta/coding-agent/function-extensions";
import type { RuntimeToolResult } from "@vetta/runtime-core/kernel";
import type { ComputerBackend, ComputerDisplay } from "./contracts.js";

type TurnOwner = Pick<ComputerUseRequest, "sessionId" | "turnId">;

export function computerUseFailure(code: string): RuntimeToolResult {
	return { isError: true, content: [{ type: "text", text: JSON.stringify({ ok: false, code }) }] };
}

/** Holds the shared desktop until the owning turn unwinds, not just during individual tool calls. */
export class ComputerUseExecution {
	private owner?: TurnOwner;
	private active?: { readonly abort: AbortController; readonly result: Promise<RuntimeToolResult> };
	private release?: Promise<void>;
	private closing = false;
	private unsafe = false;

	constructor(
		private readonly backend: ComputerBackend,
		private readonly display: Pick<ComputerDisplay, "exclude" | "yield">,
	) {}

	get stopUnconfirmed(): boolean {
		return this.unsafe;
	}

	execute(request: ComputerUseRequest, signal: AbortSignal): Promise<RuntimeToolResult> {
		if (signal.aborted) return Promise.resolve(computerUseFailure("cancelled"));
		if (this.closing || this.unsafe) return Promise.resolve(computerUseFailure("stop_failed"));
		if (this.release || this.active || (this.owner && !this.owns(request)))
			return Promise.resolve(computerUseFailure("busy"));
		const input = readComputerUseInput(request.input);
		this.owner = { sessionId: request.sessionId, turnId: request.turnId };
		const abort = new AbortController();
		const actionSignal = AbortSignal.any([signal, abort.signal]);
		const result = this.perform(input, actionSignal)
			.then((receipt) => (this.unsafe ? computerUseFailure("stop_failed") : receipt))
			.finally(() => {
				this.active = undefined;
			});
		this.active = { abort, result };
		return result;
	}

	endTurn(identity: TurnOwner): Promise<void> {
		if (!this.owns(identity)) return Promise.resolve();
		if (this.release) return this.release;
		this.release = this.releaseTurn().finally(() => {
			this.owner = undefined;
			this.release = undefined;
		});
		return this.release;
	}

	async dispose(): Promise<void> {
		this.closing = true;
		if (this.owner) await this.endTurn(this.owner);
		await this.backend.dispose();
	}

	private owns(identity: TurnOwner): boolean {
		return this.owner?.sessionId === identity.sessionId && this.owner.turnId === identity.turnId;
	}

	private async releaseTurn(): Promise<void> {
		this.active?.abort.abort();
		await this.active?.result;
		if (!this.unsafe) await this.confirmStop();
	}

	private async confirmStop(): Promise<boolean> {
		try {
			await this.backend.interrupt();
			return true;
		} catch {
			this.unsafe = true;
			return false;
		}
	}

	private async perform(input: ComputerUseRequest["input"], signal: AbortSignal): Promise<RuntimeToolResult> {
		let restore: (() => void) | undefined;
		try {
			signal.throwIfAborted();
			if (input.action === "observe") restore = this.display.exclude();
			else if (["press", "type", "click", "scroll"].includes(input.action) && !("element" in input))
				restore = this.display.yield();
			const result = await this.backend.invoke({ op: "execute", input }, signal);
			signal.throwIfAborted();
			if (!result.ok) return computerUseFailure(result.code ?? "backend_failed");
			return {
				content: [
					{ type: "text", text: result.text ?? "ok" },
					...(result.image ? [{ type: "image" as const, ...result.image }] : []),
				],
			};
		} catch (error) {
			if (error instanceof Error && error.message === "stop_failed") this.unsafe = true;
			if (this.unsafe || !(await this.confirmStop())) return computerUseFailure("stop_failed");
			if (signal.aborted) return computerUseFailure("cancelled");
			if (
				error instanceof Error &&
				["backend_not_bundled", "backend_integrity_failed", "backend_protocol_failed"].includes(error.message)
			)
				return computerUseFailure(error.message);
			return computerUseFailure("backend_failed");
		} finally {
			try {
				restore?.();
			} catch {
				this.unsafe = true;
			}
		}
	}
}
