# Copyright The Open Forge contributors.
import base64
import json
import time
import uuid
from uia_snapshot import REFERENCE_SECONDS, UiSnapshots, desktop_label
from windows import DesktopError

MODIFIER_SCANS = {"shift": 42, "ctrl": 29, "alt": 56}
MODIFIER_NAMES = tuple(MODIFIER_SCANS)
BUTTON_NAMES = ("left", "right", "middle")
DRAG_STEPS = 6
DRAG_STEP_SECONDS = 0.012
PRE_DISPATCH_TIMEOUT = 0.02


def validate_window(target):
    fields = {"id", "hwnd", "pid", "started", "instance", "className", "exe", "title", "hidden", "showCommand"}
    if not isinstance(target, dict) or set(target) != fields or not isinstance(target["hidden"], bool):
        raise DesktopError("invalid_input")
    if not all(isinstance(target[key], str) and len(target[key]) <= 4096 for key in ("id", "hwnd", "started", "instance", "className", "exe", "title")):
        raise DesktopError("invalid_input")
    if not target["hwnd"].isdigit() or type(target["pid"]) is not int or target["pid"] < 1 or type(target["showCommand"]) is not int or not 0 <= target["showCommand"] <= 11:
        raise DesktopError("invalid_input")


def is_int(value):
    return type(value) is int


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
        if not isinstance(action, str) or action not in ("observe", "snapshot", "list_windows", "focus_window",
                                                          "click", "press", "type", "scroll", "drag"):
            raise DesktopError("invalid_input")
        element_form = "snapshotId" in value or "element" in value
        allowed_fields = {
            "observe": ({"action"},),
            "snapshot": ({"action"}, {"action", "window"}),
            "list_windows": ({"action"},),
            "focus_window": ({"action", "window"},),
            "press": ({"action", "keys"}, {"action", "keys", "target"}),
            "type": (({"action", "text", "snapshotId", "element"} if element_form else {"action", "text"}, {"action", "text", "target"})),
        }
        if action in ("observe", "snapshot", "list_windows", "focus_window", "press", "type"):
            if set(value) not in allowed_fields[action]:
                raise DesktopError("invalid_input")
        elif action == "click":
            allowed = ({"action", "snapshotId", "element"}, {"action", "snapshotId", "element", "count"}
                       if element_form else {"action", "revision", "x", "y"} | ({"count"} if "count" in value else set())
                       | ({"button"} if "button" in value else set()) | ({"modifiers"} if "modifiers" in value else set()))
            if element_form:
                if set(value) not in ({"action", "snapshotId", "element"}, {"action", "snapshotId", "element", "count"}):
                    raise DesktopError("invalid_input")
            elif not {"action", "revision", "x", "y"} <= set(value) or not set(value) <= {"action", "revision", "x", "y", "count", "button", "modifiers"}:
                raise DesktopError("invalid_input")
        elif action == "scroll":
            if element_form:
                if set(value) != {"action", "snapshotId", "element", "amount"}:
                    raise DesktopError("invalid_input")
            elif not {"action", "revision", "x", "y", "amount"} <= set(value) or not set(value) <= {"action", "revision", "x", "y", "amount", "modifiers"}:
                raise DesktopError("invalid_input")
        elif action == "drag":
            if not {"action", "revision", "fromX", "fromY", "toX", "toY"} <= set(value) or not set(value) <= {"action", "revision", "fromX", "fromY", "toX", "toY", "button", "modifiers"}:
                raise DesktopError("invalid_input")
        if op == "prepare_input" and (action not in {"click", "scroll", "press", "type", "drag"} or element_form):
            raise DesktopError("invalid_input")
        for key in ("revision", "snapshotId", "keys", "window", "target"):
            if key in value and not (isinstance(value[key], str) and 1 <= len(value[key]) <= 128):
                raise DesktopError("invalid_input")
        if "text" in value and not (isinstance(value["text"], str) and len(value["text"].encode("utf-16-le", "surrogatepass")) <= 32768):
            raise DesktopError("invalid_input")
        for key in ("x", "y", "fromX", "fromY", "toX", "toY", "amount", "element", "count"):
            if key in value and not is_int(value[key]):
                raise DesktopError("invalid_input")
        if "element" in value and not 1 <= value["element"] <= 256:
            raise DesktopError("invalid_input")
        if "count" in value and (value["count"] not in (1, 2) or (element_form and value["count"] != 1)):
            raise DesktopError("invalid_input")
        if "amount" in value and (not -120 <= value["amount"] <= 120 or value["amount"] == 0):
            raise DesktopError("invalid_scroll_amount" if value["amount"] == 0 else "invalid_input")
        if "button" in value and value["button"] not in BUTTON_NAMES:
            raise DesktopError("invalid_input")
        if "modifiers" in value:
            modifiers = value["modifiers"]
            if not isinstance(modifiers, list) or len(modifiers) > len(MODIFIER_NAMES) or len(set(modifiers)) != len(modifiers) or any(item not in MODIFIER_SCANS for item in modifiers):
                raise DesktopError("invalid_input")
        if action == "click" and "count" in value and value["count"] == 2 and value.get("button", "left") != "left":
            raise DesktopError("invalid_input")
    return command


