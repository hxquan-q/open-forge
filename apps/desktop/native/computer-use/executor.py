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
    if not isinstance(command, dict) or command.get("op") not in ("restore", "execute", "prepare_input"):
        raise DesktopError("invalid_input")
    op = command["op"]
    allowed = {"op", "target"} if op == "restore" else {"op", "input"}
    if set(command) != allowed:
        raise DesktopError("invalid_input")
    if op == "restore":
        validate_window(command["target"])
    else:
        value = command["input"]
        if not isinstance(value, dict):
            raise DesktopError("invalid_input")
        action = value.get("action")
        screenshot = {"revision", "x", "y"}
        element = {"snapshotId", "element"}
        click_fields = {"action", "count"} if "count" in value else {"action"}
        fields = {
            "observe": ({"action"},),
            "snapshot": ({"action"}, {"action", "window"}),
            "list_windows": ({"action"},),
            "focus_window": ({"action", "window"},),
            "click": (click_fields | screenshot, click_fields | element),
            "press": ({"action", "keys"}, {"action", "keys", "target"}),
            "type": ({"action", "text"}, {"action", "text", "target"}, {"action", "text"} | element),
            "scroll": ({"action", "amount"} | screenshot, {"action", "amount"} | element),
        }
        if not isinstance(action, str) or set(value) not in fields.get(action, ()):
            raise DesktopError("invalid_input")
        if "count" in value and (type(value["count"]) is not int or value["count"] not in (1, 2)
                                 or ("element" in value and value["count"] != 1)):
            raise DesktopError("invalid_input")
        if op == "prepare_input" and (action not in {"click", "scroll", "press", "type"} or "element" in value):
            raise DesktopError("invalid_input")
        for key in ("revision", "snapshotId", "keys", "window", "target"):
            if key in value and not (isinstance(value[key], str) and 1 <= len(value[key]) <= 128):
                raise DesktopError("invalid_input")
        if "text" in value and not (isinstance(value["text"], str) and len(value["text"].encode("utf-16-le", "surrogatepass")) <= 32768):
            raise DesktopError("invalid_input")
        for key in ("x", "y", "amount", "element"):
            if key in value and type(value[key]) is not int:
                raise DesktopError("invalid_input")
        if "element" in value and not 1 <= value["element"] <= 256:
            raise DesktopError("invalid_input")
        if "amount" in value and (not -120 <= value["amount"] <= 120 or value["amount"] == 0):
            raise DesktopError("invalid_input")
    return command


