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

/** Incremental command output decoder that preserves the foreground UTF-8/GB18030 fallback. */
export class StreamingCommandOutputDecoder {
	private decoder: TextDecoder | undefined;
	private pending: number[] = [];
	private expectedContinuationBytes = 0;
	private firstByteMinimum = 0x80;
	private firstByteMaximum = 0xbf;

	decode(data: Buffer): string {
		let output = "";
		let index = 0;
		while (index < data.length) {
			if (this.decoder) {
				output += this.decoder.decode(data.subarray(index), { stream: true });
				break;
			}
			const byte = data[index];
			if (this.expectedContinuationBytes === 0) {
				if (byte < 0x80) {
					output += String.fromCharCode(byte);
					index += 1;
					continue;
				}
				const sequenceLength = utf8SequenceLength(byte);
				if (sequenceLength === 0) {
					output += this.selectDecoder("gb18030", [byte]);
					index += 1;
					continue;
				}
				this.pending = [byte];
				this.expectedContinuationBytes = sequenceLength - 1;
				[this.firstByteMinimum, this.firstByteMaximum] = utf8FirstContinuationRange(byte);
				index += 1;
				continue;
			}

			const validContinuation =
				byte >= 0x80 &&
				byte <= 0xbf &&
				(this.pending.length > 1 || (byte >= this.firstByteMinimum && byte <= this.firstByteMaximum));
			this.pending.push(byte);
			index += 1;
			if (!validContinuation) {
				output += this.selectDecoder("gb18030", this.pending);
				continue;
			}
			this.expectedContinuationBytes -= 1;
			if (this.expectedContinuationBytes === 0) {
				output += this.selectDecoder("utf-8", this.pending);
			}
		}
		return output;
	}

	end(): string {
		const pending = this.pending;
		this.pending = [];
		this.expectedContinuationBytes = 0;
		if (!this.decoder) {
			if (pending.length === 0) return "";
			return new TextDecoder("gb18030").decode(Uint8Array.from(pending));
		}
		const decoder = this.decoder;
		return decoder.decode(Uint8Array.from(pending)) + decoder.decode();
	}

	private selectDecoder(encoding: "utf-8" | "gb18030", bytes: readonly number[]): string {
		this.decoder = new TextDecoder(encoding);
		this.pending = [];
		this.expectedContinuationBytes = 0;
		return this.decoder.decode(Uint8Array.from(bytes), { stream: true });
	}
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
