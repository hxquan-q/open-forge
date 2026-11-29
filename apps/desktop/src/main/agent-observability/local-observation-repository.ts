// Modified by The Open Forge contributors.
import { readFile, stat } from "node:fs/promises";
import { parseRuntimeTraceRecord, type RuntimeTraceRecord, traceObject } from "@vetta/runtime-telemetry";
import { atomicWriteJSONAsync } from "@vetta/toolkit/atomic-write";
import type { AgentObservationHealth, AgentObservationPage } from "./contracts.js";
import { parseAgentObservationQuery } from "./observation-query.js";
import { correlateAgentTraces } from "./trace-correlation.js";

interface OldestRecordCandidate {
	readonly id: string;
	readonly startedAt: number;
	readonly generation: number;
}

export interface LocalAgentObservationRepositoryOptions {
	readonly path: string;
	readonly now?: () => number;
	readonly maxRecords?: number;
	readonly retentionMs?: number;
	readonly maxBytes?: number;
	readonly write?: (path: string, value: unknown) => Promise<void>;
	readonly onIssue?: (code: NonNullable<AgentObservationHealth["issue"]>) => void;
}

/** Single owner of a bounded, atomically checkpointed diagnostic file. No execution awaits disk writes. */
export class LocalAgentObservationRepository {
	private readonly records = new Map<string, RuntimeTraceRecord>();
	// The append hot path keeps a lazy min-heap of oldest candidates; generations invalidate
	// stale entries after same-id replacement, avoiding a full sort for every capacity eviction.
	private readonly recordGenerations = new Map<string, number>();
	private nextRecordGeneration = 1;
	private oldestCandidates: OldestRecordCandidate[] = [];
	private readonly now: () => number;
	private readonly maxRecords: number;
	private readonly retentionMs: number;
	private readonly maxBytes: number;
	private timer?: ReturnType<typeof setTimeout>;
	private loaded = false;
	private dirty = false;
	private dropped = 0;
	private issue: AgentObservationHealth["issue"] = null;
	private tail: Promise<void> = Promise.resolve();
	constructor(private readonly options: LocalAgentObservationRepositoryOptions) {
		this.now = options.now ?? Date.now;
		this.maxRecords = options.maxRecords ?? 5000;
		this.retentionMs = options.retentionMs ?? 7 * 24 * 60 * 60 * 1000;
		this.maxBytes = options.maxBytes ?? 16 * 1024 * 1024;
	}
	append(record: RuntimeTraceRecord): void {
		const safe = parseRuntimeTraceRecord(record);
		if (!safe) {
			this.reportIssue("TRACE_FORMAT_INVALID");
			return;
		}
		this.setRecord(safe);
		this.dirty = true;
		// Retention is checkpoint/query-bound; append only enforces hard capacity.
		this.pruneCapacity();
		if (!this.timer) {
			this.timer = setTimeout(() => {
				this.timer = undefined;
				void this.flush();
			}, 500);
			this.timer.unref();
		}
	}
	reportIssue(code: NonNullable<AgentObservationHealth["issue"]>): void {
		const previous = this.issue;
		this.issue = code;
		if (code === "TRACE_CAPACITY") this.dropped++;
		if (previous !== code)
			try {
				this.options.onIssue?.(code);
			} catch {
				/* Logging is best effort. */
			}
	}
	flush(): Promise<void> {
		if (this.timer) {
			clearTimeout(this.timer);
			this.timer = undefined;
		}
		const task = this.tail.then(() => this.checkpoint());
		this.tail = task.catch(() => this.reportIssue("TRACE_STORAGE_FAILED"));
		return this.tail;
	}
	async query(input: unknown): Promise<AgentObservationPage> {
		const query = parseAgentObservationQuery(input);
		await this.flush();
		this.prune();
		const records = correlateAgentTraces([...this.records.values()])
			.filter(
				(record) =>
					record.context.sessionId === query.sessionId &&
					(!query.turnId || record.context.turnId === query.turnId) &&
					(!query.traceId || record.traceId === query.traceId) &&
					(!query.errorsOnly || record.state === "error" || record.state === "interrupted"),
			)
			.sort(newestFirst)
			.filter((record) => !query.cursor || beforeCursor(record, query.cursor));
		const page = records.slice(0, query.limit ?? 100);
		const last = page.at(-1);
		return {
			records: page,
			nextCursor: records.length > page.length && last ? `${last.startedAt}:${last.id}` : null,
			health: { records: this.records.size, dropped: this.dropped, issue: this.issue },
		};
	}
	private async checkpoint(): Promise<void> {
		if (!this.loaded && !(await this.load())) return;
		this.prune();
		if (!this.dirty) return;
		let document = this.document();
		while (Buffer.byteLength(JSON.stringify(document, null, 2), "utf8") > this.maxBytes && this.records.size > 0) {
			const dropCount = this.records.size - Math.max(0, Math.floor(this.records.size * 0.8));
			for (let index = 0; index < dropCount; index++) {
				if (!this.evictOldest()) break;
				this.dropped++;
			}
			document = this.document();
		}
		this.dirty = false;
		try {
			await (this.options.write ?? atomicWriteJSONAsync)(this.options.path, document);
			if (this.issue === "TRACE_STORAGE_FAILED") this.issue = null;
		} catch {
			this.dirty = true;
			this.reportIssue("TRACE_STORAGE_FAILED");
		}
	}
	private async load(): Promise<boolean> {
		try {
			const info = await stat(this.options.path);
			if (info.size > this.maxBytes) {
				this.reportIssue("TRACE_FORMAT_INVALID");
				return false;
			}
			const text = await readFile(this.options.path, "utf8");
			if (Buffer.byteLength(text, "utf8") > this.maxBytes) {
				this.reportIssue("TRACE_FORMAT_INVALID");
				return false;
			}
			let value: unknown;
			try {
				value = JSON.parse(text);
			} catch {
				this.reportIssue("TRACE_FORMAT_INVALID");
				return false;
			}
			const document = traceObject(value);
			if (
				!document ||
				document.schemaVersion !== 1 ||
				!Array.isArray(document.records) ||
				document.records.length > this.maxRecords
			) {
				this.reportIssue("TRACE_FORMAT_INVALID");
				return false;
			}
			const parsed = document.records.map(parseRuntimeTraceRecord);
			if (parsed.some((record) => !record) || new Set(parsed.map((record) => record?.id)).size !== parsed.length) {
				this.reportIssue("TRACE_FORMAT_INVALID");
				return false;
			}
			for (const record of parsed)
				if (record && !this.records.has(record.id)) {
					this.setRecord(record.state === "running" ? { ...record, state: "interrupted" } : record);
					if (record.state === "running") this.dirty = true;
				}
			if (typeof document.dropped === "number" && Number.isSafeInteger(document.dropped) && document.dropped >= 0)
				this.dropped += document.dropped;
			this.loaded = true;
			if (this.issue === "TRACE_STORAGE_FAILED" || this.issue === "TRACE_FORMAT_INVALID") this.issue = null;
			return true;
		} catch (error) {
			if (traceObject(error)?.code === "ENOENT") {
				this.loaded = true;
				return true;
			}
			this.reportIssue("TRACE_STORAGE_FAILED");
			return false;
		}
	}
	private document() {
		return { schemaVersion: 1, records: [...this.records.values()], dropped: this.dropped };
	}
	private prune(): void {
		for (const record of this.records.values())
			if (record.startedAt < this.now() - this.retentionMs) {
				this.records.delete(record.id);
				this.recordGenerations.delete(record.id);
				this.dirty = true;
			}
		this.pruneCapacity();
	}
	private pruneCapacity(): void {
		while (this.records.size > this.maxRecords) {
			const removed = this.evictOldest();
			if (!removed) return;
			if (removed.startedAt >= this.now() - this.retentionMs) this.dropped++;
			this.dirty = true;
		}
	}
	private setRecord(record: RuntimeTraceRecord): void {
		this.records.set(record.id, record);
		const generation = this.nextRecordGeneration++;
		this.recordGenerations.set(record.id, generation);
		this.heapPush({ id: record.id, startedAt: record.startedAt, generation });
		if (this.oldestCandidates.length > this.records.size * 2 + 32) this.rebuildOldestCandidates();
	}
	private evictOldest(): RuntimeTraceRecord | undefined {
		while (this.oldestCandidates.length > 0) {
			const candidate = this.heapPop();
			if (!candidate) return undefined;
			const current = this.records.get(candidate.id);
			if (
				!current ||
				current.startedAt !== candidate.startedAt ||
				this.recordGenerations.get(candidate.id) !== candidate.generation
			)
				continue;
			this.records.delete(candidate.id);
			this.recordGenerations.delete(candidate.id);
			return current;
		}
		return undefined;
	}
	private rebuildOldestCandidates(): void {
		this.oldestCandidates = [];
		for (const record of this.records.values()) {
			const generation = this.recordGenerations.get(record.id);
			if (generation !== undefined) this.heapPush({ id: record.id, startedAt: record.startedAt, generation });
		}
	}
	private heapPush(candidate: OldestRecordCandidate): void {
		this.oldestCandidates.push(candidate);
		let index = this.oldestCandidates.length - 1;
		while (index > 0) {
			const parent = (index - 1) >> 1;
			if (compareOldestCandidate(this.oldestCandidates[parent], this.oldestCandidates[index]) <= 0) return;
			[this.oldestCandidates[parent], this.oldestCandidates[index]] = [
				this.oldestCandidates[index],
				this.oldestCandidates[parent],
			];
			index = parent;
		}
	}
	private heapPop(): OldestRecordCandidate | undefined {
		const first = this.oldestCandidates[0];
		const last = this.oldestCandidates.pop();
		if (first === undefined) return undefined;
		if (this.oldestCandidates.length > 0 && last !== undefined) {
			this.oldestCandidates[0] = last;
			let index = 0;
			for (;;) {
				const left = index * 2 + 1;
				const right = left + 1;
				let smallest = index;
				if (
					left < this.oldestCandidates.length &&
					compareOldestCandidate(this.oldestCandidates[left], this.oldestCandidates[smallest]) < 0
				)
					smallest = left;
				if (
					right < this.oldestCandidates.length &&
					compareOldestCandidate(this.oldestCandidates[right], this.oldestCandidates[smallest]) < 0
				)
					smallest = right;
				if (smallest === index) break;
				[this.oldestCandidates[index], this.oldestCandidates[smallest]] = [
					this.oldestCandidates[smallest],
					this.oldestCandidates[index],
				];
				index = smallest;
			}
		}
		return first;
	}
}
function compareOldestCandidate(left: OldestRecordCandidate, right: OldestRecordCandidate): number {
	return left.startedAt - right.startedAt || left.id.localeCompare(right.id);
}
function newestFirst(left: RuntimeTraceRecord, right: RuntimeTraceRecord): number {
	return right.startedAt - left.startedAt || right.id.localeCompare(left.id);
}
function beforeCursor(record: RuntimeTraceRecord, cursor: string): boolean {
	const separator = cursor.indexOf(":");
	const timestamp = Number(cursor.slice(0, separator));
	return (
		record.startedAt < timestamp ||
		(record.startedAt === timestamp && record.id.localeCompare(cursor.slice(separator + 1)) < 0)
	);
}
