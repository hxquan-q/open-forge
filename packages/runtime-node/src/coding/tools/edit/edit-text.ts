// Modified by The Open Forge contributors.
import { anchorLineHash, stripAnchorPrefixes } from "../../shared/anchors.js";

// 展示 diff 实现已上移到 shared/display-diff.js，供 Write/Edit 审查统计共用；此处保留再导出不破既有调用方。
export { generateDiffString } from "../../shared/display-diff.js";

export function detectLineEnding(content: string): "\r\n" | "\n" {
	const crlfIndex = content.indexOf("\r\n");
	const lfIndex = content.indexOf("\n");
	if (lfIndex === -1 || crlfIndex === -1) return "\n";
	return crlfIndex < lfIndex ? "\r\n" : "\n";
}

export function normalizeToLF(text: string): string {
	return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

export function restoreLineEndings(text: string, ending: "\r\n" | "\n"): string {
	return ending === "\r\n" ? text.replace(/\n/g, "\r\n") : text;
}

export function normalizeForFuzzyMatch(text: string): string {
	return text
		.split("\n")
		.map((line) => line.trimEnd())
		.join("\n")
		.replace(/[\u2018\u2019\u201A\u201B]/g, "'")
		.replace(/[\u201C\u201D\u201E\u201F]/g, '"')
		.replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, "-")
		.replace(/[\u00A0\u2002-\u200A\u202F\u205F\u3000]/g, " ");
}

interface FuzzyMatchResult {
	readonly found: boolean;
	readonly index: number;
	readonly matchLength: number;
	readonly contentForReplacement: string;
	/** The needle actually searched for in contentForReplacement. */
	readonly needle: string;
}

function fuzzyFindText(content: string, oldText: string): FuzzyMatchResult {
	const exactIndex = content.indexOf(oldText);
	if (exactIndex !== -1) {
		return {
			found: true,
			index: exactIndex,
			matchLength: oldText.length,
			contentForReplacement: content,
			needle: oldText,
		};
	}

	const fuzzyContent = normalizeForFuzzyMatch(content);
	const fuzzyOldText = normalizeForFuzzyMatch(oldText);
	const fuzzyIndex = fuzzyContent.indexOf(fuzzyOldText);
	if (fuzzyIndex === -1) {
		return { found: false, index: -1, matchLength: 0, contentForReplacement: content, needle: oldText };
	}
	return {
		found: true,
		index: fuzzyIndex,
		matchLength: fuzzyOldText.length,
		contentForReplacement: fuzzyContent,
		needle: fuzzyOldText,
	};
}

export function stripBom(content: string): { readonly bom: string; readonly text: string } {
	return content.startsWith("\uFEFF") ? { bom: "\uFEFF", text: content.slice(1) } : { bom: "", text: content };
}

export interface ExactTextEditResult {
	readonly content: string;
	readonly baseContent: string;
	readonly newContent: string;
	readonly strippedPrefixCount: number;
	readonly replacedCount: number;
}

function occurrenceOffsets(haystack: string, needle: string): number[] {
	const offsets: number[] = [];
	let from = 0;
	while (true) {
		const index = haystack.indexOf(needle, from);
		if (index === -1) return offsets;
		offsets.push(index);
		from = index + needle.length;
	}
}

export function prepareExactTextEdit(
	rawContent: string,
	oldText: string,
	newText: string,
	displayPath: string,
	replaceAll = false,
): ExactTextEditResult {
	if (replaceAll && oldText.length === 0) {
		throw new Error("replaceAll needs a non-empty oldText — an empty string matches everywhere.");
	}
	const { bom, text: content } = stripBom(rawContent);
	const originalEnding = detectLineEnding(content);
	const normalizedContent = normalizeToLF(content);
	// The model was shown anchors for the lines it is replacing, so their hashes identify a
	// prefix it copied into the replacement even after rewriting that line's content.
	const replacedHashes = new Set(normalizeToLF(oldText).split("\n").map(anchorLineHash));
	const sanitizedNewText = stripAnchorPrefixes(newText, replacedHashes);
	const normalizedNewText = normalizeToLF(sanitizedNewText.text);
	// Only fall back to a sanitized oldText: a file that genuinely contains an anchor-shaped
	// line must still be matchable by its literal content.
	let normalizedOldText = normalizeToLF(oldText);
	let matchResult = fuzzyFindText(normalizedContent, normalizedOldText);
	if (!matchResult.found) {
		const sanitizedOldText = stripAnchorPrefixes(oldText);
		if (sanitizedOldText.strippedLines.length > 0) {
			normalizedOldText = normalizeToLF(sanitizedOldText.text);
			matchResult = fuzzyFindText(normalizedContent, normalizedOldText);
		}
	}
	if (!matchResult.found) {
		throw new Error(
			`Could not find the exact text in ${displayPath}. The old text must match exactly including all whitespace and newlines.`,
		);
	}
	if (replaceAll && matchResult.needle.length === 0) {
		throw new Error("replaceAll needs a non-empty oldText — an empty string matches everywhere.");
	}

	const baseContent = matchResult.contentForReplacement;
	let offsets: number[];
	if (replaceAll) {
		offsets = occurrenceOffsets(baseContent, matchResult.needle);
	} else {
		const fuzzyContent = normalizeForFuzzyMatch(normalizedContent);
		const fuzzyOldText = normalizeForFuzzyMatch(normalizedOldText);
		const occurrences = fuzzyContent.split(fuzzyOldText).length - 1;
		if (occurrences > 1) {
			throw new Error(
				`Found ${occurrences} occurrences of the text in ${displayPath}. The text must be unique. Please provide more context to make it unique, or pass replaceAll: true if every occurrence should change.`,
			);
		}
		offsets = [matchResult.index];
	}

	let replacedContent = "";
	let cursor = 0;
	for (const offset of offsets) {
		replacedContent += baseContent.substring(cursor, offset) + normalizedNewText;
		cursor = offset + matchResult.matchLength;
	}
	replacedContent += baseContent.substring(cursor);
	if (baseContent === replacedContent) {
		throw new Error(
			`No changes made to ${displayPath}. The replacement produced identical content. This might indicate an issue with special characters or the text not existing as expected.`,
		);
	}
	return {
		content: bom + restoreLineEndings(replacedContent, originalEnding),
		baseContent,
		newContent: replacedContent,
		strippedPrefixCount: sanitizedNewText.strippedLines.length,
		replacedCount: offsets.length,
	};
}
