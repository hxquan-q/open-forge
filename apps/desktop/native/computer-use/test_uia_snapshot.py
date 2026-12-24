# Copyright The Open Forge contributors.
import re
import threading
import unittest
from dataclasses import replace
from types import SimpleNamespace

from executor import Executor
from test_executor import FakeWindows, NativeFixture, TARGET
from uia_snapshot import Element, MAX_LINES, MAX_NODES, UiSnapshots, WindowsUia
from windows import DesktopError


class Node:
    def __init__(self, uid, name, role="button", protected=False, children=()):
        self.data = Element((uid,), role, name, (1, 2, 30, 40), protected, True, False, False)
        self.children = list(children)
        self.parent = None
        for child in self.children:
            child.parent = self


def describe_element(data, desktop_icon_view=False):
    """Mirror WindowsUia.describe: the display-only name rule depends on the observation flag."""
    display_only = data.protected is None and desktop_icon_view and data.role == "list item"
    name = data.name if data.protected is False or display_only else ""
    return replace(data, name=name, name_display_only=display_only)


class FakeUia:
    def __init__(self, root):
        self.tree = root
        self.reads = 0
        self.actions = []
        self.supported = True
        self.uncertain = False
        self.closed = False
        self.described = []

    def root(self, hwnd):
        return self.tree

    def describe(self, node, check, desktop_icon_view=False):
        self.reads += 1
        check()
        self.described.append((node, desktop_icon_view))
        return describe_element(node.data, desktop_icon_view)

    def child(self, node):
        return next(iter(node.children), None)

    def sibling(self, node):
        if node.parent:
            siblings = node.parent.children
            index = siblings.index(node) + 1
            return siblings[index] if index < len(siblings) else None
        return None

    def parent(self, node):
        return node.parent

    def same(self, left, right):
        return left is right

    def prepare(self, node, value, check):
        if not self.supported:
            return None

        def perform():
            self.actions.append((node.data.name, value["action"], value.get("text", value.get("amount"))))
            if self.uncertain:
                raise OSError("provider disappeared after dispatch")
        return perform

    def close(self):
        self.closed = True


class UiaControl:
    """Fake uiautomation control exposing only the properties the native adapter may read."""

    def __init__(self, uid, name, control_type, password=None, children=()):
        self.uid = uid
        self._name = name
        self.ControlTypeName = control_type
        self.password = password
        self.children = list(children)
        self.parent = None
        self.name_reads = 0
        for child in self.children:
            child.parent = self

    @property
    def Name(self):
        self.name_reads += 1
        if self.password is True:
            raise AssertionError("Read Name from a password control")
        return self._name

    def GetPropertyValueEx(self, prop, ignore_default):
        if (prop, ignore_default) != (30019, True):
            raise AssertionError("Must only probe IsPassword")
        return self.password

    @property
    def BoundingRectangle(self):
        return SimpleNamespace(left=1, top=2, right=30, bottom=40)

    def GetRuntimeId(self):
        return (self.uid,)

    @property
    def IsEnabled(self):
        return True

    @property
    def IsOffscreen(self):
        return False

    @property
    def HasKeyboardFocus(self):
        return False

    @property
    def AutomationId(self):
        return ""

    def GetFirstChildControl(self):
        return next(iter(self.children), None)

    def GetNextSiblingControl(self):
        if self.parent is None:
            return None
        index = self.parent.children.index(self) + 1
        return self.parent.children[index] if index < len(self.parent.children) else None

    def GetParentControl(self):
        return self.parent


def control_adapter(root):
    adapter = WindowsUia.__new__(WindowsUia)
    adapter.auto = SimpleNamespace(ControlFromHandle=lambda _hwnd: root, ControlsAreSame=lambda left, right: left is right)
    adapter.role_name = lambda value: re.sub("(?<!^)(?=[A-Z])", " ", value.replace("Control", "")).lower()
    return adapter


