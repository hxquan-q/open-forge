// Copyright The Open Forge contributors.

import {
	computerUseDraftChoicesAtom,
	computerUseSessionChoicesAtom,
	putComputerUseSessionChoiceAtom,
} from "@shared/store/atoms";
import { showToast } from "@shared/store/toast-atoms";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { InputBarComputerUseModel } from "../components/input-bar/types";

export function useComputerUseToggle(
	draftKey: string | undefined,
	sessionId: string | undefined,
): InputBarComputerUseModel | undefined {
	const { t } = useTranslation("chat");
	const [drafts, setDrafts] = useAtom(computerUseDraftChoicesAtom);
	const [available, setAvailable] = useState(false);
	const choices = useAtomValue(computerUseSessionChoicesAtom);
	const setChoice = useSetAtom(putComputerUseSessionChoiceAtom);
	const [saving, setSaving] = useState<string>();
	const eligibilityKey = draftKey ?? sessionId;
	useEffect(() => {
		if (!eligibilityKey) return;
		let current = true;
		void window.vetta.computerUse
			?.availability()
			.then((status) => {
				if (current) setAvailable(status.available);
			})
			.catch(() => {
				if (current) setAvailable(false);
			});
		return () => {
			current = false;
		};
	}, [eligibilityKey]);
	if (!eligibilityKey || !available) return undefined;
	const enabled = draftKey ? drafts.has(draftKey) : sessionId ? choices.get(sessionId)?.enabled : undefined;
	if (enabled === undefined) return undefined;
	const pending = Boolean(sessionId && saving === sessionId);
	return {
		active: enabled,
		pending,
		label: t("inputBar.computerUse.label"),
		title: t(
			pending ? "inputBar.computerUse.saving" : enabled ? "inputBar.computerUse.on" : "inputBar.computerUse.off",
		),
		onToggle: () => {
			if (draftKey) {
				setDrafts((previous) => {
					const next = new Map(previous);
					if (next.has(draftKey)) next.delete(draftKey);
					else next.set(draftKey, Symbol());
					return next;
				});
				return;
			}
			if (!sessionId || pending) return;
			setSaving(sessionId);
			if (enabled) setChoice(sessionId, { enabled: false });
			void window.vetta.computerUse
				.setChoice(sessionId, !enabled)
				.then((value) => setChoice(sessionId, value))
				.catch(() => {
					showToast({ variant: "error", message: t("inputBar.computerUse.saveFailed") });
					void window.vetta.computerUse
						.readChoice(sessionId)
						.then((value) => setChoice(sessionId, value))
						.catch(() => undefined);
				})
				.finally(() => setSaving((current) => (current === sessionId ? undefined : current)));
		},
	};
}
