# Copyright The Open Forge contributors.
import ctypes as C
from ctypes import wintypes as W
import hashlib
import io
import json
import secrets

INSTANCE_PROPERTY = "OpenForge.ComputerUse.WindowInstance.v1"
ENUM_WINDOWS_PROC = C.WINFUNCTYPE(W.BOOL, W.HWND, W.LPARAM)
WINDOW_LIMIT = 64
TASKBAR_CLASSES = {"Shell_TrayWnd", "Shell_SecondaryTrayWnd"}


class DesktopError(Exception):
    def __init__(self, message, progress=None):
        super().__init__(message)
        self.progress = progress


class Placement(C.Structure):
    _fields_ = [("length", W.UINT), ("flags", W.UINT), ("showCmd", W.UINT),
                ("minPosition", W.POINT), ("maxPosition", W.POINT), ("normalPosition", W.RECT)]


class GuiThreadInfo(C.Structure):
    _fields_ = [("cbSize", W.DWORD), ("flags", W.DWORD), ("hwndActive", W.HWND), ("hwndFocus", W.HWND),
                ("hwndCapture", W.HWND), ("hwndMenuOwner", W.HWND), ("hwndMoveSize", W.HWND),
                ("hwndCaret", W.HWND), ("rcCaret", W.RECT)]