class ShellTargetWindows(FakeWindows):
    def __init__(self, target):
        super().__init__()
        self.shell_target_value = target

    def shell_handle(self, surface):
        return int(self.shell_target_value["hwnd"]) if surface == self.shell_target_value.get("surface") else 0

    def shell_target(self, surface):
        if surface != self.shell_target_value.get("surface"):
            raise DesktopError("shell_surface_unavailable")
        return dict(self.shell_target_value)

    def validate_observation_target(self, target, require_foreground=False):
        if "surface" in target:
            if target != self.shell_target_value or self.shell_handle(target["surface"]) != int(target["hwnd"]):
                raise DesktopError("stale_reference")
            if require_foreground and self.foreground["hwnd"] != target["hwnd"]:
                raise DesktopError("stale_reference")
            return dict(target)
        return super().validate_observation_target(target, require_foreground)


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.windows, self.native = FakeWindows(), NativeFixture()
        self.button = Node(2, 'Apply\n[misleading]\u202e')
        self.editor = Node(3, "Text", "edit")
        self.scroll = Node(4, "Items", "list")
        secret = Node(5, "should not be read", "edit", protected=True, children=[Node(6, "children from protected control")])
        unknown = Node(7, "unknown field name", "edit", protected=None, children=[Node(8, "child value")])
        self.uia = FakeUia(Node(1, "Example", "window", children=[self.button, self.editor, self.scroll, secret, unknown]))
        self.engine = Executor(self.windows, self.native.input_factory, lambda: self.uia)
        self.cancelled = threading.Event()

    def run_action(self, action, **fields):
        return self.engine.run({"op": "execute", "input": {"action": action, **fields}}, self.cancelled)

    def snapshot(self, role, name, **fields):
        receipt = self.run_action("snapshot", **fields)
        revision = re.search(r"snapshotId=([a-f0-9]+)", receipt["text"]).group(1)
        element = re.search(rf'^\s*(\d+) {role} "{re.escape(name)}"', receipt["text"], re.M).group(1)
        return {"snapshotId": revision, "element": int(element)}, receipt["text"]

    def native_snapshot(self, root, windows, window=None):
        fields = {} if window is None else {"window": window}
        engine = Executor(windows, self.native.input_factory, lambda: control_adapter(root))
        return engine.run({"op": "execute", "input": {"action": "snapshot", **fields}}, threading.Event())["text"]

    def native_engine(self, root, windows, actions=None):
        adapter = control_adapter(root)
        if actions is not None:
            def prepare(control, value, check):
                check()
                return lambda: actions.append((control.Name, value["action"]))
            adapter.prepare = prepare
        return Executor(windows, self.native.input_factory, lambda: adapter)

    def native_action(self, engine, action, **fields):
        return engine.run({"op": "execute", "input": {"action": action, **fields}}, threading.Event())

    @staticmethod
    def shell_target(surface, hwnd, class_name):
        target = {**TARGET, "id": f"{surface}-target", "hwnd": hwnd, "className": class_name, "surface": surface, "title": surface}
        return target, ShellTargetWindows(target)

    def test_confirmed_desktop_list_item_shows_its_name_when_is_password_is_unavailable(self):
        for password in (None, object()):
            with self.subTest(password=password):
                _, windows = self.shell_target("desktop", "777", "SHELLDLL_DefView")
                item = UiaControl(2, "pwsl", "ListItemControl", password)
                root = UiaControl(1, "Desktop", "PaneControl", password, children=[item])
                text = self.native_snapshot(root, windows, "desktop")
                self.assertIn('list item "pwsl"', text)
                self.assertNotIn("Desktop", text)
                self.assertNotIn("[unnamed]", text)
                self.assertIsNone(re.search(r'^\s*\d+ list item "pwsl"', text, re.M))
                self.assertEqual(item.name_reads, 1)

    def test_confirmed_desktop_password_list_item_never_reads_or_shows_its_name(self):
        _, windows = self.shell_target("desktop", "777", "SHELLDLL_DefView")
        item = UiaControl(2, "pwsl-secret", "ListItemControl", True)
        root = UiaControl(1, "Desktop", "PaneControl", None, children=[item])
        text = self.native_snapshot(root, windows, "desktop")
        self.assertIn("list item [protected]", text)
        self.assertNotIn("pwsl-secret", text)
        self.assertEqual(item.name_reads, 0)

    def test_list_item_name_stays_hidden_outside_a_confirmed_desktop_icon_view(self):
        cases = (
            ("foreground", None, FakeWindows(), None),
            ("taskbar", "taskbar", self.shell_target("taskbar", "778", "Shell_TrayWnd")[1], "taskbar"),
            ("desktop-shell-fallback", "desktop", self.shell_target("desktop", "779", "Progman")[1], "desktop"),
        )
        for name, _, windows, window in cases:
            with self.subTest(target=name):
                item = UiaControl(2, "pwsl", "ListItemControl", None)
                root = UiaControl(1, "Example", "WindowControl", False, children=[item])
                text = self.native_snapshot(root, windows, window)
                self.assertIn('list item "" [unnamed]', text)
                self.assertNotIn("pwsl", text)
                self.assertEqual(item.name_reads, 0)

    def test_desktop_icon_click_from_vetta_foreground_is_not_rejected_as_stale(self):
        _, windows = self.shell_target("desktop", "777", "SHELLDLL_DefView")
        item = UiaControl(2, "pwsl", "ListItemControl", False)
        root = UiaControl(1, "Desktop", "PaneControl", False, children=[item])
        actions = []
        engine = self.native_engine(root, windows, actions)
        text = self.native_action(engine, "snapshot", window="desktop")["text"]
        revision = re.search(r"snapshotId=([a-f0-9]+)", text).group(1)
        element = int(re.search(r'^\s*(\d+) list item "pwsl"', text, re.M).group(1))
        self.assertEqual(windows.foreground["hwnd"], "123")  # Vetta is in front; the desktop child view is not foreground.
        result = self.native_action(engine, "click", snapshotId=revision, element=element)
        self.assertTrue(result["ok"], result)
        self.assertEqual(actions, [("pwsl", "click")])

    def test_desktop_icon_act_describes_with_the_same_display_only_flag_as_observe(self):
        target, windows = self.shell_target("desktop", "777", "SHELLDLL_DefView")
        icon = Node(2, "pwsl", "list item", protected=False)
        self.uia.tree = Node(1, "Desktop", "window", children=[icon])
        snapshotter = UiSnapshots(self.uia, windows)
        text = snapshotter.observe(target, self.cancelled)
        revision = re.search(r"snapshotId=([a-f0-9]+)", text).group(1)
        element = int(re.search(r'^\s*(\d+) list item "pwsl"', text, re.M).group(1))
        observed = [flag for node, flag in self.uia.described if node is icon]
        snapshotter.act(snapshotter.current, {"action": "click", "snapshotId": revision, "element": element}, self.cancelled)
        acted = [flag for node, flag in self.uia.described if node is icon][len(observed):]
        self.assertEqual(observed, [True])
        self.assertTrue(acted)
        self.assertEqual(set(acted), set(observed))

    def test_act_tolerates_focus_and_small_geometry_drift_but_not_large_movement(self):
        element, _ = self.snapshot("button", "Apply [misleading]")
        self.button.data = replace(self.button.data, focused=True, automation_id="drifted", rect=(2, 3, 31, 41))
        self.run_action("click", **element)
        self.assertEqual([call[1:] for call in self.uia.actions], [("click", None)])
        self.button.data = replace(self.button.data, rect=(10, 3, 31, 41))
        with self.assertRaisesRegex(DesktopError, "stale_reference"):
            self.run_action("click", **element)

    def test_physical_keyboard_input_does_not_retire_a_still_valid_uia_snapshot(self):
        element, text = self.snapshot("button", "Apply [misleading]")
        target = re.search(r"keyboardTarget=([a-f0-9]+)", text).group(1)
        self.run_action("press", target=target, keys="enter")
        self.run_action("click", **element)
        self.assertEqual([call[1:] for call in self.uia.actions], [("click", None)])

    def test_taskbar_click_only_allows_the_recognized_search_entry(self):
        target, windows = self.shell_target("taskbar", "778", "Shell_TrayWnd")
        search = Node(2, "Search", "button")
        search.data = replace(search.data, automation_id="SearchButton")
        other = Node(3, "Vetta", "button")
        self.uia.tree = Node(1, "Taskbar", "window", children=[search, other])
        snapshotter = UiSnapshots(self.uia, windows)
        text = snapshotter.observe(target, self.cancelled)
        revision = re.search(r"snapshotId=([a-f0-9]+)", text).group(1)
        search_element = int(re.search(r'^\s*(\d+) button "Search"', text, re.M).group(1))
        other_element = int(re.search(r'^\s*(\d+) button "Vetta"', text, re.M).group(1))
        with self.assertRaisesRegex(DesktopError, "uia_pattern_unavailable"):
            snapshotter.act(snapshotter.current, {"action": "click", "snapshotId": revision, "element": other_element}, self.cancelled)
        with self.assertRaisesRegex(DesktopError, "uia_pattern_unavailable"):
            snapshotter.act(snapshotter.current, {"action": "type", "snapshotId": revision, "element": search_element, "text": "x"}, self.cancelled)
        snapshotter.act(snapshotter.current, {"action": "click", "snapshotId": revision, "element": search_element}, self.cancelled)
        self.assertEqual([call[1:] for call in self.uia.actions], [("click", None)])

    def test_window_list_focus_snapshot_click_replace_scroll_and_reobserve_without_coordinates(self):
        windows = self.run_action("list_windows")["text"]
        ref = windows.splitlines()[1].split()[0]
        self.windows.foreground["hwnd"] = "456"
        self.run_action("focus_window", window=ref)
        element, tree = self.snapshot("button", "Apply [misleading]", window=ref)
        self.assertNotIn("should not be read", tree)
        self.assertNotIn("children from protected control", tree)
        self.assertNotIn("unknown field name", tree)
        self.assertNotIn("child value", tree)
        self.assertIn("[protected]", tree)
        self.run_action("click", **element)
        # References stay live until the next snapshot or stop; each act still revalidates the element.
        self.run_action("click", **element)
        editor, _ = self.snapshot("edit", "Text")
        self.run_action("type", **editor, text="new text")
        scrolling, _ = self.snapshot("list", "Items")
        self.run_action("scroll", **scrolling, amount=-1)
        self.assertEqual([call[1:] for call in self.uia.actions], [("click", None), ("click", None), ("type", "new text"), ("scroll", -1)])
        self.assertEqual(self.native.events, [])

    def test_moved_foreground_and_replaced_element_refuse_input(self):
        element, _ = self.snapshot("button", "Apply [misleading]")
        self.windows.foreground["hwnd"] = "456"
        with self.assertRaisesRegex(DesktopError, "stale_reference"):
            self.run_action("click", **element)
        self.windows.foreground["hwnd"] = TARGET["hwnd"]
        element, _ = self.snapshot("button", "Apply [misleading]")
        self.button.data = replace(self.button.data, runtime_id=(1000,))
        with self.assertRaisesRegex(DesktopError, "stale_reference"):
            self.run_action("click", **element)
        self.assertEqual(self.uia.actions, [])

    def test_target_is_checked_again_after_querying_a_pattern(self):
        element, _ = self.snapshot("button", "Apply [misleading]")
        original = self.uia.prepare

        def prepare(node, value, check):
            result = original(node, value, check)
            node.data = replace(node.data, runtime_id=(42,))
            return result

        self.uia.prepare = prepare
        with self.assertRaisesRegex(DesktopError, "stale_reference"):
            self.run_action("click", **element)
        self.assertEqual(self.uia.actions, [])

    def test_windows_unavailable_element_hresult_is_reported_as_a_stale_reference(self):
        class Gone(Exception):
            hresult = 0x80040201 - 0x100000000

        element, _ = self.snapshot("button", "Apply [misleading]")

        def gone(*args):
            raise Gone()

        self.uia.describe = gone
        with self.assertRaisesRegex(DesktopError, "stale_reference"):
            self.run_action("click", **element)
        self.assertEqual(self.uia.actions, [])

    def test_unsupported_or_uncertain_pattern_never_injects_a_coordinate_action(self):
        element, _ = self.snapshot("button", "Apply [misleading]")
        self.uia.supported = False
        with self.assertRaisesRegex(DesktopError, "uia_pattern_unavailable"):
            self.run_action("click", **element)
        self.uia.supported = True
        self.uia.uncertain = True
        element, _ = self.snapshot("button", "Apply [misleading]")
        with self.assertRaisesRegex(DesktopError, "action_outcome_unknown"):
            self.run_action("click", **element)
        with self.assertRaisesRegex(DesktopError, "snapshot_consumed"):
            self.run_action("click", **element)
        self.assertEqual(len(self.uia.actions), 1)
        self.assertEqual(self.native.events, [])
        observed = self.run_action("observe")
        revision = re.search(r"revision=([a-f0-9]+)", observed["text"]).group(1)
        self.run_action("click", revision=revision, x=25, y=25)
        self.assertEqual(self.native.events, [("click", -50, 100)])

    def test_stop_invalidates_all_observations_before_the_next_call(self):
        element, _ = self.snapshot("button", "Apply [misleading]")
        self.engine.stop()
        with self.assertRaisesRegex(DesktopError, "stale_reference"):
            self.run_action("click", **element)
        self.engine.close()
        self.assertTrue(self.uia.closed)

    def test_snapshot_reference_survives_waiting_when_the_live_target_still_matches(self):
        now = [100.0]
        snapshotter = UiSnapshots(self.uia, self.windows, lambda: now[0])
        text = snapshotter.observe(TARGET, self.cancelled)
        revision = re.search(r"snapshotId=([a-f0-9]+)", text).group(1)
        element = int(re.search(r'^\s*(\d+) button "Apply', text, re.M).group(1))
        saved = snapshotter.take_current()
        now[0] += 3600
        snapshotter.act(saved, {"action": "click", "snapshotId": revision, "element": element}, self.cancelled)
        self.assertEqual([call[1:] for call in self.uia.actions], [("click", None)])
        self.button.data = replace(self.button.data, runtime_id=(1000,))
        with self.assertRaisesRegex(DesktopError, "stale_reference"):
            snapshotter.act(saved, {"action": "click", "snapshotId": revision, "element": element}, self.cancelled)

    def test_unnamed_icon_without_pattern_falls_back_only_with_a_fresh_screenshot_revision(self):
        self.uia.tree = Node(1, "Desktop", "window", children=[Node(2, "", "button")])
        observed = self.run_action("snapshot")
        self.assertIn('button "" [unnamed]', observed["text"])
        self.assertIn("Unnamed controls need visual localization", observed["text"])
        snapshot_id = re.search(r"snapshotId=([a-f0-9]+)", observed["text"]).group(1)
        element = re.search(r"^\s*(\d+) button", observed["text"], re.M).group(1)
        self.uia.supported = False
        with self.assertRaisesRegex(DesktopError, "uia_pattern_unavailable"):
            self.run_action("click", snapshotId=snapshot_id, element=int(element))
        self.assertEqual(self.native.events, [])
        # An unavailable pattern dispatches nothing and does not consume the snapshot; the same refusal repeats.
        with self.assertRaisesRegex(DesktopError, "uia_pattern_unavailable"):
            self.run_action("click", snapshotId=snapshot_id, element=int(element))
        screenshot = self.run_action("observe")
        revision = re.search(r"revision=([a-f0-9]+)", screenshot["text"]).group(1)
        old = screenshot["text"]
        self.assertIn("Use screenshot-local coordinates", old)
        self.run_action("click", revision=revision, x=25, y=25)
        self.assertEqual(self.native.events, [("click", -50, 100)])

    def test_cancellation_after_a_dispatched_uia_action_does_not_claim_no_action_occurred(self):
        element, _ = self.snapshot("button", "Apply [misleading]")
        original = self.uia.prepare

        def prepare(node, value, check):
            perform = original(node, value, check)

            def cancelled_after_dispatch():
                perform()
                self.cancelled.set()
            return cancelled_after_dispatch

        self.uia.prepare = prepare
        with self.assertRaisesRegex(DesktopError, "action_outcome_unknown"):
            self.run_action("click", **element)
        self.assertEqual(len(self.uia.actions), 1)
        self.assertEqual(self.native.events, [])

    def test_wide_trees_are_bounded_by_reads_not_just_by_output(self):
        self.uia.tree = Node(1, "Root", "window", children=[Node(i + 2, f"Button {i}") for i in range(1000)])
        text = self.run_action("snapshot")["text"]
        self.assertIn("Snapshot truncated", text)
        self.assertLessEqual(self.uia.reads, MAX_NODES)
        self.assertLessEqual(len(text.splitlines()), MAX_LINES + 3)  # Includes the keyboard target metadata line.

    def test_monotonic_budget_stops_more_provider_reads(self):
        elapsed = iter(i * 0.025 for i in range(1000))
        self.uia.tree = Node(1, "Root", "window", children=[Node(i + 2, f"Button {i}") for i in range(100)])
        snapshotter = UiSnapshots(self.uia, self.windows, lambda: next(elapsed))
        text = snapshotter.observe(TARGET, self.cancelled)
        self.assertIn("Snapshot truncated", text)
        self.assertLess(self.uia.reads, 15)

    def test_native_adapter_does_not_access_password_name_or_value(self):
        class PasswordControl:
            ControlTypeName = "EditControl"

            def GetPropertyValueEx(self, prop, ignore_default):
                if (prop, ignore_default) != (30019, True):
                    raise AssertionError("Must only probe IsPassword")
                return True

            def __getattr__(self, name):
                raise AssertionError(f"Read {name} from a password control")

        adapter = WindowsUia.__new__(WindowsUia)
        adapter.role_name = lambda _: "edit"
        protected = adapter.describe(PasswordControl(), lambda: None)
        self.assertTrue(protected.protected)
        self.assertEqual(protected.name, "")


if __name__ == "__main__":
    unittest.main()
