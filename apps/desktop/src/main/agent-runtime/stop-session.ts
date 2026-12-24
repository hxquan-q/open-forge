// Copyright The Open Forge contributors.
import { getSharedRuntime } from "../runtime.js";
import { markSessionManualStop } from "./session-interrupt-watch-registry.js";
import { stopSessionBackgroundWork } from "./stop-session-work.js";

/** Shared by chat Stop and the computer-use takeover surface. */
export async function stopDesktopSession(sessionId: string): Promise<void> {
	markSessionManualStop(sessionId);
	const runtime = getSharedRuntime();
	await Promise.allSettled([runtime.abort(sessionId), stopSessionBackgroundWork(runtime, sessionId)]);
}