class Windows:
    def __init__(self, host_pid=None):
        self.host_pid = host_pid
        self.user = C.WinDLL("user32", use_last_error=True)
        self.kernel = C.WinDLL("kernel32", use_last_error=True)
        self.imm = C.WinDLL("imm32", use_last_error=True)
        self.user.GetForegroundWindow.argtypes = []
        self.user.GetForegroundWindow.restype = W.HWND
        self.user.GetShellWindow.argtypes = []
        self.user.GetShellWindow.restype = W.HWND
        self.user.FindWindowW.argtypes = [W.LPCWSTR, W.LPCWSTR]
        self.user.FindWindowW.restype = W.HWND
        self.user.FindWindowExW.argtypes = [W.HWND, W.HWND, W.LPCWSTR, W.LPCWSTR]
        self.user.FindWindowExW.restype = W.HWND
        self.user.GetGUIThreadInfo.argtypes = [W.DWORD, C.POINTER(GuiThreadInfo)]
        self.imm.ImmGetDefaultIMEWnd.argtypes = [W.HWND]
        self.imm.ImmGetDefaultIMEWnd.restype = W.HWND
        self.user.SendMessageTimeoutW.argtypes = [W.HWND, W.UINT, W.WPARAM, W.LPARAM, W.UINT, W.UINT, C.POINTER(C.c_size_t)]
        self.user.SendMessageTimeoutW.restype = W.LPARAM
        for name in ("IsWindow", "IsWindowVisible"):
            getattr(self.user, name).argtypes = [W.HWND]
        self.user.IsIconic.argtypes = [W.HWND]
        self.user.SetForegroundWindow.argtypes = [W.HWND]
        self.user.EnumWindows.argtypes = [ENUM_WINDOWS_PROC, W.LPARAM]
        self.user.WindowFromPoint.argtypes = [W.POINT]
        self.user.WindowFromPoint.restype = W.HWND
        self.user.GetAncestor.argtypes = [W.HWND, W.UINT]
        self.user.GetAncestor.restype = W.HWND
        self.user.GetWindowRect.argtypes = [W.HWND, C.POINTER(W.RECT)]
        self.user.GetWindowPlacement.argtypes = [W.HWND, C.POINTER(Placement)]
        self.user.GetWindowThreadProcessId.argtypes = [W.HWND, C.POINTER(W.DWORD)]
        self.user.GetWindowThreadProcessId.restype = W.DWORD
        self.user.GetWindowTextW.argtypes = [W.HWND, W.LPWSTR, C.c_int]
        self.user.GetClassNameW.argtypes = [W.HWND, W.LPWSTR, C.c_int]
        self.user.ShowWindow.argtypes = [W.HWND, C.c_int]
        self.user.GetPropW.argtypes = [W.HWND, W.LPCWSTR]
        self.user.GetPropW.restype = W.HANDLE
        self.user.SetPropW.argtypes = [W.HWND, W.LPCWSTR, W.HANDLE]
        self.user.SetPropW.restype = W.BOOL
        self.kernel.OpenProcess.argtypes = [W.DWORD, W.BOOL, W.DWORD]
        self.kernel.OpenProcess.restype = W.HANDLE
        self.kernel.CloseHandle.argtypes = [W.HANDLE]
        self.kernel.GetProcessTimes.argtypes = [W.HANDLE, *([C.POINTER(W.FILETIME)] * 4)]
        self.kernel.QueryFullProcessImageNameW.argtypes = [W.HANDLE, W.DWORD, W.LPWSTR, C.POINTER(W.DWORD)]
        try:
            self.user.SetProcessDpiAwarenessContext(C.c_void_p(-4))
        except OSError:
            pass

    def window_title(self, hwnd):
        title = C.create_unicode_buffer(4096)
        self.user.GetWindowTextW(hwnd, title, len(title))
        return title.value

    def window_class(self, hwnd):
        cls = C.create_unicode_buffer(256)
        self.user.GetClassNameW(hwnd, cls, len(cls))
        return cls.value

    def process_exe(self, process):
        path, length = C.create_unicode_buffer(4096), W.DWORD(4096)
        if not self.kernel.QueryFullProcessImageNameW(process, 0, path, C.byref(length)):
            raise DesktopError("window_access_denied")
        return path.value

    def default_ime_status(self, hwnd):
        # ImmGetContext cannot read another process's HIMC. Query its thread's
        # default IME window instead, without hanging on an unresponsive app.
        ime_window = self.imm.ImmGetDefaultIMEWnd(hwnd)
        if not ime_window:
            return "unknown"
        opened = C.c_size_t()
        # WM_IME_CONTROL / IMC_GETOPENSTATUS; SMTO_ABORTIFHUNG | SMTO_ERRORONEXIT.
        replied = self.user.SendMessageTimeoutW(ime_window, 0x0283, 0x0005, 0, 0x0022, 100, C.byref(opened))
        return ("open" if opened.value else "closed") if replied else "unknown"

    def foreground_status(self):
        unknown = {"hwnd": None, "title": None, "exe": None, "ime": "unknown"}
        try:
            hwnd = self.user.GetForegroundWindow()
            if not hwnd:
                return unknown
            status = {**unknown, "hwnd": str(hwnd), "title": self.window_title(hwnd)}
            pid = W.DWORD()
            thread = self.user.GetWindowThreadProcessId(hwnd, C.byref(pid))
            if thread:
                try:
                    process = self.kernel.OpenProcess(0x1000, False, pid.value)
                    if process:
                        try:
                            status["exe"] = self.process_exe(process)
                        finally:
                            self.kernel.CloseHandle(process)
                except (OSError, DesktopError):
                    pass  # Diagnostic access denial must not fail an already completed input.
                try:
                    status["ime"] = self.default_ime_status(hwnd)
                except OSError:
                    pass
            # A focus switch during the query must not attach the old IME to a new foreground.
            return status if self.user.GetForegroundWindow() == hwnd else unknown
        except OSError:
            return unknown

    def identity(self, hwnd, create=True):
        hwnd = int(hwnd)
        if not self.user.IsWindow(hwnd):
            raise DesktopError("stale_target")
        pid = W.DWORD()
        self.user.GetWindowThreadProcessId(hwnd, C.byref(pid))
        process = self.kernel.OpenProcess(0x1000, False, pid.value)
        if not process:
            raise DesktopError("window_access_denied")
        try:
            instance = self.user.GetPropW(hwnd, INSTANCE_PROPERTY)
            if not instance:
                if not create:
                    raise DesktopError("stale_target")
                instance = secrets.randbits(63) or 1
                # Window properties disappear with the HWND instance, unlike process identity.
                if not self.user.SetPropW(hwnd, INSTANCE_PROPERTY, instance):
                    raise DesktopError("window_access_denied")
            creation, exit_time, kernel, user = (W.FILETIME() for _ in range(4))
            if not self.kernel.GetProcessTimes(process, C.byref(creation), C.byref(exit_time), C.byref(kernel), C.byref(user)):
                raise DesktopError("window_access_denied")
            path = self.process_exe(process)
            title, cls = self.window_title(hwnd), self.window_class(hwnd)
            placement = Placement()
            placement.length = C.sizeof(placement)
            if not self.user.GetWindowPlacement(hwnd, C.byref(placement)):
                raise DesktopError("stale_target")
            started = str((creation.dwHighDateTime << 32) | creation.dwLowDateTime)
            if self.user.GetPropW(hwnd, INSTANCE_PROPERTY) != instance:
                raise DesktopError("stale_target")
            fields = [str(hwnd), pid.value, started, cls, path.lower(), str(instance)]
            return {"id": hashlib.sha256(json.dumps(fields).encode()).hexdigest()[:32],
                    "hwnd": str(hwnd), "pid": pid.value, "started": started, "instance": str(instance), "className": cls,
                    "exe": path, "title": title, "hidden": not bool(self.user.IsWindowVisible(hwnd)),
                    "showCommand": placement.showCmd}
        finally:
            self.kernel.CloseHandle(process)

    def validate(self, target):
        actual = self.identity(target["hwnd"], create=False)
        if any(actual[key] != target[key] for key in ("id", "hwnd", "pid", "started", "instance", "className", "exe")):
            raise DesktopError("stale_target")
        return actual

    def belongs_to_host(self, hwnd):
        if not hwnd or self.host_pid is None:
            return False
        pid = W.DWORD()
        self.user.GetWindowThreadProcessId(hwnd, C.byref(pid))
        return pid.value == self.host_pid

    def observation_target(self, hwnd=None):
        hwnd = int(hwnd) if hwnd is not None else self.user.GetForegroundWindow()
        if not hwnd or self.belongs_to_host(hwnd) or not self.user.IsWindowVisible(hwnd) or self.user.IsIconic(hwnd):
            raise DesktopError("no_external_window")
        return self.identity(hwnd)

    def shell_handle(self, surface):
        if surface == "taskbar":
            return self.user.FindWindowW("Shell_TrayWnd", None)
        shell = self.user.GetShellWindow()
        if not shell:
            return None
        view = self.user.FindWindowExW(shell, None, "SHELLDLL_DefView", None)
        if view:
            return view
        # Explorer can reparent the desktop icon view under a WorkerW (e.g. slideshow).
        worker = None
        for _ in range(WINDOW_LIMIT):
            worker = self.user.FindWindowExW(None, worker, "WorkerW", None)
            if not worker:
                break
            view = self.user.FindWindowExW(worker, None, "SHELLDLL_DefView", None)
            if view:
                return view
        return shell

    def shell_target(self, surface):
        hwnd = self.shell_handle(surface)
        if not hwnd:
            raise DesktopError("shell_surface_unavailable")
        return {**self.observation_target(hwnd), "surface": surface, "title": surface}

    def validate_observation_target(self, target, require_foreground=False):
        hwnd = int(target["hwnd"])
        try:
            actual = self.validate(target)
            if "surface" in target and self.shell_handle(target["surface"]) != hwnd:
                raise DesktopError("stale_reference")
            if self.belongs_to_host(hwnd) or actual["hidden"] or (require_foreground and (
                self.user.IsIconic(hwnd) or self.user.GetForegroundWindow() != hwnd
            )):
                raise DesktopError("stale_reference")
            return actual
        except DesktopError as error:
            raise DesktopError("stale_reference") from error

    def list_windows(self):
        targets = []
        visited = 0

        @ENUM_WINDOWS_PROC
        def collect(hwnd, _):
            nonlocal visited
            visited += 1
            if self.user.IsWindowVisible(hwnd) and not self.belongs_to_host(hwnd):
                try:
                    targets.append(self.identity(hwnd))
                except DesktopError:
                    pass
            return visited < 256 and len(targets) < WINDOW_LIMIT

        self.user.EnumWindows(collect, 0)
        return targets

    def focus_window(self, target):
        self.validate_observation_target(target)
        hwnd = int(target["hwnd"])
        if self.user.GetForegroundWindow() == hwnd and not self.user.IsIconic(hwnd):
            return
        minimized = bool(self.user.IsIconic(hwnd))
        if minimized:
            self.user.ShowWindow(hwnd, 9)  # SW_RESTORE
        accepted = self.user.SetForegroundWindow(hwnd)
        if self.user.GetForegroundWindow() != hwnd or self.user.IsIconic(hwnd):
            raise DesktopError("action_outcome_unknown" if minimized or accepted else "focus_failed")

    def guard_input_target(self, point=None):
        hwnd = self.user.GetForegroundWindow() if point is None else self.user.WindowFromPoint(W.POINT(*point))
        if not hwnd or self.needs_pointer_yield(hwnd):
            raise DesktopError("stale_reference")

    def pointer_needs_yield(self, point):
        hwnd = self.user.WindowFromPoint(W.POINT(*point))
        if not hwnd:
            raise DesktopError("stale_reference")
        return self.needs_pointer_yield(hwnd)

    def needs_pointer_yield(self, hwnd):
        root = self.user.GetAncestor(hwnd, 2)
        return self.belongs_to_host(hwnd) or self.belongs_to_host(root) or (
            self.belongs_to_host(self.user.GetForegroundWindow()) and self.window_class(root or hwnd) in TASKBAR_CLASSES
        )

    def keyboard_focus(self, create):
        hwnd = self.user.GetForegroundWindow()
        try:
            if not hwnd or self.belongs_to_host(hwnd) or self.user.IsIconic(hwnd):
                raise DesktopError("no_safe_keyboard_target")
            target = self.identity(hwnd, create=create)
            if target["hidden"]:
                raise DesktopError("no_safe_keyboard_target")
            pid = W.DWORD()
            thread = self.user.GetWindowThreadProcessId(hwnd, C.byref(pid))
            gui = GuiThreadInfo(cbSize=C.sizeof(GuiThreadInfo))
            if not thread or not self.user.GetGUIThreadInfo(thread, C.byref(gui)) or gui.hwndActive != hwnd:
                raise DesktopError("no_safe_keyboard_target")
            focused = gui.hwndFocus
            if (not focused or self.belongs_to_host(focused) or self.user.GetAncestor(focused, 2) != hwnd
                    or self.user.GetForegroundWindow() != hwnd):
                raise DesktopError("no_safe_keyboard_target")
            return target["id"], focused, thread
        except (DesktopError, OSError) as error:
            raise DesktopError("no_safe_keyboard_target") from error

    def screen_windows(self):
        surface = []
        visited = 0

        @ENUM_WINDOWS_PROC
        def collect(hwnd, _):
            nonlocal visited
            visited += 1
            if self.user.IsWindowVisible(hwnd) and not self.user.IsIconic(hwnd) and not self.belongs_to_host(hwnd):
                rect = W.RECT()
                if self.user.GetWindowRect(hwnd, C.byref(rect)):
                    surface.append((int(hwnd), rect.left, rect.top, rect.right, rect.bottom))
            return visited < 256

        self.user.EnumWindows(collect, 0)
        return tuple(surface)

    @staticmethod
    def flush_capture_surface():
        # Finish the composition update requested by the host's capture exclusion.
        C.WinDLL("dwmapi").DwmFlush()

    def restore(self, target):
        actual = self.validate(target)
        if target["hidden"] or not actual["hidden"]:
            return
        self.user.ShowWindow(int(target["hwnd"]), int(target["showCommand"]) or 4)
        if not self.user.IsWindowVisible(int(target["hwnd"])):
            raise DesktopError("restore_failed")

    def desktop_bounds(self):
        left, top = self.user.GetSystemMetrics(76), self.user.GetSystemMetrics(77)
        width, height = self.user.GetSystemMetrics(78), self.user.GetSystemMetrics(79)
        if not (0 < width <= 16384 and 0 < height <= 16384 and width * height <= 32_000_000):
            raise DesktopError("capture_unavailable")
        return left, top, left + width, top + height

    def desktop_screenshot(self):
        from PIL import ImageGrab
        left, top, right, bottom = self.desktop_bounds()
        try:
            self.flush_capture_surface()
            image = ImageGrab.grab(all_screens=True).convert("RGB")
        except OSError as error:
            raise DesktopError("capture_unavailable") from error
        if image.size != (right - left, bottom - top) or self.desktop_bounds() != (left, top, right, bottom):
            raise DesktopError("capture_unavailable")
        image.thumbnail((1600, 1600))
        buffer = io.BytesIO()
        image.save(buffer, "PNG")
        return buffer.getvalue(), (left, top, right, bottom), image.size
