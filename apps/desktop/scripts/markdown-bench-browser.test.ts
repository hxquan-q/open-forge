// Copyright The Open Forge contributors.
import { describe, expect, it } from "vitest";
import { browserLaunchPlans, isMissingBrowserExecutable, launchMarkdownBenchmarkBrowser } from "./markdown-bench-browser.mjs";

function missingBrowserError() {
	return new Error("browserType.launch: Executable doesn't exist at /tmp/chromium\nPlease run the following command to download new browsers");
}

function missingSystemChromeError() {
	return new Error("Chromium distribution 'chrome' is not found at /usr/bin/google-chrome");
}

describe("markdown benchmark browser selection", () => {
	it("uses bundled Chromium first and system Chrome as the implicit fallback", () => {
		expect(browserLaunchPlans({})).toEqual([
			{ kind: "bundled", channel: undefined },
			{ kind: "system-chrome", channel: "chrome" },
		]);
	});

	it("does not override an explicit browser channel", async () => {
		expect(browserLaunchPlans({ VETTA_TEST_BROWSER: "msedge" })).toEqual([{ kind: "explicit", channel: "msedge" }]);
		expect(browserLaunchPlans({ VETTA_TEST_BROWSER: "  " })).toEqual([{ kind: "explicit", channel: "  " }]);
		const chromium = { launch: async () => Promise.reject(missingBrowserError()) };
		await expect(launchMarkdownBenchmarkBrowser(chromium, { VETTA_TEST_BROWSER: "msedge" })).rejects.toThrow("Executable doesn't exist");
	});

	it("falls back only for missing browser executables", async () => {
		const calls: Array<string | undefined> = [];
		const browser = { fake: true };
		const chromium = {
			launch: async (options: { headless: boolean; channel?: string }) => {
				calls.push(options.channel);
				if (options.channel === undefined) throw missingBrowserError();
				return browser;
			},
		};
		const result = await launchMarkdownBenchmarkBrowser(chromium, {});
		expect(result).toEqual({ browser, launchKind: "system-chrome", channel: "chrome" });
		expect(calls).toEqual([undefined, "chrome"]);
	});

	it("does not fallback for navigation, permission, or launch configuration errors", async () => {
		const chromium = { launch: async () => Promise.reject(new Error("sandbox permission denied")) };
		await expect(launchMarkdownBenchmarkBrowser(chromium, {})).rejects.toThrow("sandbox permission denied");
		expect(isMissingBrowserExecutable(new Error("sandbox permission denied"))).toBe(false);
	});

	it("reports an actionable diagnostic when every implicit browser is missing", async () => {
		const chromium = {
			launch: async (options: { headless: boolean; channel?: string }) =>
				Promise.reject(options.channel === "chrome" ? missingSystemChromeError() : missingBrowserError()),
		};
		await expect(launchMarkdownBenchmarkBrowser(chromium, {})).rejects.toThrow(
			/VETTA_TEST_BROWSER.*bundled Chromium.*system Chrome|bundled Chromium.*system Chrome.*VETTA_TEST_BROWSER/,
		);
		await expect(launchMarkdownBenchmarkBrowser(chromium, {})).rejects.toThrow(/Executable doesn't exist/);
		await expect(launchMarkdownBenchmarkBrowser(chromium, {})).rejects.toThrow(/Chromium distribution 'chrome' is not found/);
	});
});
