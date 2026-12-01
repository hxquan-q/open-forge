// Modified by The Open Forge contributors.
export function decodeTextBuffer(buffer: Buffer): string {
	try {
		new TextDecoder("utf-8", { fatal: true }).decode(buffer);
		return buffer.toString("utf-8");
	} catch {
		return new TextDecoder("gb18030").decode(buffer);
	}
}

export function sanitizeBinaryOutput(value: string): string {
	return Array.from(value)
		.filter((character) => {
			const code = character.codePointAt(0);
			if (code === undefined) return false;
			if (code === 0x09 || code === 0x0a || code === 0x0d) return true;
			if (code <= 0x1f) return false;
			return code < 0xfff9 || code > 0xfffb;
		})
		.join("");
}

const ENCODING_SAMPLE_BYTES = 4096;

/**
 * Incremental command output decoder that approximates the foreground UTF-8/GB18030 fallback.
 * ASCII is emitted immediately because it is identical in both encodings. Once non-ASCII
 * bytes appear, a bounded sample is withheld until the fallback decision is unambiguous.
 */
export class StreamingCommandOutputDecoder {
	private decoder: TextDecoder | undefined;
	private undecided: number[] = [];
	private seenNonAscii = false;

	decode(data: Buffer): string {
		if (this.decoder) return this.decoder.decode(data, { stream: true });

		let output = "";
		let index = 0;
		if (!this.seenNonAscii) {
			while (index < data.length && data[index] < 0x80) {
				output += String.fromCharCode(data[index]);
				index += 1;
			}
			if (index < data.length) this.seenNonAscii = true;
		}
		if (!this.seenNonAscii) return output;

		for (const byte of data.subarray(index)) this.undecided.push(byte);
		const status = utf8BufferStatus(this.undecided);
		if (status === "invalid" || this.undecided.length >= ENCODING_SAMPLE_BYTES) {
			output += this.selectDecoder(status === "invalid" ? "gb18030" : "utf-8");
		}
		return output;
	}

	/** Locks the current sample at an ownership boundary so already-read bytes are not lost. */
	flushUndecidedForBoundary(): string {
		if (this.decoder || this.undecided.length === 0) return "";
		const bytes = Uint8Array.from(this.undecided);
		try {
			new TextDecoder("utf-8", { fatal: true }).decode(bytes);
			return this.selectDecoder("utf-8");
		} catch {
			return this.selectDecoder("gb18030");
		}
	}

	end(): string {
		if (!this.decoder) {
			const bytes = Uint8Array.from(this.undecided);
			this.undecided = [];
			if (bytes.length === 0) return "";
			try {
				return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
			} catch {
				return new TextDecoder("gb18030").decode(bytes);
			}
		}
		return this.decoder.decode();
	}

	private selectDecoder(encoding: "utf-8" | "gb18030"): string {
		this.decoder = new TextDecoder(encoding);
		const bytes = Uint8Array.from(this.undecided);
		this.undecided = [];
		return this.decoder.decode(bytes, { stream: true });
	}
}

function utf8BufferStatus(bytes: readonly number[]): "valid" | "invalid" | "incomplete" {
	let index = 0;
	while (index < bytes.length) {
		const firstByte = bytes[index];
		if (firstByte < 0x80) {
			index += 1;
			continue;
		}
		const sequenceLength = utf8SequenceLength(firstByte);
		if (sequenceLength === 0) return "invalid";
		if (index + sequenceLength > bytes.length) return "incomplete";
		const [firstMinimum, firstMaximum] = utf8FirstContinuationRange(firstByte);
		for (let offset = 1; offset < sequenceLength; offset += 1) {
			const continuation = bytes[index + offset];
			const minimum = offset === 1 ? firstMinimum : 0x80;
			const maximum = offset === 1 ? firstMaximum : 0xbf;
			if (continuation < minimum || continuation > maximum) return "invalid";
		}
		index += sequenceLength;
	}
	return "valid";
}

function utf8SequenceLength(firstByte: number): number {
	if (firstByte >= 0xc2 && firstByte <= 0xdf) return 2;
	if (firstByte >= 0xe0 && firstByte <= 0xef) return 3;
	if (firstByte >= 0xf0 && firstByte <= 0xf4) return 4;
	return 0;
}

function utf8FirstContinuationRange(firstByte: number): readonly [number, number] {
	if (firstByte === 0xe0) return [0xa0, 0xbf];
	if (firstByte === 0xed) return [0x80, 0x9f];
	if (firstByte === 0xf0) return [0x90, 0xbf];
	if (firstByte === 0xf4) return [0x80, 0x8f];
	return [0x80, 0xbf];
}
