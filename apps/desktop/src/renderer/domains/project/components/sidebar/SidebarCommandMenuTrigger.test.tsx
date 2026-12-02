// Modified by The Open Forge contributors.
// @vitest-environment jsdom
import { attentionSessionPathsAtom } from "@shared/store/attention-sessions-atoms";
import { commandMenuOpenAtom } from "@shared/store/atoms";
import { pendingInteractionPathsAtom } from "@shared/store/pending-interactions-atoms";
import { runningSessionPathsAtom } from "@shared/store/running-sessions-atoms";
import common from "@/shared/i18n/locales/en/common.json";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createInstance } from "i18next";
import { createStore, Provider } from "jotai";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SidebarCommandMenuTrigger } from "./SidebarCommandMenuTrigger";

const i18n = createInstance();
await i18n.init({ lng: "en", fallbackLng: "en", resources: { en: { common } } });

beforeEach(() => {
	vi.stubGlobal("vetta", {
		config: {
			get: async () => ({ shortcuts: { bindings: {} } }),
			onShortcutsChanged: () => () => {},
		},
	});
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

function renderTrigger() {
	const store = createStore();
	render(
		<I18nextProvider i18n={i18n}>
			<Provider store={store}>
				<SidebarCommandMenuTrigger />
			</Provider>
		</I18nextProvider>,
	);
	return store;
}

const button = () => screen.getByRole("button");
const indicator = () => button().querySelector<HTMLElement>("[data-trigger-indicator]");

describe("SidebarCommandMenuTrigger indicator", () => {
	it("follows active sessions and clears when they are gone", () => {
		const store = renderTrigger();
		expect(indicator()).toBeNull();

		act(() => store.set(runningSessionPathsAtom, new Set(["/a"])));
		expect(indicator()?.dataset.triggerIndicator).toBe("running");
		expect(indicator()?.textContent).toBe("1");
		expect(button().getAttribute("title")).toContain("Running");
		expect(button().getAttribute("title")).toContain("Active sessions: 1");

		act(() => store.set(attentionSessionPathsAtom, new Set(["/b"])));
		expect(indicator()?.dataset.triggerIndicator).toBe("unread");
		expect(indicator()?.textContent).toBe("2");
		expect(button().getAttribute("title")).toContain("Just finished");
		expect(button().getAttribute("title")).toContain("Active sessions: 2");

		act(() => store.set(pendingInteractionPathsAtom, new Map([["/a", 1]])));
		expect(indicator()?.dataset.triggerIndicator).toBe("waiting");
		expect(indicator()?.textContent).toBe("2");

		act(() => {
			store.set(runningSessionPathsAtom, new Set());
			store.set(pendingInteractionPathsAtom, new Map());
			store.set(attentionSessionPathsAtom, new Set());
		});
		expect(indicator()).toBeNull();
	});

	it("deduplicates overlapping session paths and folds counts above nine", () => {
		const store = renderTrigger();
		act(() => {
			store.set(runningSessionPathsAtom, new Set(["/a", "/b", "/c", "/d", "/e", "/f", "/g", "/h", "/i", "/j"]));
			store.set(attentionSessionPathsAtom, new Set(["/a"]));
		});
		expect(indicator()?.textContent).toBe("9+");
		expect(indicator()?.dataset.triggerIndicator).toBe("running");
		expect(button().getAttribute("title")).toContain("Active sessions: 10");
	});

	it("still opens the command menu", async () => {
		const store = renderTrigger();
		await userEvent.click(button());
		expect(store.get(commandMenuOpenAtom)).toBe(true);
	});
});
