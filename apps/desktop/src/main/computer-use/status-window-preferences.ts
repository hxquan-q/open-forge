// Copyright The Open Forge contributors.

import { type Static, Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { atomicWriteJSONAsync } from "@vetta/toolkit/atomic-write";
import { createVersionedJsonConfigStore } from "@vetta/toolkit/config-store";
import { DEFAULT_STATUS_WINDOW_ANCHOR, isStatusWindowAnchor, type StatusWindowAnchor } from "./status-window-anchor.js";

const AnchorSchema = Type.Union([
	Type.Literal("top-left"),
	Type.Literal("top-right"),
	Type.Literal("bottom-right"),
	Type.Literal("bottom-left"),
]);

const PreferencesSchema = Type.Object(
	{ schemaVersion: Type.Literal(1), anchor: AnchorSchema },
	{ additionalProperties: false },
);

type Preferences = Static<typeof PreferencesSchema>;

const fallback = (): Preferences => ({ schemaVersion: 1, anchor: DEFAULT_STATUS_WINDOW_ANCHOR });

export interface StatusWindowPreferences {
	/** Synchronous read so the very first window placement already uses the saved corner. */
	load(): StatusWindowAnchor;
	setAnchor(anchor: StatusWindowAnchor): Promise<void>;
}

export function createStatusWindowPreferences(path: string): StatusWindowPreferences {
	const store = createVersionedJsonConfigStore<Preferences>({
		path,
		name: "computer-use-status-window-preferences",
		normalize: (value) => (Value.Check(PreferencesSchema, value) ? value : fallback()),
		writeJson: atomicWriteJSONAsync,
	});
	let tail = Promise.resolve();
	let current = fallback();
	let hydrated = false;
	const hydrate = (): Preferences => {
		if (!hydrated) {
			current = store.readSync();
			hydrated = true;
		}
		return current;
	};
	return {
		load() {
			return hydrate().anchor;
		},
		setAnchor(anchor) {
			if (!isStatusWindowAnchor(anchor)) return Promise.reject(new Error("invalid_status_window_anchor"));
			const result = tail.then(async () => {
				const persisted = hydrate();
				if (persisted.anchor === anchor) return;
				const next: Preferences = { schemaVersion: 1, anchor };
				await store.write(next);
				current = next;
			});
			tail = result.catch(() => undefined);
			return result;
		},
	};
}
