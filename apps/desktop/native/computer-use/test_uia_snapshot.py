# Copyright The Open Forge contributors.
import re
import threading
import unittest
from dataclasses import replace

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


class FakeUia:
    def __init__(self, root):
        self.tree = root
        self.reads = 0
        self.actions = []
        self.supported = True
        self.uncertain = False
        self.closed = False

    def root(self, hwnd):
        return self.tree

    def describe(self, node, check):
        self.reads += 1
        check()
        return node.data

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
        with self.assertRaisesRegex(DesktopError, "stale_reference"):
            self.run_action("click", **element)
        editor, _ = self.snapshot("edit", "Text")
        self.run_action("type", **editor, text="new text")
        scrolling, _ = self.snapshot("list", "Items")
        self.run_action("scroll", **scrolling, amount=-1)
        self.assertEqual([call[1:] for call in self.uia.actions], [("click", None), ("type", "new text"), ("scroll", -1)])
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
        with self.assertRaisesRegex(DesktopError, "stale_reference"):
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
        with self.assertRaisesRegex(DesktopError, "stale_reference"):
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
