// Modified by The Open Forge contributors.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MemoryPageView } from "./MemoryPageView";

describe("MemoryPageView", () => {
	it("fills the route content frame so header controls stay clickable", () => {
		const markup = renderToStaticMarkup(
			<MemoryPageView
				labels={{
					title: "Memory",
					subtitle: "Memory subtitle",
					modeLabel: "Memory mode",
					searchPlaceholder: "Search memories",
				}}
				modeItems={[
					{ key: "off", label: "Off" },
					{ key: "explicit", label: "Explicit only" },
				]}
				activeMode="off"
				onModeChange={() => undefined}
				scopeItems={[{ key: "all", label: "All" }]}
				activeScope="all"
				onScopeChange={() => undefined}
				searchValue=""
				onSearchChange={() => undefined}
				list={<div>memory list</div>}
				detailWidth={420}
			/>,
		);
		const className = markup.match(/^<div class="([^"]+)"/)?.[1];
		expect(className).toBeDefined();
		const classes = className?.split(/\s+/) ?? [];
		expect(classes).toContain("flex-1");
		expect(classes).toContain("min-w-0");
	});
});
