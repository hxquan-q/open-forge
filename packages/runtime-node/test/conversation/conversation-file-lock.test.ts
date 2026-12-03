// Copyright The Open Forge contributors.
import { mkdtemp, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	acquireConversationFileLock,
	conversationFileLockRetryDelayMs,
} from "../../src/conversation/conversation-file-lock.js";

let dir: string;
let lockPath: string;

beforeEach(async () => {
	dir = await mkdtemp(join(tmpdir(), "of-lock-"));
	lockPath = join(dir, "s.conversation.jsonl.lock");
});

afterEach(async () => {
	await rm(dir, { recursive: true, force: true });
});

describe("conversationFileLockRetryDelayMs", () => {
	it("指数退避到上限封顶", () => {
		expect([0, 1, 2, 3, 4, 5, 10].map((attempt) => conversationFileLockRetryDelayMs(attempt, 10, 100))).toEqual([
			10, 20, 40, 80, 100, 100, 100,
		]);
	});
});

describe("acquireConversationFileLock", () => {
	it("获取/释放在无争用时正常往返，内容为 token+pid+时间", async () => {
		const release = await acquireConversationFileLock(lockPath, "s-1", { heartbeatMs: 60_000 });
		const content = await readFile(lockPath, "utf8");
		const [token, pid, acquiredAt] = content.split("\n");
		expect(token.length).toBeGreaterThan(0);
		expect(pid).toBe(String(process.pid));
		expect(Number.isNaN(Date.parse(acquiredAt))).toBe(false);
		await release();
		await expect(stat(lockPath)).rejects.toMatchObject({ code: "ENOENT" });
	});

	it("超时错误带新格式锁文件的持有者 pid 与时间", async () => {
		await writeFile(lockPath, `other-token\n4242\n2026-10-12T00:00:00.000Z`, "utf8");
		await expect(
			acquireConversationFileLock(lockPath, "s-2", { retryCount: 2, retryDelayMs: 5, maxRetryDelayMs: 5 }),
		).rejects.toThrow(/Timed out acquiring conversation file lock: s-2 \(lock held by pid 4242/);
	});

	it("旧格式纯 token 锁文件超时降级为 another process", async () => {
		await writeFile(lockPath, "legacy-token", "utf8");
		await expect(
			acquireConversationFileLock(lockPath, "s-3", { retryCount: 2, retryDelayMs: 5, maxRetryDelayMs: 5 }),
		).rejects.toThrow(/lock held by another process/);
	});

	it("心跳刷新持锁文件 mtime", async () => {
		const release = await acquireConversationFileLock(lockPath, "s-4", { heartbeatMs: 10 });
		try {
			const initialMtimeMs = (await stat(lockPath)).mtimeMs;

			// 初始 mtime 来自创建锁文件；只有心跳再次 utimes 后才应看到它变大。
			// 这样不需要和心跳抢老去时间戳，也不把竞争者成败绑定到压缩调度窗口。
			await vi.waitFor(
				async () => {
					expect((await stat(lockPath)).mtimeMs).toBeGreaterThan(initialMtimeMs);
				},
				{ timeout: 5_000, interval: 10 },
			);
		} finally {
			await release();
		}
		await expect(stat(lockPath)).rejects.toMatchObject({ code: "ENOENT" });
	});

	it("mtime 超过 staleMs 的残留锁会被竞争者回收", async () => {
		await writeFile(lockPath, "stale-token\n999999\n2020-01-01T00:00:00.000Z", "utf8");
		const oldTime = new Date(Date.now() - 10_000);
		await utimes(lockPath, oldTime, oldTime);

		const release = await acquireConversationFileLock(lockPath, "s-stale", {
			retryCount: 3,
			retryDelayMs: 5,
			maxRetryDelayMs: 5,
			staleMs: 50,
			heartbeatMs: 60_000,
		});
		const content = await readFile(lockPath, "utf8");
		expect(content.split("\n")[0]).not.toBe("stale-token");
		await release();
	});

	it("竞争者超时后持有者仍正常释放自己的锁", async () => {
		const release = await acquireConversationFileLock(lockPath, "s-5", { heartbeatMs: 15 });
		await expect(
			acquireConversationFileLock(lockPath, "s-5", {
				retryCount: 2,
				retryDelayMs: 5,
				maxRetryDelayMs: 5,
				staleMs: 60_000,
			}),
		).rejects.toThrow(/Timed out/);
		await release();
		// 持有者释放后同一 sessionId 立即可再获取。
		const release2 = await acquireConversationFileLock(lockPath, "s-5", { retryCount: 3, retryDelayMs: 5 });
		await release2();
	});
});
