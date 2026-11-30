// @vitest-environment jsdom
// Copyright The Open Forge contributors.
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BatchQueueStatusView, type BatchQueueStatusViewProps } from "./BatchQueueStatusView";

function props(overrides: Partial<BatchQueueStatusViewProps> = {}): BatchQueueStatusViewProps {
	return {
		completed: 0,
		failed: 1,
		filteredTasks: [
			{
				id: "failed",
				name: "Failed task",
				status: "failed",
				statusLabel: "Failed",
				timeLabel: null,
				error: "boom",
				truncatedError: "boom",
				hasSessionPath: false,
				isQueued: false,
			},
		],
		isBatchActive: false,
		labels: {
			progressTitle: "Progress",
			progressFraction: "0/1 done",
			running: "Running",
			completed: "Done",
			failed: "Failed",
			neverExecuted: "Not run",
			stop: "Stop",
			start: "Start",
			reset: "Reset",
			queueTitle: "Queue",
			matchCount: "1/1 matched",
			searchPlaceholder: "Search",
			clearSearch: "Clear",
			noMatch: "No match",
			noTasks: "No tasks",
			goToSession: "Open",
			cancelQueued: "Cancel",
			run: "Run",
			retry: "Retry",
			rerun: "Rerun",
		},
		neverExecuted: 0,
		paused: 0,
		onBatchReset: vi.fn(),
		onBatchStart: vi.fn(),
		onBatchStop: vi.fn(),
		onCancelQueued: vi.fn(),
		onClearSearch: vi.fn(),
		onGoToSession: vi.fn(),
		onRetry: vi.fn(),
		onRun: vi.fn(),
		onSearchChange: vi.fn(),
		progress: 0,
		running: 0,
		searchQuery: "x",
		total: 1,
		...overrides,
	};
}

describe("BatchQueueStatusView", () => {
	it("exposes an accessible name for clearing search", () => {
		render(<BatchQueueStatusView {...props()} />);
		expect(screen.getByRole("button", { name: "Clear" })).toBeTruthy();
	});

	it("uses semantic destructive and amber tokens for failed and queued states", () => {
		const queued = {
			id: "queued",
			name: "Queued task",
			status: "pending" as const,
			statusLabel: "Waiting",
			timeLabel: null,
			error: null,
			truncatedError: null,
			hasSessionPath: false,
			isQueued: true,
		};
		const { container } = render(<BatchQueueStatusView {...props({ filteredTasks: [props().filteredTasks[0], queued] })} />);
		expect(container.querySelector(".bg-destructive")).toBeTruthy();
		expect(container.querySelector(".bg-amber-500")).toBeTruthy();
		expect(container.querySelector(".bg-red-500,.bg-yellow-500,.text-red-400")).toBeNull();
	});
	it("defaults an omitted paused count when enabling start", () => {
		const viewProps = props({ neverExecuted: 1, labels: { ...props().labels, start: "Start queue" } });
		delete viewProps.paused;

		render(<BatchQueueStatusView {...viewProps} />);

		expect((screen.getByRole("button", { name: "Start queue" }) as HTMLButtonElement).disabled).toBe(false);
	});

});
