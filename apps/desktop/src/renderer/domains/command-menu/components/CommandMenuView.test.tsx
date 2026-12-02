// Modified by The Open Forge contributors.
// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type {
	CommandMenuGroupView,
	CommandMenuItemView,
	CommandMenuViewProps,
} from "@vetta-org/theme-ui/overlays";
import { CommandMenuView } from "@vetta-org/theme-ui/overlays";
import { describe, expect, it, vi } from "vitest";

// 若有人把选中底改回 motion.span/layoutId，探针会把 data-motion-span-probe 带进 DOM；
// 当前合同要求当前行直接画普通 span，测试因此能抓住“滑动回归”，不只断言标记归属。
vi.mock("motion/react", async () => {
	const actual = await vi.importActual<typeof import("motion/react")>("motion/react");
	const MotionSpan = actual.motion.span;
	const probe = (props: Parameters<typeof MotionSpan>[0]) => (
		<MotionSpan {...props} data-motion-span-probe="true" />
	);
	const motion = new Proxy(actual.motion, {
		get(target, property, receiver) {
			if (property === "span") return probe;
			return Reflect.get(target, property, receiver);
		},
	});
	return { ...actual, motion };
});

const labels = {
	placeholder: "Search projects, sessions, settings…",
	empty: "No results",
	emptyHint: "Try a different keyword",
	loading: "Searching sessions",
	title: "Command Menu",
	actionsLabel: "Actions",
	newSession: "New session",
	markAllRead: "Mark all read",
	hintSelect: "↵ Open",
	hintClose: "esc Close",
};

function item(overrides: Partial<CommandMenuItemView> = {}): CommandMenuItemView {
	return {
		id: "project:demo",
		title: "demo",
		titleHighlights: [],
		icon: "icon-[solar--folder-linear]",
		...overrides,
	};
}

function props(overrides: Partial<CommandMenuViewProps> = {}): CommandMenuViewProps {
	return {
		open: true,
		query: "",
		groups: [],
		selectedId: null,
		labels,
		onQueryChange: vi.fn(),
		onHoverItem: vi.fn(),
		onActivateItem: vi.fn(),
		onClose: vi.fn(),
		...overrides,
	};
}

function group(overrides: Partial<CommandMenuGroupView> = {}): CommandMenuGroupView {
	return { key: "projects", label: "Projects", items: [item()], ...overrides };
}

