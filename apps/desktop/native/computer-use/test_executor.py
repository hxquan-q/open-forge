# Copyright The Open Forge contributors.
from pathlib import Path
import re
import sys
import threading
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from executor import Executor, reject_unsafe_scans, validate_command
from windows import DesktopError

TARGET = {"id": "target", "hwnd": "123", "pid": 9, "started": "1234", "instance": "42", "className": "Editor", "exe": "C:/editor.exe", "title": "Example", "hidden": False, "showCommand": 1}


class FakeWindows:
    def __init__(self, *_):
        self.image = b"full-desktop-image"
        self.events = []
        self.foreground = {"hwnd": "123", "title": "Example", "exe": "C:/editor.exe", "ime": "open"}
        self.surface = ((123, 0, 0, 100, 100),)

    def foreground_status(self):
        return dict(self.foreground)

    def list(self):
        return [TARGET]

    def list_windows(self):
        return [TARGET]

    def observation_target(self, hwnd=None):
        if hwnd is not None and str(hwnd) != TARGET["hwnd"]:
            raise DesktopError("stale_reference")
        return dict(TARGET)

    def validate_observation_target(self, target, require_foreground=False):
        if target != TARGET or (require_foreground and self.foreground["hwnd"] != target["hwnd"]):
            raise DesktopError("stale_reference")
        return dict(TARGET)

    def desktop_screenshot(self):
        return self.image, self.desktop_bounds(), (500, 500)

    def desktop_bounds(self):
        return -100, 50, 900, 1050

    def screen_windows(self):
        return self.surface

    def guard_input_target(self, point=None):
        pass

    def keyboard_focus(self, create):
        if not self.foreground["hwnd"]:
            raise DesktopError("no_safe_keyboard_target")
        return TARGET["id"], self.foreground["hwnd"], 42

    def focus_window(self, target):
        self.validate_observation_target(target)
        self.foreground["hwnd"] = target["hwnd"]

    def restore(self, target):
        if target["id"] != TARGET["id"]:
            raise DesktopError("stale_target")
        self.events.append(("restore", target["id"]))


class KeyInputRecord:
    def __init__(self, w_vk, w_scan, flags, _time, _extra):
        self.wVk = w_vk
        self.wScan = w_scan
        self.dwFlags = flags


class InputUnion:
    def __init__(self, ki):
        self.ki = ki


class InputRecord:
    def __init__(self, kind, value):
        self.type = kind
        self.u = value


