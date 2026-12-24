# Copyright The Open Forge contributors.
import base64
from dataclasses import replace
import io
import json
from pathlib import Path
import queue
import re
import sys
import threading
import time
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import server
from test_executor import FakeWindows, NativeFixture, keyboard_target
from test_uia_snapshot import FakeUia, Node
from test_windows import native_fixture


class InputPipe:
    def __init__(self):
        self.buffer = self
        self.queue = queue.Queue()

    def send(self, value):
        self.queue.put(json.dumps(value).encode() + b"\n")

    def __iter__(self):
        return self

    def __next__(self):
        value = self.queue.get(timeout=5)
        if value is None:
            raise StopIteration
        return value


class ProtocolOutput:
    def __init__(self):
        self.messages = queue.Queue()

    def write(self, value):
        self.messages.put(json.loads(value))
        return len(value)

    def flush(self):
        pass


class BlockingNative(NativeFixture):
    def __init__(self):
        super().__init__()
        self.entered = threading.Event()

    def press(self, keys):
        self.held.add(("key", keys))
        print("fixture dependency diagnostic")
        self.entered.set()
        while True:
            self.check()
            time.sleep(0.01)


class ServerProtocolTests(unittest.TestCase):
    def test_native_error_progress_is_protocol_data(self):
        error = server.DesktopError("action_outcome_unknown", progress=(2, 8))

        def fail():
            raise error

        self.assertEqual(
            server.run_native(fail),
            {"ok": False, "code": "action_outcome_unknown", "progress": {"completed": 2, "total": 8}},
        )

    def test_taskbar_search_from_vetta_uses_shell_uia_then_only_observed_keyboard_focus(self):
        windows, native = native_fixture(), NativeFixture()
        vetta, desktop, taskbar, search, edit = 101, 202, 303, 404, 405
        windows.host_pid = 90
        windows.user.foreground = vetta
        windows.user.GetShellWindow = lambda: desktop
        windows.user.FindWindowW = lambda cls, _title: taskbar if cls == "Shell_TrayWnd" else 0
        windows.user.FindWindowExW = lambda *_args: 0
        windows.user.GetAncestor = lambda hwnd, _flag: search if hwnd == edit else hwnd

        def thread_pid(hwnd, pid):
            pid._obj.value = 90 if hwnd == vetta else 9
            return hwnd

        def gui_info(_thread, info):
            info._obj.hwndActive = windows.user.foreground
            info._obj.hwndFocus = edit if windows.user.foreground == search else vetta
            return True

        windows.user.GetWindowThreadProcessId = thread_pid
        windows.user.GetGUIThreadInfo = gui_info
        search_button = Node(4, "搜索")
        vetta_button = Node(7, "Vetta")
        trees = {
            desktop: Node(1, "Desktop", "window", children=[Node(2, "Example editor", "list item")]),
            taskbar: Node(3, "Taskbar", "window", children=[search_button, vetta_button]),
            search: Node(5, "Windows Search", "window", children=[Node(6, "Search query", "edit")]),
        }

        class ShellUia(FakeUia):
            def root(self, hwnd):
                return trees[hwnd]

            def prepare(self, node, value, check):
                def open_search():
                    super(ShellUia, self).prepare(node, value, check)()
                    windows.user.foreground = search
                return open_search

        automation = ShellUia(None)
        from executor import Executor
        engine = Executor(windows, native.input_factory, lambda: automation)
        cancelled = threading.Event()

        def call(action, **fields):
            return server.run_native(engine.run, {"op": "execute", "input": {"action": action, **fields}}, cancelled)

        shell = call("list_windows")
        self.assertIn("desktop", shell["text"])
        self.assertIn("taskbar", shell["text"])
        self.assertIn('list item "Example editor"', call("snapshot", window="desktop")["text"])
        tree = call("snapshot", window="taskbar")
        self.assertTrue(tree["ok"], tree)
        self.assertEqual(call("type", text="wrong input")["code"], "no_safe_keyboard_target")
        revision = re.search(r"snapshotId=([a-f0-9]+)", tree["text"])[1]
        self.assertEqual(call("click", snapshotId=revision, element=2).get("code"), "uia_pattern_unavailable")
        search_button.data = replace(search_button.data, automation_id="SearchButton")
        tree = call("snapshot", window="taskbar")
        revision = re.search(r"snapshotId=([a-f0-9]+)", tree["text"])[1]
        self.assertTrue(call("click", snapshotId=revision, element=1)["ok"])
        result = call("snapshot", window="foreground")
        self.assertIn("Search query", result["text"])
        target = re.search(r"keyboardTarget=([a-f0-9]+)", result["text"])[1]
        self.assertTrue(call("type", target=target, text="Example editor")["ok"])
        self.assertTrue(call("press", target=target, keys="enter")["ok"])
        windows.user.foreground = vetta
        self.assertEqual(call("type", target=target, text="must not arrive")["code"], "no_safe_keyboard_target")
        self.assertEqual(automation.actions, [("搜索", "click", None)])
        self.assertEqual(native.typed_units, [ord(char) for char in "Example editor"])
        self.assertEqual(native.events, [("press", "enter")])
        self.assertEqual(windows.user.shown, [])

    def test_desktop_icon_element_click_from_vetta_foreground_is_revalidated_and_dispatched(self):
        windows, native = native_fixture(), NativeFixture()
        vetta, desktop = 101, 202
        windows.host_pid = 90
        windows.user.foreground = vetta
        windows.user.GetShellWindow = lambda: desktop
        windows.user.FindWindowW = lambda *_args: 0
        windows.user.FindWindowExW = lambda _parent, _child, cls, _title: desktop if cls == "SHELLDLL_DefView" else 0
        windows.user.GetClassNameW = lambda _hwnd, value, _size: setattr(value, "value", "SHELLDLL_DefView")

        def thread_pid(hwnd, pid):
            pid._obj.value = 90 if hwnd == vetta else 9
            return hwnd

        windows.user.GetWindowThreadProcessId = thread_pid
        trees = {desktop: Node(1, "Desktop", "window", children=[Node(2, "pwsl", "list item")])}

        class ShellUia(FakeUia):
            def root(self, hwnd):
                return trees[hwnd]

        automation = ShellUia(None)
        from executor import Executor
        engine = Executor(windows, native.input_factory, lambda: automation)
        cancelled = threading.Event()

        def call(action, **fields):
            return server.run_native(engine.run, {"op": "execute", "input": {"action": action, **fields}}, cancelled)

        tree = call("snapshot", window="desktop")
        revision = re.search(r"snapshotId=([a-f0-9]+)", tree["text"])[1]
        element = int(re.search(r'^\s*(\d+) list item "pwsl"', tree["text"], re.M)[1])
        result = call("click", snapshotId=revision, element=element)
        self.assertTrue(result["ok"], result)
        self.assertEqual(automation.actions, [("pwsl", "click", None)])

    def test_from_vetta_foreground_native_double_click_opens_a_shortcut_only_after_reobservation(self):
        from PIL import Image
        inputs, output, errors = InputPipe(), ProtocolOutput(), io.StringIO()
        windows = native_fixture()
        vetta, desktop, opened = 101, 202, 303
        windows.host_pid = 90
        windows.user.foreground = vetta
        windows.user.title = "Vetta"
        windows.user.WindowFromPoint = lambda _point: desktop
        windows.user.EnumWindows = lambda callback, _arg: [callback(hwnd, 0) for hwnd in (windows.user.foreground, desktop)]

        def thread_pid(hwnd, pid):
            pid._obj.value = 90 if hwnd == vetta else 9
            return 41

        windows.user.GetWindowThreadProcessId = thread_pid

        class OpeningInput(NativeFixture):
            def _raw(self, *packets):
                super()._raw(*packets)
                if [packet["flags"] & 6 for packet in packets] == [2, 4, 2, 4]:
                    windows.user.foreground = opened
                    windows.user.title = "Example editor"

        native = OpeningInput()

        def action(request_id, value):
            inputs.send({"id": request_id, "method": "tools/call", "params": {"name": "computer_action", "arguments": {"op": "execute", "input": value}}})
            response = output.messages.get(timeout=5)
            self.assertEqual(response["id"], request_id)
            return json.loads(response["result"]["content"][0]["text"])

        with patch.object(server, "Windows", return_value=windows), patch.object(server, "desktop_factory", return_value=native), patch("PIL.ImageGrab.grab", return_value=Image.new("RGB", (100, 80))), patch("sys.stdin", inputs), patch("sys.stdout", output), patch("sys.stderr", errors):
            thread = threading.Thread(target=server.serve, args=(Path("unused-fixture-cache"),))
            thread.start()
            try:
                before = action(1, {"action": "observe"})
                self.assertIn('title="Vetta"', before["text"])
                revision = re.search(r"revision=([a-f0-9]+)", before["text"])[1]
                click = {"action": "click", "revision": revision, "x": 20, "y": 30, "count": 2}
                sent = action(2, click)
                self.assertTrue(sent["ok"], sent)
                self.assertIn("not verified", sent["text"])
                after = action(3, {"action": "observe"})
                self.assertIn('hwnd=303 title="Example editor"', after["text"])
                self.assertEqual(action(4, click)["ok"], False)
                self.assertEqual([event[0] for event in native.events], ["click", "click"])
            finally:
                inputs.queue.put(None)
                thread.join(timeout=5)
                self.assertFalse(thread.is_alive())
        self.assertEqual(native.held, set())

    def test_visible_vetta_overlay_is_captured_but_blocks_a_fresh_point_without_click_through(self):
        from PIL import Image
        from executor import Executor

        windows, native = native_fixture(), NativeFixture()
        editor, overlay, child = windows.user.foreground, 101, 102
        overlay_visible = True
        windows.host_pid = 90
        windows.user.metrics = {76: -100, 77: 50, 78: 2000, 79: 1000}
        def enum_windows(visit, _):
            if overlay_visible:
                visit(overlay, 0)
            visit(editor, 0)

        windows.user.EnumWindows = enum_windows
        windows.user.GetAncestor = lambda hwnd, _: overlay if hwnd == child else hwnd
        windows.user.WindowFromPoint = lambda point: child if overlay_visible and -100 <= point.x < 100 else editor

        def thread_pid(hwnd, pid):
            pid._obj.value = 90 if hwnd == overlay else 9
            return 41

        def grab(*, all_screens, include_layered_windows=False):
            self.assertTrue(all_screens)
            image = Image.new("RGB", (2000, 1000), "blue")
            if include_layered_windows and overlay_visible:
                image.paste((255, 0, 0), (0, 0, 200, 1000))
            return image

        windows.user.GetWindowThreadProcessId = thread_pid
        engine = Executor(windows, native.input_factory)
        cancelled = threading.Event()

        def run(action, op="execute", **fields):
            return server.run_native(engine.run, {"op": op, "input": {"action": action, **fields}}, cancelled)

        with patch("PIL.ImageGrab.grab", side_effect=grab):
            first = run("observe")
            # Screenshot x=150 maps to desktop x=88 (inside the overlay); raw x=150 would miss it.
            covered = {"revision": first["observationId"], "x": 150, "y": 80, "modifiers": ["shift"]}
            clear = {**covered, "x": 400, "modifiers": []}
            with self.subTest("composed desktop pixels survive resizing and transport"):
                with Image.open(io.BytesIO(base64.b64decode(first["image"]["data"]))) as image:
                    self.assertEqual(image.size, (1600, 800))
                    self.assertEqual(image.getpixel((150, 80)), (255, 0, 0))
                    self.assertEqual(image.getpixel((400, 80)), (0, 0, 255))
            with self.subTest("covered point is refused at preflight without consuming the observation"):
                self.assertEqual(run("click", "prepare_input", **covered), {"ok": False, "code": "point_blocked_by_vetta"})
            self.assertEqual(native.events, [])
            self.assertTrue(run("click", "prepare_input", **clear)["ok"])
            self.assertTrue(run("click", **clear)["ok"])
            self.assertEqual([event[0] for event in native.events], ["click"])
            self.assertEqual(run("click", "prepare_input", **covered), {"ok": False, "code": "screenshot_expired"})

            overlay_visible = False
            fresh = run("observe")
            point = {**covered, "revision": fresh["observationId"]}
            self.assertTrue(run("click", "prepare_input", **point)["ok"])
            overlay_visible = True  # Vetta appears after a successful preflight.
            with self.subTest("a changed hit target is rechecked before dispatch"):
                self.assertEqual(run("click", **point), {"ok": False, "code": "point_blocked_by_vetta"})
            self.assertEqual([event[0] for event in native.events], ["click"])
            self.assertEqual(native.held, set())
            target = keyboard_target(run("observe"))
            self.assertTrue(run("type", target=target, text="text")["ok"])
            self.assertEqual(native.typed_units, list(map(ord, "text")))
        self.assertEqual(windows.user.shown, [])

    def test_native_exception_is_returned_as_data_without_retaining_its_owned_objects(self):
        dropped = []

        class NativeObject:
            def __del__(self):
                dropped.append(threading.get_ident())

        def fail():
            native_object = NativeObject()
            try:
                raise RuntimeError(native_object)
            except RuntimeError as provider_error:
                raise server.DesktopError("uia_unavailable") from provider_error

        owner = threading.get_ident()
        self.assertEqual(server.run_native(fail), {"ok": False, "code": "uia_unavailable"})
        self.assertEqual(dropped, [owner])

    def test_stop_waits_for_uia_and_disposes_automation_in_the_worker_thread(self):
        inputs, output, errors = InputPipe(), ProtocolOutput(), io.StringIO()
        entered, deliver = threading.Event(), threading.Event()
        thread_ids = []

        class BlockingUia(FakeUia):
            def describe(self, node, check, desktop_icon_view=False):
                thread_ids.append(threading.get_ident())
                entered.set()
                if not deliver.wait(timeout=4):
                    raise RuntimeError("Fixture UIA call was not released")
                return super().describe(node, check, desktop_icon_view)

            def close(self):
                thread_ids.append(threading.get_ident())
                super().close()

        def factory():
            thread_ids.append(threading.get_ident())
            return BlockingUia(Node(1, "Example", "window"))

        def action(request_id, name="computer_action"):
            inputs.send({"id": request_id, "method": "tools/call", "params": {
                "name": name, "arguments": {"op": "execute", "input": {"action": "snapshot"}},
            }})

        def next_result():
            reply = output.messages.get(timeout=5)
            return reply["id"], json.loads(reply["result"]["content"][0]["text"])

        with patch.object(server, "Windows", FakeWindows), patch("sys.stdin", inputs), patch("sys.stdout", output), patch("sys.stderr", errors):
            thread = threading.Thread(target=server.serve, args=(Path("unused-fixture-cache"), None, factory))
            thread.start()
            try:
                action(1)
                self.assertTrue(entered.wait(timeout=5))
                action(2, "stop")
                action(3)
                self.assertEqual(next_result(), (3, {"ok": False, "code": "busy"}))
                deliver.set()
                responses = dict([next_result(), next_result()])
                self.assertEqual(responses[1], {"ok": False, "code": "cancelled"})
                self.assertEqual(responses[2], {"ok": True})
            finally:
                deliver.set()
                inputs.queue.put(None)
                thread.join(timeout=5)
                self.assertFalse(thread.is_alive())
        self.assertEqual(len(thread_ids), 3)
        self.assertEqual(len(set(thread_ids)), 1)

    def test_protocol_workflow_reports_fresh_foreground_and_ime_after_observe_and_input(self):
        from PIL import Image
        inputs, output, errors = InputPipe(), ProtocolOutput(), io.StringIO()
        windows, native = native_fixture(), NativeFixture()
        original_press = native.press

        def press(keys):
            original_press(keys)
            if keys == "space":
                windows.user.foreground = 456
                windows.user.title = "Run"
                windows.kernel.exe = "C:/Windows/explorer.exe"
                windows.user.ime_open = 0

        def action(request_id, value):
            inputs.send({"id": request_id, "method": "tools/call", "params": {"name": "computer_action", "arguments": {"op": "execute", "input": value}}})
            response = output.messages.get(timeout=5)
            self.assertEqual(response["id"], request_id)
            result = json.loads(response["result"]["content"][0]["text"])
            self.assertTrue(result["ok"])
            return result

        with patch.object(server, "Windows", return_value=windows), patch.object(server, "desktop_factory", return_value=native), patch.object(native, "press", side_effect=press), patch("PIL.ImageGrab.grab", return_value=Image.new("RGB", (100, 80))), patch("sys.stdin", inputs), patch("sys.stdout", output), patch("sys.stderr", errors):
            thread = threading.Thread(target=server.serve, args=(Path("unused-fixture-cache"),))
            thread.start()
            try:
                inputs.send({"id": 1, "method": "initialize"})
                self.assertEqual(output.messages.get(timeout=5)["result"]["serverInfo"]["name"], "vetta-computer-use")
                observed = action(2, {"action": "observe"})
                self.assertIn('title="Document" exe="C:/editor.exe"; IME=open', observed["text"])
                self.assertEqual(observed["image"]["mimeType"], "image/png")
                pressed = action(3, {"action": "press", "keys": "p", "target": keyboard_target(observed)})
                self.assertIn('title="Document" exe="C:/editor.exe"; IME=open', pressed["text"])
                launched = action(4, {"action": "press", "keys": "space", "target": keyboard_target(observed)})
                observed_run = action(7, {"action": "observe"})
                typed = action(5, {"action": "type", "text": "editor.exe", "target": keyboard_target(observed_run)})
                observed = action(6, {"action": "observe"})
                for result in (launched, typed, observed):
                    self.assertIn('hwnd=456 title="Run" exe="C:/Windows/explorer.exe"; IME=closed', result["text"])
                    self.assertNotIn('title="Document"', result["text"])
                self.assertEqual(native.events, [("press", "p"), ("press", "space")])
                self.assertEqual(native.typed_units, [ord(char) for char in "editor.exe"])
            finally:
                inputs.queue.put(None)
                thread.join(timeout=5)
                self.assertFalse(thread.is_alive())
        self.assertEqual(native.held, set())

    def test_real_protocol_loop_waits_for_release_and_isolates_dependency_stdout(self):
        inputs, output, errors = InputPipe(), ProtocolOutput(), io.StringIO()
        native = BlockingNative()

        with patch.object(server, "Windows", FakeWindows), patch.object(server, "desktop_factory", lambda _: native), patch("sys.stdin", inputs), patch("sys.stdout", output), patch("sys.stderr", errors):
            thread = threading.Thread(target=server.serve, args=(Path("unused-fixture-cache"),))
            thread.start()
            try:
                inputs.send({"id": 1, "method": "initialize"})
                initialized = output.messages.get(timeout=5)
                self.assertEqual(initialized["result"]["serverInfo"]["name"], "vetta-computer-use")
                inputs.send({"id": 5, "method": "tools/call", "params": {"name": "computer_action", "arguments": {"op": "execute", "input": {"action": "observe"}}}})
                observed = json.loads(output.messages.get(timeout=5)["result"]["content"][0]["text"])
                inputs.send({"id": 2, "method": "tools/call", "params": {"name": "computer_action", "arguments": {"op": "execute", "input": {"action": "press", "keys": "ctrl", "target": keyboard_target(observed)}}}})
                self.assertTrue(native.entered.wait(timeout=5))
                inputs.send({"id": 3, "method": "tools/call", "params": {"name": "stop"}})
                responses = {value["id"]: value for value in (output.messages.get(timeout=5), output.messages.get(timeout=5))}
                self.assertEqual(json.loads(responses[2]["result"]["content"][0]["text"])["code"], "cancelled")
                self.assertEqual(json.loads(responses[3]["result"]["content"][0]["text"]), {"ok": True})
                self.assertEqual(native.held, set())
                self.assertIn(("key_up", "ctrl"), native.events)
                inputs.send({"id": 4, "method": "tools/call", "params": {"name": "computer_action", "arguments": {"op": "execute", "input": {"action": "observe"}}}})
                next_call = output.messages.get(timeout=5)
                self.assertTrue(json.loads(next_call["result"]["content"][0]["text"])["ok"])
                self.assertIn("fixture dependency diagnostic", errors.getvalue())
            finally:
                inputs.queue.put(None)
                thread.join(timeout=5)
                self.assertFalse(thread.is_alive())


if __name__ == "__main__":
    unittest.main()