def reject_unsafe_scans(scans):
    if set(scans) & {0xE05B, 0xE05C} or (set(scans) & {0x38, 0xE038} and set(scans) & {0x0F, 0x01}):
        raise DesktopError("unsafe_keyboard_shortcut")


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
        self.release_tokens(self.inputs.held)

    def release_tokens(self, tokens):
        if self.inputs is None:
            return
        failures = []
        for kind, value in tuple(tokens):
            try:
                packet = self.inputs.mouse_input(flags=self.inputs.BTN[value][1]) if kind == "btn" else self.inputs.key_input(value, up=True)
                self.inputs._raw(packet)
                tokens.discard((kind, value))
                self.inputs.held.discard((kind, value))
            except (OSError, KeyError) as error:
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
            self.validate_gesture(value)
            if value["action"] == "drag":
                _, start, _ = self.drag_points(value, self.shot)
                point = start
            else:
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
        self.validate_gesture(value)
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
        current = self.uia.current
        return {"ok": True, "text": text, **({"observationId": current[0]} if current else {})}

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
            f"virtual desktop origin=({bounds[0]},{bounds[1]}). Image is in this tool result, not a file. "
            "Use screenshot-local coordinates for mouse actions only if the image is present in the model request you receive. "
            f"{self.foreground_text()}{self.keyboard_observation()}"
        )
        self.check_cancelled(cancelled)
        return {"ok": True, "text": text, "observationId": revision, "image": {"data": base64.b64encode(image).decode("ascii"), "mimeType": "image/png"}}

    def screenshot_time_valid(self, shot):
        return bool(shot) and time.monotonic() - shot["time"] <= REFERENCE_SECONDS

    def map_point(self, shot, x, y):
        width, height = shot["size"]
        if not (0 <= x < width and 0 <= y < height):
            raise DesktopError("coordinates_out_of_range")
        left, top, right, bottom = shot["bounds"]
        return left + round(x * (right - left) / width), top + round(y * (bottom - top) / height)

    def validate_shot(self, value, shot):
        if not shot or value.get("revision") != shot["revision"] or not self.screenshot_time_valid(shot):
            raise DesktopError("screenshot_expired")
        if shot["bounds"] != self.windows.desktop_bounds() or shot["surface"] != self.windows.screen_windows():
            raise DesktopError("screenshot_expired")
        return shot["bounds"]

    def screenshot_point(self, value, shot):
        bounds = self.validate_shot(value, shot)
        return bounds, self.map_point(shot, value["x"], value["y"])

    def drag_points(self, value, shot):
        bounds = self.validate_shot(value, shot)
        start = self.map_point(shot, value["fromX"], value["fromY"])
        end = self.map_point(shot, value["toX"], value["toY"])
        return bounds, start, end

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
            reject_unsafe_scans(scans)
        elif not value["text"]:
            raise DesktopError("invalid_input")
        self.require_keyboard(value)

    def modifier_scans(self, value):
        return [MODIFIER_SCANS[name] for name in value.get("modifiers", [])]

    def validate_gesture(self, value):
        self.load()
        button = value.get("button", "left")
        if button not in BUTTON_NAMES or button not in getattr(self.inputs, "BTN", {}):
            raise DesktopError("invalid_input")
        count = value.get("count", 1)
        if count not in (1, 2) or (count == 2 and button != "left"):
            raise DesktopError("invalid_input")
        scans = self.modifier_scans(value)
        reject_unsafe_scans(scans)

    def user_holds_key(self, scan):
        checker = getattr(self.inputs, "is_key_down", None)
        if not callable(checker):
            return False
        try:
            return bool(checker(scan))
        except Exception:
            return False

    def reusable_modifiers(self, value):
        injected = [scan for scan in self.modifier_scans(value) if not self.user_holds_key(scan)]
        return injected

    def column_row(self, bounds, x, y):
        left, top, right, bottom = bounds
        return ((x - left) * 65536 + 32768) // (right - left), ((y - top) * 65536 + 32768) // (bottom - top)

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
        if action == "drag":
            bounds, start, end = self.drag_points(value, shot)
            self.check_cancelled(cancelled)
            try:
                self.windows.guard_input_target(start)
            except DesktopError as error:
                raise DesktopError("screenshot_expired") from error
            self.drag_action(value, bounds, start, end, cancelled)
            return
        bounds, (x, y) = self.screenshot_point(value, shot)
        self.check_cancelled(cancelled)
        try:
            self.windows.guard_input_target((x, y))
        except DesktopError as error:
            raise DesktopError("screenshot_expired") from error
        self.pointer_action(value, bounds, x, y)

    def pointer_action(self, value, bounds, x, y):
        px, py = self.column_row(bounds, x, y)
        absolute_move = 1 | 16384 | 32768
        button = value.get("button", "left")
        injected = self.reusable_modifiers(value)
        down_packets = [self.inputs.key_input(scan) for scan in injected]
        up_packets = [self.inputs.key_input(scan, up=True) for scan in reversed(injected)]
        held = {("key", scan) for scan in injected}
        if value["action"] == "scroll":
            packet = self.inputs.mouse_input(px, py, flags=absolute_move | 2048, data=120 * value["amount"])
            self.inputs.held.update(held)
            try:
                self.inputs._raw(*down_packets, packet, *up_packets)
                self.inputs.held.difference_update(held)
            except OSError as error:
                raise DesktopError("action_outcome_unknown") from error
            return
        down, up = self.inputs.BTN[button]
        count = value.get("count", 1)
        click = (
            self.inputs.mouse_input(px, py, flags=absolute_move | down),
            self.inputs.mouse_input(px, py, flags=absolute_move | up),
        )
        held.add(("btn", button))
        self.inputs.held.update(held)
        try:
            self.inputs._raw(*down_packets, *(click * count), *up_packets)
            self.inputs.held.difference_update(held)
        except OSError:
            raise DesktopError("action_outcome_unknown")

    def wait_step(self, cancelled):
        deadline = time.monotonic() + DRAG_STEP_SECONDS
        while True:
            self.check_cancelled(cancelled)
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                return
            time.sleep(min(remaining, PRE_DISPATCH_TIMEOUT))

    def drag_action(self, value, bounds, start, end, cancelled):
        px, py = self.column_row(bounds, end[0], end[1])
        button = value.get("button", "left")
        down, up = self.inputs.BTN[button]
        injected = self.reusable_modifiers(value)
        down_packets = [self.inputs.key_input(scan) for scan in injected]
        up_packets = [self.inputs.key_input(scan, up=True) for scan in reversed(injected)]
        held = {("key", scan) for scan in injected}
        held.add(("btn", button))
        started = False
        completed = 0
        total = DRAG_STEPS + 2
        foreground = self.windows.foreground_status().get("hwnd")
        try:
            start_px, start_py = self.column_row(bounds, start[0], start[1])
            self.inputs.held.update(held)
            self.inputs._raw(
                self.inputs.mouse_input(start_px, start_py, flags=1 | 16384 | 32768),
                *down_packets,
                self.inputs.mouse_input(start_px, start_py, flags=1 | 16384 | 32768 | down),
            )
            started = True
            completed = 1
            start_x, start_y = start
            end_x, end_y = end
            for step in range(1, DRAG_STEPS + 1):
                self.check_cancelled(cancelled)
                mid_x = round(start_x + (end_x - start_x) * step / DRAG_STEPS)
                mid_y = round(start_y + (end_y - start_y) * step / DRAG_STEPS)
                try:
                    self.windows.guard_input_target((mid_x, mid_y))
                except DesktopError:
                    raise DesktopError("action_outcome_unknown", progress=(completed - 1, total))
                if self.windows.foreground_status().get("hwnd") != foreground:
                    raise DesktopError("action_outcome_unknown", progress=(completed, total))
                mx, my = self.column_row(bounds, mid_x, mid_y)
                self.inputs._raw(self.inputs.mouse_input(mx, my, flags=1 | 16384 | 32768))
                completed += 1
                self.wait_step(cancelled)
            self.inputs._raw(self.inputs.mouse_input(flags=up))
            self.inputs.held.discard(("btn", button))
            held.discard(("btn", button))
            completed += 1
            if up_packets:
                self.inputs._raw(*up_packets)
                self.inputs.held.difference_update({("key", scan) for scan in injected})
                held.difference_update({("key", scan) for scan in injected})
            else:
                self.inputs.held.difference_update(held)
                held.clear()
            completed += 1
        except DesktopError as error:
            if started:
                raise DesktopError("action_outcome_unknown", progress=(completed, total)) from error
            raise
        except OSError as error:
            raise DesktopError("action_outcome_unknown", progress=(completed, total)) from error
        finally:
            try:
                self.release_tokens(held)
            except DesktopError:
                raise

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
