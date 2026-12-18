# Copyright The Open Forge contributors.
import json
import time
import unicodedata
import uuid
from dataclasses import dataclass

from windows import DesktopError, TASKBAR_CLASSES

MAX_NODES = 256
MAX_LINES = 120
MAX_DEPTH = 12
SNAPSHOT_SECONDS = 1.2
UIA_E_NOTSUPPORTED = 0x80040204
TASKBAR_SEARCH_IDS = frozenset({"searchbutton", "searchbox", "searchboxbutton"})
STALE_ELEMENT_CODES = frozenset({0x80040201, 0x80010108})  # UIA_E_ELEMENTNOTAVAILABLE, RPC_E_DISCONNECTED
RECT_TOLERANCE = 4
# Shell surfaces whose target handle is a shell child window rather than a foregroundable top-level window.
SHELL_SURFACES = frozenset({"taskbar", "desktop"})
TARGET_ROLES = frozenset({"button", "check box", "combo box", "data item", "document", "edit", "hyperlink",
    "list", "list item", "menu item", "radio button", "scroll bar", "slider", "split button", "spinner",
    "tab item", "table", "tree", "tree item"})


def desktop_label(value, limit=160):
    value = "".join(ch if unicodedata.category(ch)[0] != "C" else " " for ch in str(value or "")[: limit * 2])
    return json.dumps(" ".join(value.split())[:limit], ensure_ascii=False)


@dataclass(frozen=True)
class Element:
    runtime_id: tuple
    role: str
    name: str
    rect: tuple
    protected: bool | None
    enabled: bool
    offscreen: bool
    focused: bool
    automation_id: str = ""
    name_display_only: bool = False


def targetable(element):
    return element.protected is False and element.enabled and not element.offscreen


def same_target(previous, current, tolerance=RECT_TOLERANCE):
    """Compare identity fields only; focus, visibility and small geometry jitter are not identity changes."""
    if previous.runtime_id != current.runtime_id or previous.role != current.role or previous.name != current.name:
        return False
    if previous.protected != current.protected:
        return False
    return all(abs(before - after) <= tolerance for before, after in zip(previous.rect, current.rect))


class BudgetExceeded(Exception):
    pass


class ScanBudget:
    def __init__(self, cancelled, clock):
        self.cancelled = cancelled
        self.clock = clock
        self.deadline = clock() + SNAPSHOT_SECONDS

    def checkpoint(self):
        if self.cancelled.is_set():
            raise DesktopError("cancelled")
        if self.clock() >= self.deadline:
            raise BudgetExceeded()

    def read(self, fn, *args):
        self.checkpoint()
        result = fn(*args)
        self.checkpoint()
        return result


