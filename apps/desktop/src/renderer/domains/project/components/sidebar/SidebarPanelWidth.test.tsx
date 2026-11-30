// Copyright The Open Forge contributors.
// @vitest-environment jsdom
import { fireEvent, render } from "@testing-library/react";
import { SidebarPanel } from "@vetta-org/theme-ui/sidebar";
import { describe, expect, it } from "vitest";

/**
 * 拖宽度的性能合同：实时宽度只写面板这一个元素，不进 React、也不挂成 `:root` 上的自定义属性。
 *
 * 三条路在长会话页实测过（40 次改宽的总耗时）：每帧 setWidth → 整条侧边栏与当前页面重渲染；
 * 写 `:root` 自定义属性 → 2945ms（继承属性变化会让整篇文档样式失效重算）；写面板元素的
 * style.width → 622ms。所以模型走 setPanelRef 直接写，见 useSidebarModel 的 resize。
 */

function pointerEvent(type: string, clientX: number): MouseEvent {
	return new MouseEvent(type, { bubbles: true, cancelable: true, clientX });
}

function renderPanel(width: number, panelRef?: (element: HTMLDivElement | null) => void) {
	return (
		<SidebarPanel onResize={() => {}} onResizeEnd={() => {}} panelRef={panelRef} width={width}>
			<div>侧边栏内容</div>
		</SidebarPanel>
	);
}

describe("SidebarPanel 宽度", () => {
	it("把根节点交给 panelRef，宽度取 committed 值", () => {
		const seen: HTMLDivElement[] = [];
		const { container } = render(
			renderPanel(304, (node) => {
				if (node) seen.push(node);
			}),
		);
		expect(seen[0]).toBe(container.firstElementChild);
		expect(seen[0]?.style.width).toBe("304px");
	});

	it("双击拖拽手柄只触发 reset，不触发增量 resize", () => {
		let resets = 0;
		let resizes = 0;
		const { container } = render(
			<SidebarPanel
				onResize={() => {
					resizes += 1;
				}}
				onResizeEnd={() => {}}
				onResetWidth={() => {
					resets += 1;
				}}
				width={304}
			>
				<div>侧边栏内容</div>
			</SidebarPanel>,
		);
		const handle = container.querySelector('[data-resize-handle="right"]') as HTMLElement;
		for (let index = 0; index < 2; index += 1) {
			const downEvent = pointerEvent("pointerdown", 300);
			handle.dispatchEvent(downEvent);
			expect(downEvent.defaultPrevented).toBe(true);
			document.dispatchEvent(pointerEvent("pointermove", 301));
			expect(document.body.querySelector("[data-resize-overlay]")).toBeNull();
			document.dispatchEvent(pointerEvent("pointerup", 301));
		}
		fireEvent.doubleClick(handle);
		expect(resets).toBe(1);
		expect(resizes).toBe(0);
	});


	it("启用重置时缓慢越过阈值仍累计完整拖动位移", () => {
		let deltaTotal = 0;
		const { container } = render(
			<SidebarPanel
				onResize={(delta) => {
					deltaTotal += delta;
				}}
				onResizeEnd={() => {}}
				onResetWidth={() => {}}
				width={304}
			>
				<div>侧边栏内容</div>
			</SidebarPanel>,
		);
		const handle = container.querySelector('[data-resize-handle="right"]') as HTMLElement;
		handle.dispatchEvent(pointerEvent("pointerdown", 300));
		for (const clientX of [301, 302, 304, 310]) {
			document.dispatchEvent(pointerEvent("pointermove", clientX));
		}
		expect(document.body.querySelector("[data-resize-overlay]")).not.toBeNull();
		document.dispatchEvent(pointerEvent("pointerup", 310));
		expect(deltaTotal).toBe(10);
	});

	it("未启用重置时保留小幅拖拽", () => {
		let deltaTotal = 0;
		const { container } = render(
			<SidebarPanel
				onResize={(delta) => {
					deltaTotal += delta;
				}}
				onResizeEnd={() => {}}
				width={304}
			>
				<div>侧边栏内容</div>
			</SidebarPanel>,
		);
		const handle = container.querySelector('[data-resize-handle="right"]') as HTMLElement;
		handle.dispatchEvent(pointerEvent("pointerdown", 300));
		expect(document.body.querySelector("[data-resize-overlay]")).not.toBeNull();
		document.dispatchEvent(pointerEvent("pointermove", 301));
		document.dispatchEvent(pointerEvent("pointerup", 301));
		expect(deltaTotal).toBe(1);
	});

	it("committed 值不变时重渲染不覆盖拖拽期写进去的宽度", () => {
		// 引用要跨重渲染保持：ref 回调本身必须稳定，否则 React 会先解绑再绑。
		const seen: HTMLDivElement[] = [];
		const keep = (node: HTMLDivElement | null): void => {
			if (node) seen.push(node);
		};
		const { rerender } = render(renderPanel(304, keep));
		const panel = seen[0] as HTMLDivElement;

		// 模拟拖拽：只写 DOM，不碰 state。
		panel.style.width = "380px";
		rerender(renderPanel(304, keep));
		expect(panel.style.width).toBe("380px");

		// 松手提交：committed 值变了，React 才写回。
		rerender(renderPanel(360, keep));
		expect(panel.style.width).toBe("360px");
	});
});
