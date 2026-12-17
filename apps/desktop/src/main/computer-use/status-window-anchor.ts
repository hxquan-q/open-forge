// Copyright The Open Forge contributors.
import type { Rectangle } from "electron";
import {
	COMPUTER_STATUS_ANCHORS,
	type ComputerStatusAnchor,
	DEFAULT_COMPUTER_STATUS_ANCHOR,
} from "../../shared/computer-use-status.js";

export const STATUS_WINDOW_WIDTH = 480;
export const STATUS_WINDOW_HEIGHT = 72;
export const STATUS_WINDOW_INSET = 12;
export const DEFAULT_STATUS_WINDOW_ANCHOR: ComputerStatusAnchor = DEFAULT_COMPUTER_STATUS_ANCHOR;

export type StatusWindowAnchor = ComputerStatusAnchor;

export function isStatusWindowAnchor(value: unknown): value is StatusWindowAnchor {
	return typeof value === "string" && (COMPUTER_STATUS_ANCHORS as readonly string[]).includes(value);
}

/** Clockwise cycling order for the dock-position button: top-right → bottom-right → bottom-left → top-left → top-right. */
export function nextStatusWindowAnchor(anchor: StatusWindowAnchor): StatusWindowAnchor {
	const index = COMPUTER_STATUS_ANCHORS.indexOf(anchor);
	return COMPUTER_STATUS_ANCHORS[(index + 1) % COMPUTER_STATUS_ANCHORS.length]!;
}

/** Top-left position of the status window for an anchor inside a display work area. */
export function statusWindowBoundsForAnchor(
	workArea: Pick<Rectangle, "x" | "y" | "width" | "height">,
	anchor: StatusWindowAnchor,
): { x: number; y: number } {
	const left = workArea.x + STATUS_WINDOW_INSET;
	const top = workArea.y + STATUS_WINDOW_INSET;
	const right = workArea.x + workArea.width - STATUS_WINDOW_WIDTH - STATUS_WINDOW_INSET;
	const bottom = workArea.y + workArea.height - STATUS_WINDOW_HEIGHT - STATUS_WINDOW_INSET;
	switch (anchor) {
		case "top-left":
			return { x: left, y: top };
		case "top-right":
			return { x: right, y: top };
		case "bottom-right":
			return { x: right, y: bottom };
		case "bottom-left":
			return { x: left, y: bottom };
	}
}

/** Snap the dropped window to the corner whose anchored position is nearest to the window's current center. */
export function snapStatusWindowAnchor(bounds: Rectangle, workArea: Rectangle): StatusWindowAnchor {
	const centerX = bounds.x + bounds.width / 2;
	const centerY = bounds.y + bounds.height / 2;
	let nearest: StatusWindowAnchor = DEFAULT_COMPUTER_STATUS_ANCHOR;
	let nearestDistance = Number.POSITIVE_INFINITY;
	for (const anchor of COMPUTER_STATUS_ANCHORS) {
		const target = statusWindowBoundsForAnchor(workArea, anchor);
		const dx = target.x + STATUS_WINDOW_WIDTH / 2 - centerX;
		const dy = target.y + STATUS_WINDOW_HEIGHT / 2 - centerY;
		const distance = dx * dx + dy * dy;
		if (distance < nearestDistance) {
			nearest = anchor;
			nearestDistance = distance;
		}
	}
	return nearest;
}

const ANCHOR_KEY_LEAVES = {
	"top-left": "topLeft",
	"top-right": "topRight",
	"bottom-right": "bottomRight",
	"bottom-left": "bottomLeft",
} as const satisfies Record<StatusWindowAnchor, string>;

export type StatusWindowAnchorKey = (typeof ANCHOR_KEY_LEAVES)[StatusWindowAnchor];

/** Static i18n key leaf for an anchor; position names live in the locale catalogs, not here. */
export function statusWindowAnchorKey(anchor: StatusWindowAnchor): StatusWindowAnchorKey {
	return ANCHOR_KEY_LEAVES[anchor];
}
