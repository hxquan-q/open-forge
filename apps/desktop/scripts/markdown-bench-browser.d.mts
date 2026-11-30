// Copyright The Open Forge contributors.

export interface BrowserLaunchPlan {
	kind: "explicit" | "bundled" | "system-chrome";
	channel: string | undefined;
}

export interface MarkdownBenchmarkBrowserLauncher {
	launch(options: { headless: boolean; channel?: string }): Promise<unknown>;
}

export interface MarkdownBenchmarkBrowserLaunch {
	browser: unknown;
	launchKind: "explicit" | "bundled" | "system-chrome";
	channel: string | undefined;
}

export function browserLaunchPlans(env?: NodeJS.ProcessEnv): BrowserLaunchPlan[];
export function isMissingBrowserExecutable(error: unknown): boolean;
export function launchMarkdownBenchmarkBrowser(
	chromium: MarkdownBenchmarkBrowserLauncher,
	env?: NodeJS.ProcessEnv,
): Promise<MarkdownBenchmarkBrowserLaunch>;
