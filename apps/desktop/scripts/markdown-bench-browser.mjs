// Copyright The Open Forge contributors.

/** @typedef {{ kind: "explicit" | "bundled" | "system-chrome", channel: string | undefined }} BrowserLaunchPlan */

export function browserLaunchPlans(env = process.env) {
	const explicit = env.VETTA_TEST_BROWSER;
	if (explicit) return [{ kind: "explicit", channel: explicit }];
	return [
		{ kind: "bundled", channel: undefined },
		{ kind: "system-chrome", channel: "chrome" },
	];
}

export function isMissingBrowserExecutable(error) {
	const message = error instanceof Error ? error.message : String(error);
	return (
		message.includes("Executable doesn't exist") ||
		message.includes("Please run the following command to download new browsers") ||
		/Chromium distribution ['"].+['"] is not found/.test(message)
	);
}

function describePlan(plan) {
	if (plan.kind === "explicit") return `explicit channel ${JSON.stringify(plan.channel)}`;
	if (plan.kind === "system-chrome") return "system Chrome";
	return "bundled Chromium";
}

export async function launchMarkdownBenchmarkBrowser(chromium, env = process.env) {
	const plans = browserLaunchPlans(env);
	const failures = [];
	for (const plan of plans) {
		try {
			const browser = await chromium.launch({ headless: true, channel: plan.channel });
			return { browser, launchKind: plan.kind, channel: plan.channel };
		} catch (error) {
			if (plan.kind === "explicit" || !isMissingBrowserExecutable(error)) throw error;
			failures.push(`${describePlan(plan)}: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`);
		}
	}
	throw new Error(
		`Markdown benchmark browser unavailable; tried ${plans.map(describePlan).join(" and ")}. ` +
			"Install Playwright browsers, install system Chrome, or set VETTA_TEST_BROWSER to an available browser channel. " +
			failures.join(" | "),
	);
}
