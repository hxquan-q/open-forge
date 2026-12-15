# Copyright The Open Forge contributors.
import base64
import json
import time
import uuid
from uia_snapshot import REFERENCE_SECONDS, UiSnapshots, desktop_label
from windows import DesktopError


def validate_window(target):
    fields = {"id", "hwnd", "pid", "started", "instance", "className", "exe", "title", "hidden", "showCommand"}
    if not isinstance(target, dict) or set(target) != fields or not isinstance(target["hidden"], bool):
        raise DesktopError("invalid_input")
    if not all(isinstance(target[key], str) and len(target[key]) <= 4096 for key in ("id", "hwnd", "started", "instance", "className", "exe", "title")):
        raise DesktopError("invalid_input")
    if not target["hwnd"].isdigit() or type(target["pid"]) is not int or target["pid"] < 1 or type(target["showCommand"]) is not int or not 0 <= target["showCommand"] <= 11:
        raise DesktopError("invalid_input")


def validate_command(command):
    if not isinstance(command, dict) or command.get("op") not in {"restore", "execute"}:
        raise DesktopError("invalid_input")
    op = command["op"]
    allowed = {"op", "target"} if op == "restore" else {"op", "input"}
    if set(command) != allowed:
        raise DesktopError("invalid_input")
    if op == "restore":
        validate_window(command["target"])
    if op == "execute":
        value = command["input"]
        if not isinstance(value, dict):
            raise DesktopError("invalid_input")
        action = value.get("action")
        screenshot = {"revision", "x", "y"}
        element = {"snapshotId", "element"}
        fields = {
            "observe": ({"action"},),
            "snapshot": ({"action"}, {"action", "window"}),
            "list_windows": ({"action"},),
            "focus_window": ({"action", "window"},),
            "click": ({"action"} | screenshot, {"action"} | element),
            "press": ({"action", "keys"},),
            "type": ({"action", "text"}, {"action", "text"} | element),
            "scroll": ({"action", "amount"} | screenshot, {"action", "amount"} | element),
        }
        if not isinstance(action, str) or set(value) not in fields.get(action, ()):
            raise DesktopError("invalid_input")
        for key in ("revision", "snapshotId", "keys", "window"):
            if key in value and not (isinstance(value[key], str) and 1 <= len(value[key]) <= 128):
                raise DesktopError("invalid_input")
        if "text" in value and not (isinstance(value["text"], str) and len(value["text"].encode("utf-16-le", "surrogatepass")) <= 32768):
            raise DesktopError("invalid_input")
        for key in ("x", "y", "amount", "element"):
            if key in value and type(value[key]) is not int:
                raise DesktopError("invalid_input")
        if "element" in value and not 1 <= value["element"] <= 256:
            raise DesktopError("invalid_input")
        if "amount" in value and not -120 <= value["amount"] <= 120:
            raise DesktopError("invalid_input")
    return command


