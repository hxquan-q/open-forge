// Copyright The Open Forge contributors.

import { type Static, Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { atomicWriteJSONAsync } from "@vetta/toolkit/atomic-write";
import { createVersionedJsonConfigStore } from "@vetta/toolkit/config-store";

const ChoicesSchema = Type.Object(
	{ schemaVersion: Type.Literal(1), enabledSessions: Type.Array(Type.String({ minLength: 1, maxLength: 4096 })) },
	{ additionalProperties: false },
);

export function createComputerUseSessionPreferences(path: string) {
	const store = createVersionedJsonConfigStore<Static<typeof ChoicesSchema>>({
		path,
		name: "computer-use-session-preferences",
		normalize: (value) => (Value.Check(ChoicesSchema, value) ? value : { schemaVersion: 1, enabledSessions: [] }),
		writeJson: atomicWriteJSONAsync,
	});
	let tail = Promise.resolve();
	let choices: Promise<Set<string>> | undefined;
	const read = () => {
		choices ??= store.read().then(({ enabledSessions }) => new Set(enabledSessions));
		return choices;
	};
	return {
		async isEnabled(sessionPath: string): Promise<boolean> {
			await tail;
			return (await read()).has(sessionPath);
		},
		setEnabled(sessionPath: string, enabled: boolean): Promise<void> {
			const result = tail.then(async () => {
				const current = await read();
				if (current.has(sessionPath) === enabled) return;
				const next = new Set(current);
				if (enabled) next.add(sessionPath);
				else next.delete(sessionPath);
				await store.write({ schemaVersion: 1, enabledSessions: [...next] });
				choices = Promise.resolve(next);
			});
			tail = result.catch(() => undefined);
			return result;
		},
	};
}
