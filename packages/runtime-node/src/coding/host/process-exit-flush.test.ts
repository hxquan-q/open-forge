// Copyright The Open Forge contributors.
import { afterEach, describe, expect, it, vi } from "vitest";
import { scheduleProcessExitFlushFallback } from "./process-exit-flush.js";

describe("process exit flush fallback", () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it("yields to pending stdio between the expired timer and fallback settlement", () => {
		vi.useFakeTimers();
		const immediates: Array<() => void> = [];
		vi.stubGlobal("setImmediate", (callback: () => void) => {
			immediates.push(callback);
			return {} as NodeJS.Immediate;
		});
		let fallbackSettled = false;

		const handle = scheduleProcessExitFlushFallback(() => {
			fallbackSettled = true;
		});
		vi.advanceTimersByTime(999);
		expect(fallbackSettled).toBe(false);
		vi.advanceTimersByTime(1);

		expect(fallbackSettled).toBe(false);
		expect(immediates).toHaveLength(1);
		immediates[0]?.();
		expect(fallbackSettled).toBe(true);
		clearTimeout(handle);
	});
});