class UiSnapshots:
    """The issued references are valid only in one window instance and one observed revision."""

    def __init__(self, api, windows, clock=time.monotonic):
        self.api = api
        self.windows = windows
        self.clock = clock
        self.current = None
        self.retired = None

    def take_current(self):
        saved = self.current
        self.current = None
        return saved

    def observe(self, target, cancelled):
        self.current = None
        self.retired = None
        budget = ScanBudget(cancelled, self.clock)
        refs, lines, visited = {}, [], set()
        clipped = False
        try:
            desktop_icon_view = self._is_desktop_icon_view(target)
            root = budget.read(self.api.root, int(target["hwnd"]))
            pending = [(root, 0)] if root is not None else []
            count = 0
            while pending and count < MAX_NODES and len(lines) < MAX_LINES:
                node, depth = pending.pop()
                count += 1
                icon_view = desktop_icon_view and depth > 0
                data = budget.read(self.api.describe, node, budget.checkpoint, icon_view)
                if data.runtime_id and data.runtime_id in visited:
                    clipped = True
                    continue
                if data.runtime_id:
                    visited.add(data.runtime_id)
                if depth:
                    sibling = budget.read(self.api.sibling, node)
                    if sibling is not None:
                        pending.append((sibling, depth))
                if data.offscreen:
                    continue
                # Never read a value; report presence of password fields without a targetable id.
                if data.protected is True:
                    lines.append(f"{'  ' * depth}{data.role} [protected]")
                    continue
                label = data.name if data.protected is False or data.name_display_only else ""
                if label or data.role in TARGET_ROLES:
                    identity = len(refs) + 1
                    left, top, right, bottom = data.rect
                    if data.role in TARGET_ROLES and data.protected is False and data.runtime_id and data.enabled and right > left and bottom > top:
                        refs[identity] = (node, data, icon_view)
                        prefix = f"{identity} "
                    else:
                        prefix = ""
                    state = (" [unnamed]" if not label else "") + (" [focused]" if data.focused else "") + (" [disabled]" if not data.enabled else "")
                    lines.append(f"{'  ' * depth}{prefix}{data.role} {desktop_label(label)}{state}")
                if depth < MAX_DEPTH and not (data.protected is None and data.role == "edit"):
                    child = budget.read(self.api.child, node)
                    if child is not None:
                        pending.append((child, depth + 1))
                elif depth >= MAX_DEPTH:
                    clipped = True
            clipped = clipped or bool(pending)
        except BudgetExceeded:
            clipped = True
        except DesktopError:
            raise
        except Exception as error:
            raise DesktopError("uia_unavailable") from error
        if not lines:
            raise DesktopError("uia_unavailable")
        self.windows.validate_observation_target(target)
        revision = uuid.uuid4().hex
        self.current = (revision, target, root, refs)
        summary = "\nSnapshot truncated. Use a screenshot if the target is not listed." if clipped else ""
        if not refs:
            summary += "\nNo usable UI elements. Use a screenshot for this surface."
        elif "[unnamed]" in "\n".join(lines):
            summary += "\nUnnamed controls need visual localization. Use a fresh screenshot and point tools if the selected model receives images; otherwise report the limitation."
        return f"UIA snapshotId={revision}; window={desktop_label(target['title'])}\n" + "\n".join(lines) + summary

    def _is_desktop_icon_view(self, target):
        # The name exception is limited to the observed Explorer desktop icon view, never to every list item.
        if target.get("surface") != "desktop" or target.get("className") != "SHELLDLL_DefView":
            return False
        try:
            self.windows.validate_observation_target(target)
        except DesktopError:
            return False
        return self.windows.shell_handle("desktop") == int(target["hwnd"])

    def act(self, saved, value, cancelled):
        if saved is None:
            if self.retired is not None and self.retired == value["snapshotId"]:
                raise DesktopError("snapshot_consumed")
            raise DesktopError("stale_reference")
        if saved[0] != value["snapshotId"]:
            raise DesktopError("stale_reference")
        revision, target, root, refs = saved
        if value["element"] not in refs:
            raise DesktopError("stale_reference")
        # Shell surfaces are validated as their explicit shell handle rather than by foreground ownership:
        # the desktop icon view is a child of the shell window and is never GetForegroundWindow() itself,
        # and Vetta stays in front during a read-only UIA snapshot. Every element is still revalidated live.
        surface = target.get("surface")
        taskbar = surface == "taskbar" or target["className"] in TASKBAR_CLASSES
        foreground = surface not in SHELL_SURFACES
        self.windows.validate_observation_target(target, require_foreground=foreground)
        node, previous, desktop_icon_view = refs[value["element"]]
        if taskbar and (value["action"] != "click" or previous.automation_id.lower() not in TASKBAR_SEARCH_IDS):
            raise DesktopError("uia_pattern_unavailable")
        budget = ScanBudget(cancelled, self.clock)
        try:
            current = budget.read(self.api.describe, node, budget.checkpoint, desktop_icon_view)
            if not same_target(previous, current) or not targetable(current):
                raise DesktopError("stale_reference")
            perform = budget.read(self.api.prepare, node, value, budget.checkpoint)
            if perform is None:
                raise DesktopError("uia_pattern_unavailable")
            # Pattern acquisition is itself a provider call; it may outlive the element it was queried for.
            after = budget.read(self.api.describe, node, budget.checkpoint, desktop_icon_view)
            if not same_target(current, after) or not targetable(after):
                raise DesktopError("stale_reference")
            ancestor = node
            for _ in range(MAX_DEPTH + 1):
                if budget.read(self.api.same, ancestor, root):
                    break
                ancestor = budget.read(self.api.parent, ancestor)
                if ancestor is None:
                    raise DesktopError("stale_reference")
            else:
                raise DesktopError("stale_reference")
        except DesktopError:
            raise
        except Exception as error:
            hresult = getattr(error, "hresult", 0)
            stale = isinstance(hresult, int) and (hresult & 0xffffffff) in STALE_ELEMENT_CODES
            raise DesktopError("stale_reference" if stale else "uia_unavailable") from error
        self.windows.validate_observation_target(target, require_foreground=foreground)
        if cancelled.is_set():
            raise DesktopError("cancelled")
        try:
            perform()
        except Exception as error:
            # The provider may have applied the action before failing. Never inject a second action,
            # and retire this snapshot so a retry needs a fresh observation.
            self.retired = revision
            self.current = None
            raise DesktopError("action_outcome_unknown") from error


