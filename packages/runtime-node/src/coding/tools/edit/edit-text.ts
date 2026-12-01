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

function normalizeFuzzyCharacter(character: string): string {
	const code = character.charCodeAt(0);
	if (code >= 0x2018 && code <= 0x201b) return "'";
	if (code >= 0x201c && code <= 0x201f) return '"';
	if ((code >= 0x2010 && code <= 0x2015) || code === 0x2212) return "-";
	if (code === 0x00a0 || (code >= 0x2002 && code <= 0x200a) || code === 0x202f || code === 0x205f || code === 0x3000) {
		return " ";
	}
	return character;
}

interface FuzzyContentMap {
	readonly text: string;
	/** Original UTF-16 offset for every character in text. */
	readonly originalOffsets: readonly number[];
}

function normalizeForFuzzyMatchWithMap(text: string): FuzzyContentMap {
	const normalized: string[] = [];
	const originalOffsets: number[] = [];
	const lines = text.split("\n");
	let lineStart = 0;
	for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
		const line = lines[lineIndex];
		const trimmed = line.trimEnd();
		for (let index = 0; index < trimmed.length; index++) {
			normalized.push(normalizeFuzzyCharacter(trimmed[index]));
			originalOffsets.push(lineStart + index);
		}
		if (lineIndex < lines.length - 1) {
			normalized.push("\n");
			originalOffsets.push(lineStart + line.length);
		}
		lineStart += line.length + 1;
	}
	return { text: normalized.join(""), originalOffsets };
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
	if (needle.length === 0) return [];
	const offsets: number[] = [];
	let from = 0;
	while (true) {
		const index = haystack.indexOf(needle, from);
		if (index === -1) return offsets;
		offsets.push(index);
		from = index + needle.length;
	}
}

interface TextOccurrence {
	readonly originalIndex: number;
	readonly originalLength: number;
}

interface FuzzySearchResult {
	readonly found: boolean;
	readonly needle: string;
	readonly normalizedText: string;
	readonly occurrences: readonly TextOccurrence[];
}

function findFuzzyOccurrences(content: string, oldText: string): FuzzySearchResult {
	const fuzzyContent = normalizeForFuzzyMatchWithMap(content);
	const needle = normalizeForFuzzyMatch(oldText);
	const normalizedOffsets = occurrenceOffsets(fuzzyContent.text, needle);
	const occurrences = normalizedOffsets.map((normalizedIndex) => {
		const originalIndex = fuzzyContent.originalOffsets[normalizedIndex] ?? content.length;
		const lastNormalizedIndex = normalizedIndex + needle.length - 1;
		const originalEnd =
			needle.length === 0
				? originalIndex
				: (fuzzyContent.originalOffsets[lastNormalizedIndex] ?? content.length - 1) + 1;
		return { originalIndex, originalLength: originalEnd - originalIndex };
	});
	if (occurrences.length > 0) {
		return { found: true, needle, normalizedText: fuzzyContent.text, occurrences };
	}
	if (needle.length === 0) {
		const exactIndex = oldText.length === 0 ? 0 : content.indexOf(oldText);
		return {
			found: true,
			needle,
			normalizedText: fuzzyContent.text,
			occurrences: [{ originalIndex: exactIndex === -1 ? 0 : exactIndex, originalLength: 0 }],
		};
	}
	return { found: false, needle, normalizedText: fuzzyContent.text, occurrences: [] };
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
	let search = findFuzzyOccurrences(normalizedContent, normalizedOldText);
	if (!search.found) {
		const sanitizedOldText = stripAnchorPrefixes(oldText);
		if (sanitizedOldText.strippedLines.length > 0) {
			normalizedOldText = normalizeToLF(sanitizedOldText.text);
			search = findFuzzyOccurrences(normalizedContent, normalizedOldText);
		}
	}
	if (!search.found) {
		throw new Error(
			`Could not find the exact text in ${displayPath}. The old text must match exactly including all whitespace and newlines.`,
		);
	}
	if (replaceAll && search.needle.length === 0) {
		throw new Error("replaceAll needs a non-empty oldText — an empty string matches everywhere.");
	}

	let selectedOccurrences: readonly TextOccurrence[];
	if (replaceAll) {
		selectedOccurrences = search.occurrences;
	} else {
		const occurrenceCount =
			search.needle.length === 0 ? search.normalizedText.split(search.needle).length - 1 : search.occurrences.length;
		if (occurrenceCount > 1) {
			throw new Error(
				`Found ${occurrenceCount} occurrences of the text in ${displayPath}. The text must be unique. Please provide more context to make it unique, or pass replaceAll: true if every occurrence should change.`,
			);
		}
		selectedOccurrences = search.occurrences.slice(0, 1);
	}

	let replacedContent = "";
	let cursor = 0;
	for (const occurrence of selectedOccurrences) {
		replacedContent += normalizedContent.substring(cursor, occurrence.originalIndex) + normalizedNewText;
		cursor = occurrence.originalIndex + occurrence.originalLength;
	}
	replacedContent += normalizedContent.substring(cursor);
	if (normalizedContent === replacedContent) {
		throw new Error(
			`No changes made to ${displayPath}. The replacement produced identical content. This might indicate an issue with special characters or the text not existing as expected.`,
		);
	}
	return {
		content: bom + restoreLineEndings(replacedContent, originalEnding),
		baseContent: normalizedContent,
		newContent: replacedContent,
		strippedPrefixCount: sanitizedNewText.strippedLines.length,
		replacedCount: selectedOccurrences.length,
	};
}