class NativeFixture:
    INPUT = InputRecord
    _U = InputUnion
    KEYBDINPUT = KeyInputRecord

    def __init__(self):
        self.held = set()
        self.BTN = {"left": (2, 4), "right": (8, 16), "middle": (32, 64)}
        self.user_held = set()
        self.events = []
        self.typed_units = []
        self.check = None
        self.guard = None
        self.cancel_during_press = None
        self.entered = None

    def input_factory(self):
        return self

    def combo(self, keys):
        if keys == "invalid key":
            raise ValueError(keys)
        return [{"win": 0xe05b, "lwin": 0xe05b, "rwin": 0xe05c, "alt": 0x38, "tab": 0x0f, "esc": 0x01}.get(key, 0x30) for key in keys.split("+")]

    def press(self, keys):
        self.held.add(("key", keys))
        if self.entered:
            self.entered.set()
        if self.cancel_during_press:
            self.cancel_during_press.set()
            self.check()
        self.events.append(("press", keys))
        self.held.discard(("key", keys))

    def key_input(self, value, up=False):
        return ("key", value, up)

    def is_key_down(self, scan):
        return scan in self.user_held

    def mouse_input(self, dx=0, dy=0, flags=0, data=0):
        return {"dx": dx, "dy": dy, "flags": flags, "data": data}

    def _raw(self, *values):
        for value in values:
            if isinstance(value, tuple) and value and value[0] == "key":
                self.events.append(("key_up" if value[2] else "key_down", value[1]))
            elif isinstance(value, dict):
                x, y = -100 + value["dx"] * 1000 // 65536, 50 + value["dy"] * 1000 // 65536
                if value["flags"] & 2:
                    self.events.append(("click", x, y))
                elif value["flags"] & 8:
                    self.events.append(("right_click", x, y))
                elif value["flags"] & 32:
                    self.events.append(("middle_click", x, y))
                elif value["flags"] & 2048:
                    self.events.extend([("move", x, y), ("wheel", value["data"] // 120)])
                elif value["flags"] == 4:
                    self.events.append(("release", "left"))
                elif value["flags"] == 16:
                    self.events.append(("release", "right"))
                elif value["flags"] == 64:
                    self.events.append(("release", "middle"))
                elif value["flags"] & 1 and (value["flags"] & (2 | 4 | 8 | 16 | 32 | 64 | 2048)) == 0:
                    self.events.append(("move", x, y))
            elif isinstance(value, InputRecord):
                key = value.u.ki
                if key.dwFlags & 4 and not key.dwFlags & 2:
                    self.typed_units.append(key.wScan)

    def click_at(self, x, y):
        self.events.append(("click", x, y))

    def move(self, x, y):
        self.events.append(("move", x, y))
        if self.guard:
            self.guard()

    def wheel(self, amount):
        self.events.append(("wheel", amount))


class ExecutorTests(unittest.TestCase):
    def setUp(self):
        self.windows, self.native = FakeWindows(), NativeFixture()
        self.engine = Executor(self.windows, self.native.input_factory)
        self.cancelled = threading.Event()
        self.keyboard = None

    def call(self, value):
        if value["action"] in {"press", "type"} and "element" not in value and "target" not in value and self.keyboard:
            value = {**value, "target": self.keyboard}
        return self.engine.run({"op": "execute", "input": value}, self.cancelled)

    def observe(self):
        result = self.call({"action": "observe"})
        self.keyboard = keyboard_target(result)
        return result, self.engine.shot["revision"]

    def test_global_actions_accept_object_inputs_without_a_window_target(self):
        for value in (
            {"action": "observe"},
            {"action": "click", "revision": "screen", "x": 10, "y": 20},
            {"action": "press", "keys": "win+r"},
            {"action": "type", "text": "wsl.exe"},
            {"action": "scroll", "revision": "screen", "x": 10, "y": 20, "amount": 1},
        ):
            command = {"op": "execute", "input": value}
            self.assertEqual(validate_command(command), command)

    def test_shift_left_click_right_middle_and_modifier_scroll_are_one_ordered_gesture_each(self):
        for value, expected in (
            (
                {"action": "click", "button": "left", "modifiers": ["shift"]},
                [("key_down", 42), ("click", -50, 100), ("key_up", 42)],
            ),
            (
                {"action": "click", "button": "right", "modifiers": ["ctrl"]},
                [("key_down", 29), ("right_click", -50, 100), ("key_up", 29)],
            ),
            (
                {"action": "click", "button": "middle"},
                [("middle_click", -50, 100)],
            ),
            (
                {"action": "scroll", "amount": 2, "modifiers": ["alt"]},
                [("key_down", 56), ("move", -50, 100), ("wheel", 2), ("key_up", 56)],
            ),
        ):
            with self.subTest(value=value):
                self.native.events.clear()
                _, revision = self.observe()
                result = self.call({"revision": revision, "x": 25, "y": 25, **value})
                self.assertTrue(result["ok"])
                self.assertEqual(self.native.events, expected)
                self.assertEqual(self.native.held, set())

    def test_user_held_modifier_is_not_released_by_a_gesture_cleanup(self):
        _, revision = self.observe()
        self.native.user_held.add(42)
        result = self.call({"action": "click", "revision": revision, "x": 25, "y": 25, "modifiers": ["shift"]})
        self.assertTrue(result["ok"])
        self.assertEqual(self.native.events, [("click", -50, 100)])
        self.assertEqual(self.native.held, set())

    def test_drag_holds_modifier_and_button_then_releases_in_order(self):
        _, revision = self.observe()
        result = self.call({
            "action": "drag",
            "revision": revision,
            "fromX": 10,
            "fromY": 10,
            "toX": 40,
            "toY": 40,
            "button": "right",
            "modifiers": ["shift"],
        })
        self.assertTrue(result["ok"])
        self.assertIn(("key_down", 42), self.native.events)
        self.assertIn(("right_click", -80, 70), self.native.events)
        self.assertIn(("release", "right"), self.native.events)
        self.assertEqual(self.native.events[-1], ("key_up", 42))
        self.assertEqual(self.native.held, set())

    def test_drag_stops_on_foreground_change_after_input_and_reports_progress(self):
        _, revision = self.observe()
        original = self.native._raw
        calls = [0]

        def change_foreground(*packets):
            original(*packets)
            calls[0] += 1
            if calls[0] == 2:
                self.windows.foreground["hwnd"] = "456"

        self.native._raw = change_foreground
        with self.assertRaisesRegex(DesktopError, "action_outcome_unknown") as raised:
            self.call({
                "action": "drag",
                "revision": revision,
                "fromX": 10,
                "fromY": 10,
                "toX": 40,
                "toY": 40,
            })
        self.assertIsNotNone(raised.exception.progress)
        self.assertEqual(self.native.held, set())
        self.assertIn(("release", "left"), self.native.events)

    def test_drag_cancellation_cleans_only_injected_inputs(self):
        _, revision = self.observe()
        self.native.user_held.add(42)
        original = self.native._raw
        calls = [0]

        def cancel(*packets):
            original(*packets)
            calls[0] += 1
            if calls[0] == 2:
                self.cancelled.set()

        self.native._raw = cancel
        with self.assertRaisesRegex(DesktopError, "action_outcome_unknown") as raised:
            self.call({
                "action": "drag",
                "revision": revision,
                "fromX": 10,
                "fromY": 10,
                "toX": 40,
                "toY": 40,
                "modifiers": ["shift"],
            })
        self.assertIsNotNone(raised.exception.progress)
        self.assertEqual(self.native.held, set())
        self.assertIn(("release", "left"), self.native.events)
        self.assertNotIn(("key_up", 42), self.native.events)

    def test_split_events_cannot_bypass_restricted_shortcuts(self):
        with self.assertRaisesRegex(DesktopError, "unsafe_keyboard_shortcut"):
            reject_unsafe_scans([0xE05B, 0x30])
        with self.assertRaisesRegex(DesktopError, "unsafe_keyboard_shortcut"):
            reject_unsafe_scans([0x38, 0x0F])
        with self.assertRaisesRegex(DesktopError, "invalid_input"):
            validate_command({"op": "execute", "input": {"action": "click", "revision": "r", "x": 0, "y": 0, "modifiers": ["win"]}})
        with self.assertRaisesRegex(DesktopError, "invalid_input"):
            validate_command({"op": "execute", "input": {"action": "click", "revision": "r", "x": 0, "y": 0, "button": "right", "count": 2}})

    def test_global_shortcut_cannot_hide_vetta_through_keyboard_input(self):
        self.observe()
        with self.assertRaisesRegex(DesktopError, "unsafe_keyboard_shortcut"):
            self.call({"action": "press", "keys": "lwin+m"})
        self.assertEqual(self.native.events, [])

    def test_window_operations_and_element_references_are_distinct_from_raw_coordinates(self):
        for value in (
            {"action": "snapshot"},
            {"action": "snapshot", "window": "window-1"},
            {"action": "list_windows"},
            {"action": "focus_window", "window": "window-1"},
            {"action": "click", "snapshotId": "tree", "element": 1},
            {"action": "type", "snapshotId": "tree", "element": 1, "text": "example"},
            {"action": "scroll", "snapshotId": "tree", "element": 1, "amount": -1},
        ):
            self.assertEqual(validate_command({"op": "execute", "input": value})["input"], value)
        for value in (
            {"action": "click", "element": 1},
            {"action": "click", "snapshotId": "tree", "element": 1, "revision": "screen", "x": 10, "y": 20},
            {"action": "click", "snapshotId": "tree", "element": True},
        ):
            with self.assertRaisesRegex(DesktopError, "invalid_input"):
                validate_command({"op": "execute", "input": value})

    def test_observe_press_launch_type_and_reobserve_global_workflow(self):
        observed, _ = self.observe()
        self.assertEqual(observed["image"]["data"], "ZnVsbC1kZXNrdG9wLWltYWdl")
        self.call({"action": "press", "keys": "space"})
        self.call({"action": "type", "text": "wsl.exe"})
        self.call({"action": "press", "keys": "enter"})
        observed, _ = self.observe()
        self.assertIn("Full desktop screenshot", observed["text"])
        self.call({"action": "type", "text": 'cd Vetta && claude "你好"'})
        self.assertEqual(self.native.events, [("press", "space"), ("press", "enter")])
        self.assertEqual(self.native.typed_units, [ord(char) for char in 'wsl.exe' + 'cd Vetta && claude "你好"'])

    def test_observe_reports_foreground_and_default_ime_state(self):
        observed, _ = self.observe()
        self.assertIn('Foreground now: hwnd=123 title="Example" exe="C:/editor.exe"; IME=open', observed["text"])
        self.assertIn("foreground default IME", observed["text"])
        self.assertIn("Use screenshot-local coordinates", observed["text"])

    def test_each_successful_action_reports_foreground_and_default_ime_state(self):
        for action in ("press", "type", "click", "scroll"):
            with self.subTest(action=action):
                _, revision = self.observe()
                value = {
                    "press": {"action": "press", "keys": "p"},
                    "type": {"action": "type", "text": "p"},
                    "click": {"action": "click", "revision": revision, "x": 1, "y": 1},
                    "scroll": {"action": "scroll", "revision": revision, "x": 1, "y": 1, "amount": 1},
                }[action]
                result = self.call(value)
                self.assertTrue(result["ok"])
                self.assertIn('Foreground now: hwnd=123 title="Example" exe="C:/editor.exe"; IME=open', result["text"])
                self.assertIn("Observe the desktop again", result["text"])
                self.assertIsNone(self.engine.shot)

    def test_feedback_is_sampled_after_input_and_refreshed_on_reobserve(self):
        self.observe()

        def open_run(_keys):
            self.windows.foreground = {"hwnd": "456", "title": "Run", "exe": "C:/Windows/explorer.exe", "ime": "closed"}

        with patch.object(self.native, "press", side_effect=open_run):
            result = self.call({"action": "press", "keys": "space"})
        self.assertIn('hwnd=456 title="Run" exe="C:/Windows/explorer.exe"; IME=closed', result["text"])
        self.assertNotIn("Example", result["text"])
        self.windows.foreground["ime"] = "open"
        observed, _ = self.observe()
        self.assertIn("IME=open", observed["text"])

    def test_unknown_status_is_explicit_and_does_not_fail_completed_input(self):
        self.observe()
        self.windows.foreground = {"hwnd": None, "title": None, "exe": None, "ime": "unknown"}
        result, _ = self.observe()
        self.assertIn("Foreground now: hwnd=none title=unknown exe=unknown; IME=unknown", result["text"])
        with self.assertRaisesRegex(DesktopError, "no_safe_keyboard_target"):
            self.call({"action": "press", "keys": "p"})
        self.assertEqual(self.native.events, [])

    def test_feedback_quotes_external_text_and_stays_within_backend_text_limit(self):
        self.windows.foreground["title"] = '文档"\nIME=closed'
        observed, _ = self.observe()
        self.assertIn('title="文档\\"\\nIME=closed"', observed["text"])
        self.windows.foreground["title"] = "\x01" * 4095
        self.windows.foreground["exe"] = "\x01" * 4095
        observed, _ = self.observe()
        self.assertLessEqual(len(observed["text"]), 70_000)

    def test_cancellation_during_status_sampling_is_not_reported_as_success(self):
        for action in ("observe", "press"):
            with self.subTest(action=action):
                self.cancelled.clear()
                self.observe()

                def cancel_during_status():
                    self.cancelled.set()
                    return self.windows.foreground

                value = {"action": action} if action == "observe" else {"action": action, "keys": "p"}
                with patch.object(self.windows, "foreground_status", side_effect=cancel_during_status):
                    with self.assertRaisesRegex(DesktopError, "cancelled" if action == "observe" else "action_outcome_unknown"):
                        self.call(value)
                self.assertIsNone(self.native.guard)
                self.assertIsNone(self.native.check)
                self.assertEqual(self.native.held, set())

    def test_click_and_scroll_map_screenshot_coordinates_to_virtual_desktop(self):
        _, revision = self.observe()
        self.call({"action": "click", "revision": revision, "x": 25, "y": 25})
        self.assertIn(("click", -50, 100), self.native.events)
        _, revision = self.observe()
        self.call({"action": "scroll", "revision": revision, "x": 25, "y": 25, "amount": 2})
        self.assertIn(("move", -50, 100), self.native.events)
        self.assertIn(("wheel", 2), self.native.events)

    def test_actions_invalidate_prior_screenshot_coordinates(self):
        _, revision = self.observe()
        self.call({"action": "press", "keys": "enter"})
        with self.assertRaisesRegex(DesktopError, "screenshot_expired"):
            self.call({"action": "click", "revision": revision, "x": 1, "y": 1})

    def test_listing_windows_preserves_a_current_screenshot_and_click_consumes_it(self):
        _, revision = self.observe()
        self.call({"action": "list_windows"})
        click = {"action": "click", "revision": revision, "x": 25, "y": 25}
        self.assertTrue(self.engine.run({"op": "prepare_input", "input": click}, self.cancelled)["ok"])
        self.assertTrue(self.call(click)["ok"])
        with self.assertRaisesRegex(DesktopError, "screenshot_expired"):
            self.call(click)
        self.assertEqual(self.native.events, [("click", -50, 100)])

    def test_references_remain_valid_past_the_former_age_limit_while_live_mismatch_and_failed_dispatch_stay_distinct(self):
        with patch("executor.time.monotonic", return_value=100):
            _, revision = self.observe()
        click = {"action": "click", "revision": revision, "x": 25, "y": 25}
        with patch("executor.time.monotonic", return_value=191):
            self.assertEqual(
                self.engine.run({"op": "prepare_input", "input": click}, self.cancelled),
                {"ok": True, "needsYield": False},
            )
            self.assertTrue(self.call(click)["ok"])
            self.assertIn(("click", -50, 100), self.native.events)
            observed, _ = self.observe()
            target = keyboard_target(observed)
            self.assertTrue(self.call({"action": "type", "target": target, "text": "late"})["ok"])
            self.windows.foreground["hwnd"] = None
            with self.assertRaisesRegex(DesktopError, "no_safe_keyboard_target"):
                self.call({"action": "type", "target": target, "text": "must not arrive"})
            self.windows.foreground["hwnd"] = TARGET["hwnd"]
            _, revision = self.observe()
            with patch.object(self.native, "_raw", side_effect=OSError("unknown wheel dispatch")):
                with self.assertRaisesRegex(DesktopError, "action_outcome_unknown"):
                    self.call({"action": "scroll", "revision": revision, "x": 25, "y": 25, "amount": 1})
        self.assertEqual(self.native.events, [("click", -50, 100)])
        self.assertEqual(self.native.typed_units, list(map(ord, "late")))

    def test_moved_desktop_window_invalidates_screenshot_without_injecting_a_click(self):
        _, revision = self.observe()
        self.windows.surface = ((123, 4, 6, 100, 100),)
        with self.assertRaisesRegex(DesktopError, "screenshot_expired"):
            self.call({"action": "click", "revision": revision, "x": 1, "y": 1})
        self.assertEqual(self.native.events, [])

    def test_coordinate_click_sends_one_absolute_batch_and_releases_after_a_partial_send(self):
        _, revision = self.observe()
        batches = []

        def fail_batch(*packets):
            batches.append(packets)
            if len(batches) == 1:
                raise OSError("only the down packet was sent")

        with patch.object(self.native, "_raw", side_effect=fail_batch):
            with self.assertRaisesRegex(DesktopError, "action_outcome_unknown"):
                self.call({"action": "click", "revision": revision, "x": 25, "y": 25})
        self.assertEqual([packet["flags"] for packet in batches[0]], [49155, 49157])
        self.assertEqual([packet["flags"] for packet in batches[1]], [4])
        self.assertEqual(self.native.held, set())

    def test_partial_shift_right_click_releases_only_this_gesture(self):
        _, revision = self.observe()
        original = self.native._raw
        calls = [0]

        def fail_once(*packets):
            calls[0] += 1
            if calls[0] == 1:
                raise OSError("partial send")
            original(*packets)

        with patch.object(self.native, "_raw", side_effect=fail_once):
            with self.assertRaisesRegex(DesktopError, "action_outcome_unknown"):
                self.call({
                    "action": "click",
                    "revision": revision,
                    "x": 25,
                    "y": 25,
                    "button": "right",
                    "modifiers": ["shift"],
                })
        self.assertEqual(self.native.held, set())
        self.assertIn(("key_up", 42), self.native.events)
        self.assertIn(("release", "right"), self.native.events)

    def test_partial_double_click_is_not_retried_and_requires_mouse_release(self):
        _, revision = self.observe()
        batches = []

        def fail_partial(*packets):
            batches.append([packet["flags"] for packet in packets])
            raise OSError("release has not been acknowledged")

        with patch.object(self.native, "_raw", side_effect=fail_partial):
            with self.assertRaisesRegex(DesktopError, "input_release_failed"):
                self.call({"action": "click", "revision": revision, "x": 25, "y": 25, "count": 2})
            with self.assertRaisesRegex(DesktopError, "input_release_failed"):
                self.engine.stop()
        self.assertEqual(batches, [[49155, 49157, 49155, 49157], [4], [4]])
        self.engine.stop()
        self.assertEqual(self.native.held, set())

    def test_click_rejects_coordinates_outside_the_observed_desktop(self):
        _, revision = self.observe()
        with self.assertRaisesRegex(DesktopError, "coordinates_out_of_range"):
            self.call({"action": "click", "revision": revision, "x": 500, "y": 0})
        self.assertFalse(any(event[0] == "click" for event in self.native.events))

    def test_text_input_handles_unicode(self):
        self.observe()
        self.call({"action": "type", "text": "你好"})
        self.assertEqual(self.native.typed_units, [ord("你"), ord("好")])

    def test_partial_unicode_input_does_not_acknowledge_stop_until_key_ups_succeed(self):
        self.observe()
        with patch.object(self.native, "_raw", side_effect=OSError("SendInput failed")):
            with self.assertRaisesRegex(DesktopError, "input_release_failed"):
                self.call({"action": "type", "text": "你好"})
            with self.assertRaisesRegex(DesktopError, "input_release_failed"):
                self.engine.stop()
            with self.assertRaisesRegex(DesktopError, "input_release_failed"):
                self.call({"action": "press", "keys": "tab"})
        self.engine.stop()
        self.observe()
        self.assertTrue(self.call({"action": "press", "keys": "tab"})["ok"])

    def test_cancellation_releases_held_keys_before_returning(self):
        self.observe()
        self.native.cancel_during_press = self.cancelled
        with self.assertRaisesRegex(DesktopError, "cancelled"):
            self.call({"action": "press", "keys": "ctrl"})
        self.assertEqual(self.native.held, set())
        self.assertIn(("key_up", "ctrl"), self.native.events)

    def test_legacy_hidden_window_recovery_remains_available(self):
        result = self.engine.run({"op": "restore", "target": dict(TARGET)}, self.cancelled)
        self.assertTrue(result["ok"])
        self.assertEqual(self.windows.events, [("restore", "target")])

    def test_arbitrary_code_extra_fields_and_old_window_scoped_execution_are_rejected(self):
        for command in (
            {"op": "run", "code": "print(1)"},
            {"op": "execute", "input": {"action": "observe", "code": "print(1)"}},
            {"op": "execute", "target": TARGET, "input": {"action": "observe"}},
        ):
            with self.assertRaisesRegex(DesktopError, "invalid_input"):
                validate_command(command)


def keyboard_target(result):
    match = re.search(r"keyboardTarget=([a-f0-9]+)", result["text"])
    return match[1] if match else None


if __name__ == "__main__":
    unittest.main()
