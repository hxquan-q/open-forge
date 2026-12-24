// Copyright The Open Forge contributors.
export const computerStatusChannels = {
	state: "computer-status:state",
	stop: "computer-status:stop",
	returnToChat: "computer-status:return-to-chat",
	cycleAnchor: "computer-status:cycle-anchor",
} as const;

/** Corner anchors for the status window; absolute coordinates are never persisted. */
export const COMPUTER_STATUS_ANCHORS = ["top-left", "top-right", "bottom-right", "bottom-left"] as const;
export type ComputerStatusAnchor = (typeof COMPUTER_STATUS_ANCHORS)[number];
export const DEFAULT_COMPUTER_STATUS_ANCHOR: ComputerStatusAnchor = "top-right";

export interface ComputerStatusView {
	readonly version: number;
	readonly label: string;
	readonly stopLabel: string;
	readonly canStop: boolean;
	readonly returnLabel?: string;
	readonly anchor: ComputerStatusAnchor;
	readonly dockLabel: string;
	readonly cycleAnchorLabel: string;
	readonly dragLabel: string;
}