class WindowsUia:
    """Created and disposed by the same desktop worker thread."""

    def __init__(self):
        import comtypes

        self.comtypes = comtypes
        comtypes.CoInitializeEx(comtypes.COINIT_MULTITHREADED)
        try:
            import uiautomation as auto
            from uiautomation.uiautomation import _AutomationClient
            from winhands.uia import role_name

            self.auto = auto
            self.role_name = role_name
            self.client_type = _AutomationClient
            self.client = _AutomationClient.instance()
            try:
                core = self.client.UIAutomationCore
                # The legacy CUIAutomation object used by the bundled adapter need not expose IUIAutomation2.
                timed = comtypes.client.CreateObject(core.CUIAutomation8, interface=core.IUIAutomation2)
                timed.ConnectionTimeout = 500
                timed.TransactionTimeout = 750
                walker = timed.ControlViewWalker
                self.client.IUIAutomation = timed
                self.client.ViewWalker = walker
            except (AttributeError, comtypes.COMError):
                pass  # Monotonic traversal budget and host stop timeout still apply.
        except BaseException:
            comtypes.CoUninitialize()
            raise

    def close(self):
        self.client_type._instance = None
        self.client = None
        self.comtypes.CoUninitialize()

    def root(self, hwnd):
        return self.auto.ControlFromHandle(hwnd)

    def describe(self, control, check, desktop_icon_view=False):
        check()
        password = control.GetPropertyValueEx(30019, True)  # IsPassword, without provider default
        if type(password) is not bool:
            password = None
        check()
        role = self.role_name(control.ControlTypeName)
        if password is True:
            return Element((), role, "", (0, 0, 0, 0), True, False, False, False)
        check()
        rect = control.BoundingRectangle
        check()
        rid = tuple(control.GetRuntimeId() or ())
        check()
        name_display_only = password is None and desktop_icon_view and control.ControlTypeName == "ListItemControl"
        name = (control.Name or "")[:320] if password is False or name_display_only else ""
        check()
        enabled = bool(control.IsEnabled)
        check()
        offscreen = bool(control.IsOffscreen)
        check()
        focused = bool(control.HasKeyboardFocus)
        check()
        automation_id = (control.AutomationId or "")[:128]
        return Element(rid, role, name, (rect.left, rect.top, rect.right, rect.bottom), password, enabled, offscreen, focused, automation_id, name_display_only)

    def child(self, control):
        return control.GetFirstChildControl()

    def sibling(self, control):
        return control.GetNextSiblingControl()

    def parent(self, control):
        return control.GetParentControl()

    def same(self, first, second):
        return self.auto.ControlsAreSame(first, second)

    def pattern(self, control, pattern_name):
        try:
            value = control.Element.GetCurrentPattern(getattr(self.auto.PatternId, pattern_name))
            return value.QueryInterface(getattr(self.client.UIAutomationCore, f"IUIAutomation{pattern_name}")) if value else None
        except self.comtypes.COMError as error:
            if error.hresult & 0xffffffff == UIA_E_NOTSUPPORTED:
                return None
            raise

    def prepare(self, control, value, check):
        action = value["action"]
        if action == "click":
            for name, method in (("InvokePattern", "Invoke"), ("TogglePattern", "Toggle"), ("SelectionItemPattern", "Select")):
                check()
                pattern = self.pattern(control, name)
                if pattern is not None:
                    return getattr(pattern, method)
        elif action == "type":
            check()
            pattern = self.pattern(control, "ValuePattern")
            check()
            if pattern is not None and not pattern.CurrentIsReadOnly:
                return lambda: pattern.SetValue(value["text"])
        elif action == "scroll":
            if value["amount"] == 0:
                raise DesktopError("invalid_scroll_amount")
            check()
            pattern = self.pattern(control, "ScrollPattern")
            check()
            if pattern is not None and pattern.CurrentVerticallyScrollable:
                amplitudes = self.auto.ScrollAmount
                amount = value["amount"]
                vertical = amplitudes.SmallDecrement if amount == 1 else amplitudes.LargeDecrement if amount > 1 else amplitudes.SmallIncrement if amount == -1 else amplitudes.LargeIncrement
                return lambda: pattern.Scroll(amplitudes.NoAmount, vertical)
        return None