class Executor:
    def __init__(self, windows, input_factory, uia_factory=None):
        self.windows = windows
        self.input_factory = input_factory
        self.inputs = None
        self.shot = None
        self.pending_unicode_key_ups = []
        self.uia_factory = uia_factory
        self.uia = None
        self.window_refs = {}

    def load(self):
        if self.inputs is None:
            self.inputs = self.input_factory()

    def release(self):
        if self.inputs is None:
            return
        failures = []
        for kind, value in tuple(self.inputs.held):
            try:
                packet = self.inputs.mouse_input(flags=self.inputs.BTN[value][1]) if kind == "btn" else self.inputs.key_input(value, up=True)
                self.inputs._raw(packet)
                self.inputs.held.discard((kind, value))
            except OSError as error:
                failures.append(error)
        pending, self.pending_unicode_key_ups = self.pending_unicode_key_ups, []
        for packet in pending:
            try:
                self.inputs._raw(packet)
            except OSError as error:
                self.pending_unicode_key_ups.append(packet)
                failures.append(error)
        if failures:
            raise DesktopError("input_release_failed")

    def stop(self):
        self.shot = None
        self.window_refs.clear()
        if self.uia is not None:
            self.uia.take_current()
        self.release()

    def close(self):
        try:
            self.stop()
        finally:
            if self.uia is not None:
                self.uia.api.close()
                self.uia = None

    def run(self, raw, cancelled):
        command = validate_command(raw)
        if cancelled.is_set():
            raise DesktopError("cancelled")
        if self.pending_unicode_key_ups or (self.inputs is not None and self.inputs.held):
            raise DesktopError("input_release_failed")
        op = command["op"]
        shot, self.shot = self.shot, None
        snapshot = self.uia.take_current() if self.uia is not None else None
        if op == "restore":
            self.windows.restore(command["target"])
            return {"ok": True}

        value = command["input"]
        action = value["action"]
        if action == "observe":
            return self.observe(cancelled)
        if action == "list_windows":
            return self.list_windows(cancelled)
        if action == "snapshot":
            return self.observe_uia(value.get("window"), cancelled)
        if action == "focus_window":
            self.check_cancelled(cancelled)
            self.windows.focus_window(self.window_reference(value["window"]))
            return self.action_receipt(cancelled, dispatched=True)
        if "element" in value:
            if self.uia is None:
                raise DesktopError("stale_reference")
            self.uia.act(snapshot, value, cancelled)
            return self.action_receipt(cancelled, dispatched=True)

        self.load()
        self.inputs.guard = lambda: self.check_cancelled(cancelled)
        self.inputs.check = lambda: self.check_cancelled(cancelled)
        try:
            self.act(value, cancelled, shot)
            return self.action_receipt(cancelled)
        finally:
            self.inputs.guard = None
            self.inputs.check = None
            self.release()

    @staticmethod
    def check_cancelled(cancelled):
        if cancelled.is_set():
            raise DesktopError("cancelled")

    def foreground_text(self):
        status = self.windows.foreground_status()
        # Quote OS-owned strings so titles cannot forge additional status lines.
        title = json.dumps(status["title"], ensure_ascii=False) if status["title"] is not None else "unknown"
        exe = json.dumps(status["exe"], ensure_ascii=False) if status["exe"] is not None else "unknown"
        return (
            f"Foreground now: hwnd={status['hwnd'] or 'none'} title={title} exe={exe}; "
            f"IME={status['ime']} (foreground default IME)."
        )

    def action_receipt(self, cancelled, dispatched=False):
        if cancelled.is_set():
            raise DesktopError("action_outcome_unknown" if dispatched else "cancelled")
        text = f"Action completed. {self.foreground_text()} Observe the desktop again before the next action."
        if cancelled.is_set():
            raise DesktopError("action_outcome_unknown" if dispatched else "cancelled")
        return {"ok": True, "text": text}

    def list_windows(self, cancelled):
        self.window_refs.clear()
        targets = self.windows.list_windows()
        self.check_cancelled(cancelled)
        lines = ["External windows (references valid until the next window list or stop):"]
        for target in targets:
            reference = uuid.uuid4().hex[:16]
            self.window_refs[reference] = target
            lines.append(f"{reference} {desktop_label(target['title'])}")
        return {"ok": True, "text": "\n".join(lines)}

    def window_reference(self, ref):
        target = self.window_refs.get(ref)
        if not target:
            raise DesktopError("stale_reference")
        return self.windows.validate_observation_target(target)

    def observe_uia(self, window, cancelled):
        target = self.windows.observation_target() if window in (None, "foreground") else self.window_reference(window)
        self.check_cancelled(cancelled)
        if self.uia is None:
            if self.uia_factory is None:
                raise DesktopError("uia_unavailable")
            try:
                self.uia = UiSnapshots(self.uia_factory(), self.windows)
            except Exception as error:
                raise DesktopError("uia_unavailable") from error
        text = self.uia.observe(target, cancelled)
        return {"ok": True, "text": text}

    def observe(self, cancelled):
        self.check_cancelled(cancelled)
        surface = self.windows.screen_windows()
        image, bounds, size = self.windows.desktop_screenshot()
        if surface != self.windows.screen_windows():
            raise DesktopError("stale_reference")
        self.check_cancelled(cancelled)
        revision = uuid.uuid4().hex
        self.shot = {"revision": revision, "bounds": bounds, "size": size, "time": time.monotonic(), "surface": surface}
        text = (
            f"Full desktop screenshot; revision={revision}; size={size[0]}x{size[1]}; "
            f"virtual desktop origin=({bounds[0]},{bounds[1]}). Use screenshot-local coordinates for mouse actions. "
            f"{self.foreground_text()}"
        )
        self.check_cancelled(cancelled)
        return {"ok": True, "text": text, "image": {"data": base64.b64encode(image).decode("ascii"), "mimeType": "image/png"}}

    def map_point(self, shot, x, y):
        width, height = shot["size"]
        if not (0 <= x < width and 0 <= y < height):
            raise DesktopError("invalid_input")
        left, top, right, bottom = shot["bounds"]
        return left + round(x * (right - left) / width), top + round(y * (bottom - top) / height)

    def act(self, value, cancelled, shot):
        action = value["action"]
        if action == "press":
            self.windows.guard_input_target()
            self.inputs.press(value["keys"])
            return
        if action == "type":
            self.windows.guard_input_target()
            self.type_text(value["text"], cancelled)
            return
        if not shot or value["revision"] != shot["revision"] or time.monotonic() - shot["time"] > REFERENCE_SECONDS:
            raise DesktopError("stale_reference")
        if shot["bounds"] != self.windows.desktop_bounds() or shot["surface"] != self.windows.screen_windows():
            raise DesktopError("stale_reference")
        x, y = self.map_point(shot, value["x"], value["y"])
        self.check_cancelled(cancelled)
        self.windows.guard_input_target((x, y))
        self.pointer_action(action, shot["bounds"], x, y, value.get("amount"))

    def pointer_action(self, action, bounds, x, y, amount):
        left, top, right, bottom = bounds
        px = ((x - left) * 65536 + 32768) // (right - left)
        py = ((y - top) * 65536 + 32768) // (bottom - top)
        absolute_move = 1 | 16384 | 32768
        # Move and input share a SendInput batch, so another pointer move cannot interleave them.
        if action == "scroll":
            self.inputs._raw(self.inputs.mouse_input(px, py, flags=absolute_move | 2048, data=120 * amount))
            return
        down, up = self.inputs.BTN["left"]
        try:
            self.inputs._raw(
                self.inputs.mouse_input(px, py, flags=absolute_move | down),
                self.inputs.mouse_input(px, py, flags=absolute_move | up),
            )
        except OSError:
            self.inputs.held.add(("btn", "left"))
            raise DesktopError("action_outcome_unknown")

    def type_text(self, text, cancelled):
        encoded = text.encode("utf-16-le", "surrogatepass")
        for offset in range(0, len(encoded), 512):
            self.check_cancelled(cancelled)
            self.windows.guard_input_target()
            packets = []
            for index in range(offset, min(offset + 512, len(encoded)), 2):
                code_unit = encoded[index] | (encoded[index + 1] << 8)
                down = self.inputs.INPUT(1, self.inputs._U(ki=self.inputs.KEYBDINPUT(0, code_unit, 4, 0, 0)))
                up = self.inputs.INPUT(1, self.inputs._U(ki=self.inputs.KEYBDINPUT(0, code_unit, 6, 0, 0)))
                packets.extend((down, up))
            try:
                self.inputs._raw(*packets)
            except OSError:
                # SendInput may have accepted a prefix, including a down without its up.
                # Keep every possible release until it is acknowledged, including across stop calls.
                self.pending_unicode_key_ups.extend(packets[1::2])
                raise