describe("CommandMenuView", () => {
	it("renders nothing while closed and mounts the dialog once opened", () => {
		const { rerender } = render(<CommandMenuView {...props({ open: false })} />);
		expect(screen.queryByRole("dialog")).toBeNull();

		rerender(<CommandMenuView {...props({ open: true })} />);
		expect(screen.getByRole("dialog", { name: "Command Menu" })).toBeTruthy();
	});

	it("keeps the fixed group order regardless of how many results each group has", () => {
		const groups = [
			group({ key: "projects", label: "Projects", items: [item({ id: "p1", title: "alpha" })] }),
			group({
				key: "sessions",
				label: "Sessions",
				items: [
					item({ id: "s1", title: "beta" }),
					item({ id: "s2", title: "gamma" }),
					item({ id: "s3", title: "delta" }),
				],
			}),
			group({ key: "settings", label: "Settings", items: [item({ id: "st1", title: "Language" })] }),
		];
		render(<CommandMenuView {...props({ groups })} />);

		const rendered = within(screen.getByRole("listbox"))
			.getAllByRole("group")
			.map((node) => node.getAttribute("aria-label"));
		expect(rendered).toEqual(["Projects", "Sessions", "Settings"]);
	});

	it("hides empty groups but keeps a loading group visible with a skeleton placeholder", () => {
		const groups = [
			group({ key: "projects", label: "Projects", items: [] }),
			group({ key: "sessions", label: "Sessions", items: [], loading: true }),
		];
		render(<CommandMenuView {...props({ groups, query: "abc" })} />);

		expect(screen.queryByRole("group", { name: "Projects" })).toBeNull();
		const sessions = screen.getByRole("group", { name: "Sessions" });
		expect(within(sessions).getByLabelText("Searching sessions")).toBeTruthy();
		// 骨架在场时不算“无结果”，否则会在异步结果到达前闪一次空态。
		expect(screen.queryByText("No results")).toBeNull();
	});

	it("shows the empty state only when nothing is pending", () => {
		render(<CommandMenuView {...props({ query: "zzz", groups: [] })} />);
		expect(screen.getByText("No results")).toBeTruthy();
		expect(screen.getByText("Try a different keyword")).toBeTruthy();
	});

	it("renders the per-group overflow label when results are capped", () => {
		const groups = [group({ overflowLabel: "12 more" })];
		render(<CommandMenuView {...props({ groups })} />);
		expect(screen.getByText("12 more")).toBeTruthy();
	});

	it("marks the selected row and links it to the input for assistive tech", () => {
		const groups = [
			group({ items: [item({ id: "p1", title: "alpha" }), item({ id: "p2", title: "beta" })] }),
		];
		const { baseElement: container, rerender } = render(<CommandMenuView {...props({ groups, selectedId: "p2" })} />);

		const options = screen.getAllByRole("option");
		expect(options.map((node) => node.getAttribute("aria-selected"))).toEqual(["false", "true"]);
		expect(options.map((node) => node.tabIndex)).toEqual([-1, -1]);
		expect(screen.getByRole("combobox").getAttribute("aria-activedescendant")).toBe("command-menu-item-p2");
		expect(options[1].querySelector("[data-slot='command-menu-active-marker']")).toBeTruthy();
		expect(container.querySelectorAll("[data-slot='command-menu-active-marker']")).toHaveLength(1);
		expect(container.querySelector("[data-motion-span-probe]")).toBeNull();

		// 换行即换：选中底色只随当前行重绘，不存在独立于行的滑动指示条。
		rerender(<CommandMenuView {...props({ groups, selectedId: "p1" })} />);
		const movedOptions = screen.getAllByRole("option");
		expect(movedOptions[0].querySelector("[data-slot='command-menu-active-marker']")).toBeTruthy();
		expect(movedOptions[1].querySelector("[data-slot='command-menu-active-marker']")).toBeNull();
	});

	it("renders unavailable rows as disabled with their reason instead of dropping them", async () => {
		const onActivateItem = vi.fn();
		const groups = [
			group({
				items: [item({ id: "s1", title: "locked", disabled: true, disabledReason: "No access" })],
			}),
		];
		render(<CommandMenuView {...props({ groups, onActivateItem })} />);

		const option = screen.getByRole("option", { name: /locked/ });
		expect(option.getAttribute("aria-disabled")).toBe("true");
		expect(option.getAttribute("title")).toBe("No access");
		await userEvent.click(option);
		expect(onActivateItem).not.toHaveBeenCalled();
	});

	it("splits the title into highlighted and plain segments from the given ranges", () => {
		const groups = [
			group({
				items: [
					item({ id: "p1", title: "openvetta", titleHighlights: [{ start: 4, end: 9 }] }),
				],
			}),
		];
		const { baseElement: container } = render(<CommandMenuView {...props({ groups })} />);

		const hits = Array.from(container.querySelectorAll(".text-primary")).map((node) => node.textContent);
		expect(hits).toContain("vetta");
		// 拆成多个 span 后可访问名会被插入空格，故按原始文本断言拼接无损。
		expect(screen.getByRole("option").textContent).toBe("openvetta");
	});

	it("lets a long subtitle give way instead of squeezing the title", () => {
		const groups = [
			group({
				items: [
					item({
						id: "a1",
						title: "open-forge-testing",
						subtitle: "为 Open Forge 的功能变更、Bug 修复、重构、公共合同和 UI 交互设计、编写或审查测试",
					}),
				],
			}),
		];
		const { baseElement: container } = render(<CommandMenuView {...props({ groups })} />);

		const [title, subtitle] = Array.from(container.querySelectorAll("[role='option'] > span > span"));
		// 标题不收缩、只受上限约束；副标题吃掉剩余宽度并自己截断。
		expect(title.className).toContain("shrink-0");
		expect(title.className).toContain("max-w-[60%]");
		expect(subtitle.className).toContain("flex-1");
		expect(subtitle.className).toContain("min-w-0");
	});

	it("activates a row on click and reports hover for selection follow", async () => {
		const onActivateItem = vi.fn();
		const onHoverItem = vi.fn();
		const groups = [group({ items: [item({ id: "p1", title: "alpha" })] })];
		render(<CommandMenuView {...props({ groups, onActivateItem, onHoverItem })} />);

		await userEvent.click(screen.getByRole("option", { name: /alpha/ }));
		expect(onActivateItem).toHaveBeenCalledWith("p1");
		expect(onHoverItem).toHaveBeenCalledWith("p1");
	});

	it("closes when the backdrop is pressed but not when the panel itself is", async () => {
		const onClose = vi.fn();
		const groups = [group()];
		render(<CommandMenuView {...props({ groups, onClose })} />);

		await userEvent.click(screen.getByRole("dialog"));
		expect(onClose).not.toHaveBeenCalled();

		const backdrop = screen.getByRole("dialog").parentElement as HTMLElement;
		await userEvent.click(backdrop);
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("reports typing through onQueryChange without owning the value", async () => {
		const onQueryChange = vi.fn();
		render(<CommandMenuView {...props({ onQueryChange })} />);

		await userEvent.type(screen.getByRole("combobox"), "g");
		expect(onQueryChange).toHaveBeenCalledWith("g");
		expect(screen.getByRole("combobox").getAttribute("value")).toBe("");
	});

	it("shows the toggle shortcut and keycap hints, and marks in-progress sessions", () => {
		const groups = [
			group({
				key: "sessions",
				label: "Sessions",
				items: [
					item({ id: "s1", title: "running", status: "running" }),
					item({ id: "s2", title: "unread", status: "unread" }),
				],
			}),
		];
		const { baseElement: container } = render(
			<CommandMenuView {...props({ groups, toggleShortcut: "mod+t" })} />,
		);

		// 头部输入框右侧展示唤起快捷键（kbd 文本由平台决定），列表行尾展示「打开/关闭」键帽。
		const dialog = screen.getByRole("dialog");
		expect(within(dialog).getByText("↵ Open")).toBeTruthy();
		expect(within(dialog).getByText("esc Close")).toBeTruthy();
		// 未读会话行带 data-session-unread 标记，供 Dock 注意力角标之外的面板内提示。
		expect(container.querySelector("[data-session-unread='true']")).toBeTruthy();
	});

	it("starts a new session from the floating bottom-left button", async () => {
		const onNewSession = vi.fn();
		render(
			<CommandMenuView
				{...props({ groups: [group()], onNewSession, newSessionShortcut: "mod+n" })}
			/>,
		);

		// 该按钮是 presentational 边界：点击 → 回调是它唯一的可观察契约。
		await userEvent.click(screen.getByRole("button", { name: "New session" }));
		expect(onNewSession).toHaveBeenCalledTimes(1);
	});

	it("offers mark-all-read next to new session only when the host passes a handler", async () => {
		const intents: string[] = [];
		const onMarkAllRead = () => intents.push("mark-all-read");
		const { rerender } = render(<CommandMenuView {...props({ onNewSession: vi.fn() })} />);
		expect(screen.queryByRole("button", { name: /Mark all read/ })).toBeNull();

		rerender(<CommandMenuView {...props({ onNewSession: vi.fn(), onMarkAllRead })} />);
		const markAllRead = screen.getByRole("button", { name: /Mark all read/ });
		await userEvent.click(markAllRead);
		expect(intents).toEqual(["mark-all-read"]);
	});
});
