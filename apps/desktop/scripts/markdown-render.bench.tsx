// Copyright The Open Forge contributors.
import { Profiler } from "react";
import { createRoot } from "react-dom/client";
import { MarkdownContent } from "@vetta-org/theme-ui/markdown";
import type { MarkdownDefinition } from "@vetta-org/theme-ui/markdown";

const fixtures = {
	prose: "A paragraph with **emphasis**, `inline code`, and enough words to represent a long answer.\n\n".repeat(350),
	table: `| Name | Description | Value |\n| --- | --- | ---: |\n${Array.from({ length: 350 }, (_, i) => `| Item ${i} | A detailed description of this record | ${i} |\n`).join("")}`,
	code: `\`\`\`ts\n${Array.from({ length: 1200 }, (_, i) => `const item${i} = { value: ${i}, label: "example" };\n`).join("")}`,
};

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const paint = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

const canonicalMarkdownHtml = (host: HTMLElement): string => {
	const clone = host.cloneNode(true) as HTMLElement;
	for (const span of [...clone.querySelectorAll("span.streaming-chunk")]) {
		span.replaceWith(...[...span.childNodes]);
	}
	const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
	const whitespaceOnly: Text[] = [];
	while (walker.nextNode()) {
		const node = walker.currentNode as Text;
		if (!node.nodeValue?.trim()) whitespaceOnly.push(node);
	}
	for (const node of whitespaceOnly) node.remove();
	return clone.querySelector(".markdown-body")?.innerHTML ?? "";
};

/** Production React profiling build; measures the real Markdown recipe, without a Desktop instance. */
export async function runMarkdownBenchmark() {
	const results = [];
	for (const [name, initial] of Object.entries(fixtures)) {
		const host = document.createElement("div");
		document.body.append(host);
		const root = createRoot(host);
		let parseRuns = 0;
		let parsedCharacters = 0;
		const durations: number[] = [];
		const definition: MarkdownDefinition = {
			remarkPlugins: [() => (_tree, file) => {
				parseRuns++;
				parsedCharacters += String(file.value).length;
			}],
		};
		const render = (text: string, live: boolean) => root.render(
			<Profiler id="markdown" onRender={(_id, _phase, duration) => durations.push(duration)}>
				<MarkdownContent
					definition={definition}
					text={text}
					isStreamingTail={live}
					theme="light"
					labels={{ copy: "Copy", copied: "Copied" }}
					getFileIconClass={() => ""}
					onOpenFile={() => {}}
					onOpenUrl={() => {}}
				/>
			</Profiler>,
		);
		try {
			render(initial, true);
			// Warm mount, lazy chunks and reveal before measuring the append workload.
			await pause(1000);
			parseRuns = 0;
			parsedCharacters = 0;
			durations.length = 0;
			let text = initial;
			for (let i = 0; i < 40; i++) {
				text += name === "table" ? `| More ${i} | Streamed record | ${i} |\n` : `More content ${i}. `;
				render(text, true);
				await pause(50);
			}
			text += name === "code" ? "\n```\n\nBENCHMARK_DONE" : "\n\nBENCHMARK_DONE";
			render(text, false);
			const deadline = performance.now() + 5000;
			while (!host.textContent?.includes("BENCHMARK_DONE")) {
				if (performance.now() > deadline) throw new Error("Final source did not flush");
				await paint();
			}
			await pause(250);
			const streamedHtml = canonicalMarkdownHtml(host);
			const oracleHost = document.createElement("div");
			document.body.append(oracleHost);
			const oracleRoot = createRoot(oracleHost);
			let oracleHtml = "";
			let oracleText = "";
			try {
				oracleRoot.render(
					<MarkdownContent
						definition={{}}
						text={text}
						isStreamingTail={false}
						theme="light"
						labels={{ copy: "Copy", copied: "Copied" }}
						getFileIconClass={() => ""}
						onOpenFile={() => {}}
						onOpenUrl={() => {}}
					/>,
				);
				const oracleDeadline = performance.now() + 5000;
				while (!oracleHost.textContent?.includes("BENCHMARK_DONE")) {
					if (performance.now() > oracleDeadline) throw new Error("Oracle source did not flush");
					await paint();
				}
				oracleHtml = canonicalMarkdownHtml(oracleHost);
				oracleText = ((oracleHost as HTMLElement).innerText ?? "").replace(/\s+/g, " ").trim();
			} finally {
				oracleRoot.unmount();
				oracleHost.remove();
			}
			const streamedText = ((host as HTMLElement).innerText ?? "").replace(/\s+/g, " ").trim();
			let textDifferenceIndex: number | null = null;
			if (streamedText !== oracleText) {
				textDifferenceIndex = 0;
				while (textDifferenceIndex < Math.max(streamedText.length, oracleText.length) && streamedText[textDifferenceIndex] === oracleText[textDifferenceIndex]) textDifferenceIndex++;
			}
			let firstDifferenceIndex: number | null = null;
			if (streamedHtml !== oracleHtml) {
				firstDifferenceIndex = 0;
				while (
					firstDifferenceIndex < Math.max(streamedHtml.length, oracleHtml.length) &&
					streamedHtml[firstDifferenceIndex] === oracleHtml[firstDifferenceIndex]
				) firstDifferenceIndex++;
			}
			const sorted = [...durations].sort((a, b) => a - b);
			results.push({
				name, sourceCharacters: text.length, updates: 40, parseRuns, parsedCharacters,
				commits: durations.length,
				reactRenderMs: +durations.reduce((sum, value) => sum + value, 0).toFixed(1),
				p95CommitMs: +(sorted[Math.floor(sorted.length * 0.95)] ?? 0).toFixed(1),
				correctness: {
					finalMarkerVisible: host.textContent?.includes("BENCHMARK_DONE") === true,
					matchesPlainRender: streamedHtml === oracleHtml && streamedText === oracleText,
					textContentMatches: streamedText === oracleText,
					textDifferenceIndex,
					streamedTextDifference: textDifferenceIndex === null ? "" : streamedText.slice(Math.max(0, textDifferenceIndex - 60), textDifferenceIndex + 120),
					plainTextDifference: textDifferenceIndex === null ? "" : oracleText.slice(Math.max(0, textDifferenceIndex - 60), textDifferenceIndex + 120),
					firstDifferenceIndex,
					streamedHtmlLength: streamedHtml.length,
					plainHtmlLength: oracleHtml.length,
					streamedDifference: firstDifferenceIndex === null ? "" : streamedHtml.slice(Math.max(0, firstDifferenceIndex - 60), firstDifferenceIndex + 120),
					plainDifference: firstDifferenceIndex === null ? "" : oracleHtml.slice(Math.max(0, firstDifferenceIndex - 60), firstDifferenceIndex + 120),
				},
			});
		} finally {
			root.unmount();
			host.remove();
		}
	}
	return results;
}
