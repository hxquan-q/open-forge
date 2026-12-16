// Copyright The Open Forge contributors.
export const computerStatusChannels = {
	state: "computer-status:state",
	stop: "computer-status:stop",
} as const;

export interface ComputerStatusView {
	readonly version: number;
	readonly label: string;
	readonly stopLabel: string;
	readonly canStop: boolean;
}
