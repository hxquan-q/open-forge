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

interface LineEndingNormalization {
	readonly text: string;
	readonly crlfNormalizedPositions: number[];
}

function normalizeToLFWithMap(text: string): LineEndingNormalization {
	const crlfNormalizedPositions: number[] = [];
	let normalizedIndex = 0;
	for (let index = 0; index < text.length; index++) {
		if (text.charCodeAt(index) === 13 && text.charCodeAt(index + 1) === 10) {
			crlfNormalizedPositions.push(normalizedIndex);
			normalizedIndex += 1;
			index += 1;
		} else {
			normalizedIndex += 1;
		}
	}
	return { text: normalizeToLF(text), crlfNormalizedPositions };
}

function rawOffsetAtNormalizedBoundary(map: LineEndingNormalization, normalizedOffset: number): number {
	let low = 0;
	let high = map.crlfNormalizedPositions.length;
	while (low < high) {
		const middle = Math.floor((low + high) / 2);
		if (map.crlfNormalizedPositions[middle] < normalizedOffset) low = middle + 1;
		else high = middle;
	}
	return normalizedOffset + low;
}

function appendRawPart(output: string, part: string, preferredEnding: "\r\n" | "\n"): string {
	if (!output.endsWith("\r") || !part.startsWith("\n")) return output + part;
	return output.slice(0, -1) + preferredEnding + preferredEnding + part.slice(1);
}

function normalizeFuzzyCharacters(text: string): string {
	return text
		.replace(/[\u2018\u2019\u201A\u201B]/g, "'")
		.replace(/[\u201C\u201D\u201E\u201F]/g, '"')
		.replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, "-")
		.replace(/[\u00A0\u2002-\u200A\u202F\u205F\u3000]/g, " ");
}

export function normalizeForFuzzyMatch(text: string): string {
	return normalizeFuzzyCharacters(
		text
			.split("\n")
			.map((line) => line.trimEnd())
			.join("\n"),
	);
}

interface FuzzyContentMap {
	readonly text: string;
	readonly lineOriginalStarts: readonly number[];
	readonly lineNormalizedStarts: readonly number[];
	readonly lineOriginalLengths: readonly number[];
	readonly lineNormalizedLengths: readonly number[];
}

function normalizeForFuzzyMatchWithMap(text: string): FuzzyContentMap {
	const normalizedLines: string[] = [];
	const lineOriginalStarts: number[] = [];
	const lineNormalizedStarts: number[] = [];
	const lineOriginalLengths: number[] = [];
	const lineNormalizedLengths: number[] = [];
	const lines = text.split("\n");
	let originalStart = 0;
	let normalizedStart = 0;
	for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
		const line = lines[lineIndex];
		const normalizedLine = normalizeFuzzyCharacters(line.trimEnd());
		normalizedLines.push(normalizedLine);
		lineOriginalStarts.push(originalStart);
		lineNormalizedStarts.push(normalizedStart);
		lineOriginalLengths.push(line.length);
		lineNormalizedLengths.push(normalizedLine.length);
		originalStart += line.length + 1;
		normalizedStart += normalizedLine.length + 1;
	}
	return {
		text: normalizedLines.join("\n"),
		lineOriginalStarts,
		lineNormalizedStarts,
		lineOriginalLengths,
		lineNormalizedLengths,
	};
}

function originalOffsetAt(map: FuzzyContentMap, normalizedOffset: number): number {
	let low = 0;
	let high = map.lineNormalizedStarts.length - 1;
	while (low < high) {
		const middle = Math.ceil((low + high) / 2);
		if (map.lineNormalizedStarts[middle] <= normalizedOffset) low = middle;
		else high = middle - 1;
	}
	const column = normalizedOffset - map.lineNormalizedStarts[low];
	if (column < map.lineNormalizedLengths[low]) return map.lineOriginalStarts[low] + column;
	return map.lineOriginalStarts[low] + map.lineOriginalLengths[low];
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
	const exactOffsets = occurrenceOffsets(content, oldText);
	if (exactOffsets.length > 0) {
		return {
			found: true,
			needle: oldText,
			normalizedText: content,
			occurrences: exactOffsets.map((originalIndex) => ({ originalIndex, originalLength: oldText.length })),
		};
	}

	const fuzzyContent = normalizeForFuzzyMatchWithMap(content);
	const needle = normalizeForFuzzyMatch(oldText);
	const normalizedOffsets = occurrenceOffsets(fuzzyContent.text, needle);
	const occurrences = normalizedOffsets.map((normalizedIndex) => {
		const originalIndex = originalOffsetAt(fuzzyContent, normalizedIndex);
		const lastNormalizedIndex = normalizedIndex + needle.length - 1;
		const originalEnd = needle.length === 0 ? originalIndex : originalOffsetAt(fuzzyContent, lastNormalizedIndex) + 1;
		return { originalIndex, originalLength: originalEnd - originalIndex };
	});
	if (occurrences.length > 0) {
		return { found: true, needle, normalizedText: fuzzyContent.text, occurrences };
	}
	if (needle.length === 0) {
		return {
			found: true,
			needle,
			normalizedText: fuzzyContent.text,
			occurrences: [{ originalIndex: 0, originalLength: 0 }],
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
	const lineEndingNormalization = normalizeToLFWithMap(content);
	const normalizedContent = lineEndingNormalization.text;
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
	let rawReplacedContent = "";
	let cursor = 0;
	let rawCursor = 0;
	const rawReplacementText = restoreLineEndings(normalizedNewText, originalEnding);
	for (const occurrence of selectedOccurrences) {
		const normalizedEnd = occurrence.originalIndex + occurrence.originalLength;
		const rawStart = rawOffsetAtNormalizedBoundary(lineEndingNormalization, occurrence.originalIndex);
		const rawEnd = rawOffsetAtNormalizedBoundary(lineEndingNormalization, normalizedEnd);
		replacedContent += normalizedContent.substring(cursor, occurrence.originalIndex) + normalizedNewText;
		rawReplacedContent = appendRawPart(rawReplacedContent, content.substring(rawCursor, rawStart), originalEnding);
		rawReplacedContent = appendRawPart(rawReplacedContent, rawReplacementText, originalEnding);
		cursor = normalizedEnd;
		rawCursor = rawEnd;
	}
	replacedContent += normalizedContent.substring(cursor);
	rawReplacedContent = appendRawPart(rawReplacedContent, content.substring(rawCursor), originalEnding);
	if (normalizedContent === replacedContent) {
		throw new Error(
			`No changes made to ${displayPath}. The replacement produced identical content. This might indicate an issue with special characters or the text not existing as expected.`,
		);
	}
	return {
		content: bom + rawReplacedContent,
		baseContent: normalizedContent,
		newContent: replacedContent,
		strippedPrefixCount: sanitizedNewText.strippedLines.length,
		replacedCount: selectedOccurrences.length,
	};
}
