// Copyright The Open Forge contributors.
export const computerStatusChannels = {
	state: "computer-status:state",
	stop: "computer-status:stop",
	returnToChat: "computer-status:return-to-chat",
} as const;

export interface ComputerStatusView {
	readonly version: number;
	readonly label: string;
	readonly stopLabel: string;
	readonly canStop: boolean;
	readonly returnLabel?: string;
}
