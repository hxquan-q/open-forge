// Copyright The Open Forge contributors.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function locale(language: "zh" | "en"): Record<string, string> {
	return JSON.parse(readFileSync(join(__dirname, `../locales/${language}.json`), "utf8")) as Record<string, string>;
}

describe("design engine Node missing copy", () => {
	it("points users at the current application environment settings surface", () => {
		expect(locale("zh")["engine.error.node"]).toBe("托管 Node 运行时不可用。请在「设置 → 应用环境」中安装 Node 后重试。");
		expect(locale("en")["engine.error.node"]).toBe(
			"Managed Node runtime unavailable. Install Node in Settings → Environment and retry.",
		);
	});

	it("does not use the retired environments wording", () => {
		expect(locale("zh")["engine.error.node"]).not.toContain("环境管理");
		expect(locale("en")["engine.error.node"]).not.toContain("Environments");
	});
});
