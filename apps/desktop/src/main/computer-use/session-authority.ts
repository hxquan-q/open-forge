// Copyright The Open Forge contributors.

import { randomUUID } from "node:crypto";
import type { SessionInputRequest } from "@vetta/runtime-core/kernel";

interface ComposerSession {
	readonly path: string;
	choice: { readonly enabled: boolean; readonly generation?: string };
	readonly scopes: Map<string, string>;
}

/** Authorizes the actual in-process request object, not its serializable contents. */
export class ComputerUseSessionAuthority {
	private readonly sessions = new Map<string, ComposerSession>();
	private readonly submitted = new WeakMap<
		SessionInputRequest,
		{ readonly sessionId: string; readonly choice: ComposerSession["choice"] }
	>();

	register(sessionId: string, path: string, eligible: boolean, enabled = false): void {
		if (!eligible) {
			this.sessions.delete(sessionId);
			return;
		}
		if (this.sessions.get(sessionId)?.path === path) return;
		this.sessions.set(sessionId, { path, choice: newChoice(enabled), scopes: new Map() });
	}

	forget(sessionId: string): void {
		this.sessions.delete(sessionId);
	}

	get(sessionId: string): ({ readonly path: string } & ComposerSession["choice"]) | undefined {
		const session = this.sessions.get(sessionId);
		return session ? { path: session.path, ...session.choice } : undefined;
	}

	setEnabled(sessionId: string, enabled: boolean): void {
		const session = this.sessions.get(sessionId);
		if (session && session.choice.enabled !== enabled) session.choice = newChoice(enabled);
	}

	captureComposerRequest(
		sessionId: string,
		generation: string | undefined,
	): ((request: SessionInputRequest) => void) | undefined {
		const choice = this.sessions.get(sessionId)?.choice;
		if (!generation || !choice?.enabled || choice.generation !== generation) return undefined;
		return (request) => this.submitted.set(request, { sessionId, choice });
	}

	admit(
		sessionId: string,
		turnId: string,
		requests: readonly (SessionInputRequest | undefined)[],
	): string | undefined {
		const session = this.sessions.get(sessionId);
		if (!session) return undefined;
		session.scopes.delete(turnId);
		// A disable/re-enable cycle cannot authorize requests sent under the previous choice.
		// When the queue drains a batch into one model call, all its inputs must qualify.
		let allowed = session.choice.enabled && requests.length > 0;
		for (const request of requests) {
			const submission = request && this.submitted.get(request);
			if (!request || submission?.sessionId !== sessionId) {
				allowed = false;
				continue;
			}
			this.submitted.delete(request);
			if (submission.choice !== session.choice) allowed = false;
		}
		if (!allowed) return undefined;
		const scope = randomUUID();
		session.scopes.set(turnId, scope);
		return scope;
	}

	allows(sessionId: string, turnId: string, scope: string): boolean {
		return this.sessions.get(sessionId)?.scopes.get(turnId) === scope;
	}

	release(sessionId: string, turnId: string): void {
		this.sessions.get(sessionId)?.scopes.delete(turnId);
	}
}

function newChoice(enabled: boolean): ComposerSession["choice"] {
	return enabled ? { enabled: true, generation: randomUUID() } : { enabled: false };
}
