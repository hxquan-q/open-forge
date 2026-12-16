# Copyright The Open Forge contributors.
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys
import threading
import traceback
import types

ROOT = Path(__file__).resolve().parent
sys.path[:0] = [str(ROOT), str(ROOT / "vendor")]
from executor import Executor
from uia_snapshot import WindowsUia
from windows import DesktopError, Windows

WORKER_PROTOCOL = 4


def run_native(operation, *args):
    """Return protocol data only; COM objects in tracebacks must die on their owning thread."""
    try:
        value = operation(*args)
        return {"ok": True} if value is None else value
    except Exception as error:
        code = str(error) if isinstance(error, DesktopError) else "backend_failed"
        pending, seen = [error], set()
        while pending:
            current = pending.pop()
            if current is None or id(current) in seen:
                continue
            seen.add(id(current))
            pending.extend((current.__cause__, current.__context__))
            traceback.clear_frames(current.__traceback__)
            # The active frame cannot be cleared; sever its link so it cannot retain the chain.
            current.__traceback__ = None
            current.__cause__ = None
            current.__context__ = None
        result = {"ok": False, "code": code}
        progress = getattr(error, "progress", None)
        if progress:
            result["progress"] = {"completed": progress[0], "total": progress[1]}
        return result

def configure_comtypes(cache):
    import comtypes
    generated = types.ModuleType("comtypes.gen")
    generated.__path__ = [str(cache)]
    sys.modules["comtypes.gen"] = generated
    comtypes.gen = generated
    import comtypes.client


def desktop_factory(cache):
    from winhands import inputs
    return inputs


def self_test(cache=None):
    import ast
    from ctypes import wintypes
    from PIL import Image
    for name in ("HHOOK", "HBITMAP", "HGDIOBJ", "HDC", "MSG", "FILETIME"):
        if not hasattr(wintypes, name):
            raise RuntimeError(f"Missing Windows type: {name}")
    if cache:
        cache.mkdir(parents=True, exist_ok=True)
        configure_comtypes(cache)
        import uiautomation
        from uiautomation.uiautomation import _AutomationClient
        if _AutomationClient._instance is not None:
            raise RuntimeError("Dependency import unexpectedly initialized desktop observation")
    for name in ("uia.py", "inputs.py"):
        ast.parse((ROOT / "vendor" / "winhands" / name).read_text(encoding="utf-8"))
    image = Image.new("RGB", (2, 2))
    if image.size != (2, 2):
        raise RuntimeError("Pillow self-test failed")
    print(json.dumps({"ok": True, "protocol": WORKER_PROTOCOL, "python": sys.version.split()[0]}))


def serve(cache, host_pid=None, uia_factory=None):
    protocol_output = sys.stdout
    windows = Windows(host_pid)
    engine = Executor(windows, lambda: desktop_factory(cache), uia_factory)
    pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="computer-use")
    write_lock = threading.Lock()
    active = None
    active_id = None
    cancelled = threading.Event()
    stopping = False

    def send(request_id, result=None, error=None):
        response = {"jsonrpc": "2.0", "id": request_id}
        response["error" if error else "result"] = error or result
        with write_lock:
            protocol_output.write(json.dumps(response, ensure_ascii=True) + "\n")
            protocol_output.flush()

    def tool_result(request_id, future):
        send(request_id, {"content": [{"type": "text", "text": json.dumps(future.result(), ensure_ascii=True)}]})

    def stop_result(request_id, future):
        nonlocal stopping
        result = future.result()
        stopping = False
        send(request_id, {"content": [{"type": "text", "text": json.dumps(result)}]})

    try:
        # Third-party diagnostics must never enter the JSON-RPC stream.
        sys.stdout = sys.stderr
        for raw in sys.stdin.buffer:
            if len(raw) > 16 * 1024 * 1024:
                raise RuntimeError("Request limit exceeded")
            try:
                request = json.loads(raw)
                if not isinstance(request, dict):
                    continue
                method, request_id = request.get("method"), request.get("id")
                params = request.get("params", {})
                if method == "notifications/cancelled":
                    if isinstance(params, dict) and params.get("requestId") == active_id:
                        cancelled.set()
                    continue
                if request_id is None:
                    continue
                if method == "initialize":
                    send(request_id, {"protocolVersion": "2024-11-05", "serverInfo": {"name": "vetta-computer-use", "version": f"{WORKER_PROTOCOL}.0.0"}, "capabilities": {"tools": {}}})
                elif method == "tools/list":
                    send(request_id, {"tools": []})
                elif method == "tools/call" and isinstance(params, dict):
                    if params.get("name") == "stop":
                        cancelled.set()
                        stopping = True
                        future = pool.submit(run_native, engine.stop)
                        future.add_done_callback(lambda future, rid=request_id: stop_result(rid, future))
                    elif params.get("name") == "computer_action":
                        if stopping or (active and not active.done()):
                            send(request_id, {"content": [{"type": "text", "text": '{"ok":false,"code":"busy"}'}]})
                            continue
                        cancelled = threading.Event()
                        active_id = request_id
                        active = pool.submit(run_native, engine.run, params.get("arguments"), cancelled)
                        active.add_done_callback(lambda future, rid=request_id: tool_result(rid, future))
                    else:
                        send(request_id, error={"code": -32602, "message": "Unknown tool"})
                else:
                    send(request_id, error={"code": -32601, "message": "Unknown method"})
            except (ValueError, TypeError):
                continue
    finally:
        cancelled.set()
        try:
            closed = pool.submit(run_native, engine.close).result()
            if not closed["ok"]:
                raise RuntimeError(closed["code"])
        finally:
            pool.shutdown(wait=True, cancel_futures=True)
            sys.stdout = protocol_output


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", type=Path)
    parser.add_argument("--host-pid", type=int)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        self_test(args.cache)
    elif args.cache and args.cache.is_absolute():
        args.cache.mkdir(parents=True, exist_ok=True)
        # Establish the generated COM cache in this thread before the worker creates automation in an MTA.
        from contextlib import redirect_stdout
        with redirect_stdout(sys.stderr):
            try:
                configure_comtypes(args.cache)
                uia_factory = WindowsUia
            except Exception:
                uia_factory = None  # A broken accessibility runtime does not disable screenshots.
        serve(args.cache, args.host_pid, uia_factory)
    else:
        parser.error("An absolute cache path is required")
