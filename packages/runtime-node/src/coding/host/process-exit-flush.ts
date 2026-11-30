// Modified by The Open Forge contributors.

const EXIT_FLUSH_GRACE_MS = 1_000;

/**
 * Run the bounded exit fallback after one check-phase yield.
 *
 * When a loaded worker blocks the event loop beyond the grace period, the expired
 * timer is observed in the timers phase before pending pipe data in the poll phase.
 * Deferring the fallback lets that already-ready stdout/stderr data (and `close`)
 * win the race, while inherited daemon pipes still hit the same bounded fallback.
 */
export function scheduleProcessExitFlushFallback(onFallback: () => void): NodeJS.Timeout {
	const handle = setTimeout(() => {
		setImmediate(onFallback);
	}, EXIT_FLUSH_GRACE_MS);
	handle.unref();
	return handle;
}