class Executor:
    def __init__(self, windows, input_factory, uia_factory=None):
        self.windows = windows
        self.input_factory = input_factory
        self.inputs = None
        self.shot = None
        self.keyboard = None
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
        self.invalidate_visual_refs()
        self.keyboard = None
        self.window_refs.clear()

        self.release()

    def invalidate_visual_refs(self):
        self.shot = None
        if self.uia is not None:
            return self.uia.take_current()
        return None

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
        if op == "prepare_input":
            value = command["input"]
            if value["action"] in {"press", "type"}:
                self.prepare_keyboard(value)
                return {"ok": True, "needsYield": True}
            _, point = self.screenshot_point(value, self.shot)
            try:
                return {"ok": True, "needsYield": self.windows.pointer_needs_yield(point)}
            except DesktopError as error:
                raise DesktopError("screenshot_expired") from error

        if op == "restore":
            self.invalidate_visual_refs()
            self.keyboard = None
            self.windows.restore(command["target"])
            return {"ok": True}

        value = command["input"]
        action = value["action"]
        if action == "observe":
            self.shot = None
            return self.observe(cancelled)
        if action == "list_windows":
            return self.list_windows(cancelled)
        if action == "snapshot":
            if self.uia is not None:
                self.uia.take_current()
            return self.observe_uia(value.get("window"), cancelled)
        keyboard = action == "press" or (action == "type" and "element" not in value)
        if keyboard:
            self.prepare_keyboard(value)
        shot = self.shot
        snapshot = self.invalidate_visual_refs()
        if action == "focus_window":
            self.check_cancelled(cancelled)
            self.keyboard = None
            self.windows.focus_window(self.window_reference(value["window"]))
            return self.action_receipt(cancelled)
        if "element" in value:
            self.keyboard = None
            if self.uia is None:
                raise DesktopError("stale_reference")
            self.uia.act(snapshot, value, cancelled)
            return self.action_receipt(cancelled)

        self.load()
        def guard():
            self.check_cancelled(cancelled)
            self.require_keyboard(value)

        self.inputs.guard = guard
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

    def action_receipt(self, cancelled):
        if cancelled.is_set():
            raise DesktopError("action_outcome_unknown")
        text = f"Action dispatched; goal not verified. {self.foreground_text()} Observe the desktop again to verify the result."
        if cancelled.is_set():
            raise DesktopError("action_outcome_unknown")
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
        lines.append("Windows shell surfaces: snapshot window=desktop or window=taskbar.")
        return {"ok": True, "text": "\n".join(lines)}

    def window_reference(self, ref):
        target = self.window_refs.get(ref)
        if not target:
            raise DesktopError("stale_reference")
        return self.windows.validate_observation_target(target)

    def observe_uia(self, window, cancelled):
        if window in (None, "foreground"):
            target = self.windows.observation_target()
        elif window in ("desktop", "taskbar"):
            target = self.windows.shell_target(window)
        else:
            target = self.window_reference(window)
        self.check_cancelled(cancelled)
        if self.uia is None:
            if self.uia_factory is None:
                raise DesktopError("uia_unavailable")
            try:
                self.uia = UiSnapshots(self.uia_factory(), self.windows)
            except Exception as error:
                raise DesktopError("uia_unavailable") from error
        text = self.uia.observe(target, cancelled) + self.keyboard_observation(target["id"])
        return {"ok": True, "text": text}

    def observe(self, cancelled):
        self.check_cancelled(cancelled)
        surface = self.windows.screen_windows()
        image, bounds, size = self.windows.desktop_screenshot()
        if surface != self.windows.screen_windows():
            raise DesktopError("screenshot_expired")
        self.check_cancelled(cancelled)
        revision = uuid.uuid4().hex
        self.shot = {"revision": revision, "bounds": bounds, "size": size, "time": time.monotonic(), "surface": surface}
        text = (
            f"Full desktop screenshot; revision={revision}; size={size[0]}x{size[1]}; "
            f"virtual desktop origin=({bounds[0]},{bounds[1]}). Image is attached to this tool result, not a file. "
            "Use screenshot-local coordinates for mouse actions only if you received the image. "
            f"{self.foreground_text()}{self.keyboard_observation()}"
        )
        self.check_cancelled(cancelled)
        return {"ok": True, "text": text, "image": {"data": base64.b64encode(image).decode("ascii"), "mimeType": "image/png"}}

    def map_point(self, shot, x, y):
        width, height = shot["size"]
        if not (0 <= x < width and 0 <= y < height):
            raise DesktopError("invalid_input")
        left, top, right, bottom = shot["bounds"]
        return left + round(x * (right - left) / width), top + round(y * (bottom - top) / height)

    def keyboard_observation(self, observed_id=None):
        try:
            focus = self.windows.keyboard_focus(create=True)
        except DesktopError:
            self.keyboard = None
            return "\nNo safe keyboard target. Observe a focused external control before sending keys."
        if observed_id is not None and focus[0] != observed_id:
            return "\nNo keyboard target in this snapshot. Observe the focused external window before sending keys."
        now = time.monotonic()
        if not self.keyboard or self.keyboard[1] != focus or now - self.keyboard[2] > REFERENCE_SECONDS:
            self.keyboard = uuid.uuid4().hex, focus, now
        return f"\nkeyboardTarget={self.keyboard[0]} (use as target for physical keyboard input)."

    def require_keyboard(self, value):
        if (not self.keyboard or value.get("target") != self.keyboard[0]
                or time.monotonic() - self.keyboard[2] > REFERENCE_SECONDS):
            raise DesktopError("no_safe_keyboard_target")
        try:
            if self.windows.keyboard_focus(create=False) == self.keyboard[1]:
                return
        except DesktopError:
            pass
        self.keyboard = None
        raise DesktopError("no_safe_keyboard_target")

    def prepare_keyboard(self, value):
        if value["action"] == "press":
            self.load()
            try:
                scans = set(self.inputs.combo(value["keys"]))
            except ValueError as error:
                raise DesktopError("invalid_input") from error
            # OS window management does not honor the observed control as a target.
            if scans & {0xe05b, 0xe05c} or (scans & {0x38, 0xe038} and scans & {0x0f, 0x01}):
                raise DesktopError("unsafe_keyboard_shortcut")
        elif not value["text"]:
            raise DesktopError("invalid_input")
        self.require_keyboard(value)

    def screenshot_point(self, value, shot):
        if not shot or value["revision"] != shot["revision"] or time.monotonic() - shot["time"] > REFERENCE_SECONDS:
            raise DesktopError("screenshot_expired")
        if shot["bounds"] != self.windows.desktop_bounds() or shot["surface"] != self.windows.screen_windows():
            raise DesktopError("screenshot_expired")
        return shot["bounds"], self.map_point(shot, value["x"], value["y"])

    def act(self, value, cancelled, shot):
        action = value["action"]
        if action == "press":
            self.inputs.guard()
            try:
                self.inputs.press(value["keys"])
            except OSError as error:
                raise DesktopError("action_outcome_unknown") from error
            except DesktopError as error:
                if self.inputs.held and str(error) != "cancelled":
                    raise DesktopError("action_outcome_unknown") from error
                raise
            return
        if action == "type":
            self.type_text(value, cancelled)
            return
        self.keyboard = None
        bounds, (x, y) = self.screenshot_point(value, shot)
        self.check_cancelled(cancelled)
        try:
            self.windows.guard_input_target((x, y))
        except DesktopError as error:
            raise DesktopError("screenshot_expired") from error
        self.pointer_action(value, bounds, x, y)

    def pointer_action(self, value, bounds, x, y):
        left, top, right, bottom = bounds
        px = ((x - left) * 65536 + 32768) // (right - left)
        py = ((y - top) * 65536 + 32768) // (bottom - top)
        absolute_move = 1 | 16384 | 32768
        # Move and input share a SendInput batch, so another pointer move cannot interleave them.
        if value["action"] == "scroll":
            try:
                self.inputs._raw(self.inputs.mouse_input(px, py, flags=absolute_move | 2048, data=120 * value["amount"]))
            except OSError as error:
                raise DesktopError("action_outcome_unknown") from error
            return
        down, up = self.inputs.BTN["left"]
        try:
            click = (
                self.inputs.mouse_input(px, py, flags=absolute_move | down),
                self.inputs.mouse_input(px, py, flags=absolute_move | up),
            )
            self.inputs._raw(*(click * value.get("count", 1)))
        except OSError:
            self.inputs.held.add(("btn", "left"))
            raise DesktopError("action_outcome_unknown")

    def type_text(self, value, cancelled):
        encoded = value["text"].encode("utf-16-le", "surrogatepass")
        for offset in range(0, len(encoded), 512):
            packets = []
            for index in range(offset, min(offset + 512, len(encoded)), 2):
                code_unit = encoded[index] | (encoded[index + 1] << 8)
                down = self.inputs.INPUT(1, self.inputs._U(ki=self.inputs.KEYBDINPUT(0, code_unit, 4, 0, 0)))
                up = self.inputs.INPUT(1, self.inputs._U(ki=self.inputs.KEYBDINPUT(0, code_unit, 6, 0, 0)))
                packets.extend((down, up))
            self.check_cancelled(cancelled)
            try:
                self.require_keyboard(value)
            except DesktopError as error:
                if offset:
                    raise DesktopError("action_outcome_unknown") from error
                raise
            try:
                self.inputs._raw(*packets)
            except OSError as error:
                # SendInput may have accepted a prefix, including a down without its up.
                # Keep every possible release until it is acknowledged, including across stop calls.
                self.pending_unicode_key_ups.extend(packets[1::2])
                raise DesktopError("action_outcome_unknown") from error
