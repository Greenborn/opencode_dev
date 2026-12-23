#!/usr/bin/env python3
"""Detecta ventanas X11 y componentes interactivos (AT-SPI) de la sesión."""

import json
import multiprocessing
import os
import re
import subprocess
import sys

ROLE_CATEGORIES = {
    "button": "button",
    "push button": "button",
    "toggle button": "button",
    "check box": "check",
    "radio button": "check",
    "menu": "menu",
    "menu bar": "menu",
    "popup menu": "menu",
    "menu item": "menu",
    "check menu item": "menu",
    "radio menu item": "menu",
    "entry": "input",
    "password text": "input",
    "text": "input",
    "combo box": "input",
    "spin button": "input",
    "list item": "list",
    "tree item": "list",
    "page tab": "tab",
    "link": "link",
    "slider": "slider",
    "scroll bar": "scrollbar",
    "label": "label",
    "heading": "label",
}

MAX_NODES = 5000
MAX_DEPTH = 25


def run(cmd, timeout=2.0):
    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        return proc.stdout or ""
    except Exception:
        return ""


def get_screen_size():
    out = run(["xwininfo", "-root"])
    w = re.search(r"Width:\s+(\d+)", out)
    h = re.search(r"Height:\s+(\d+)", out)
    if w and h:
        return int(w.group(1)), int(h.group(1))
    out = run(["xdpyinfo"])
    dims = re.search(r"dimensions:\s+(\d+)x(\d+)", out)
    if dims:
        return int(dims.group(1)), int(dims.group(2))
    return 0, 0


def decode_xprop_string(value):
    value = value.strip()
    if value.startswith('"') and value.endswith('"'):
        raw = value[1:-1]
        try:
            raw = raw.encode("latin-1", "backslashreplace").decode("unicode_escape")
        except Exception:
            pass
        return raw
    return value


def get_window_title(wid, info_out):
    out = run(["xprop", "-id", wid, "_NET_WM_NAME", "WM_NAME"])
    for line in out.splitlines():
        if "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        if key.endswith("_NET_WM_NAME") or key.endswith("WM_NAME"):
            title = decode_xprop_string(value)
            if title and title != "No such atom on any window.":
                return title
    m = re.search(r'Window id:\s+\S+\s+"(.*?)"', info_out)
    return m.group(1) if m else ""


def get_window_class(wid):
    out = run(["xprop", "-id", wid, "WM_CLASS"])
    m = re.search(r'=\s*(.*)', out)
    if not m:
        return ""
    parts = re.findall(r'"([^"]*)"', m.group(1))
    return parts[-1] if parts else ""


def get_window_info(wid):
    out = run(["xwininfo", "-id", wid])
    if not out:
        return None
    def grab(pattern):
        m = re.search(pattern, out)
        return int(m.group(1)) if m else None

    x = grab(r"Absolute upper-left X:\s+(-?\d+)")
    y = grab(r"Absolute upper-left Y:\s+(-?\d+)")
    width = grab(r"Width:\s+(\d+)")
    height = grab(r"Height:\s+(\d+)")
    if x is None or y is None or width is None or height is None:
        return None
    m = re.search(r"Map State:\s+(\S+)", out)
    map_state = m.group(1) if m else ""
    if map_state and map_state != "IsViewable":
        return None
    if width <= 1 or height <= 1:
        return None
    return {
        "id": wid,
        "title": get_window_title(wid, out),
        "cls": get_window_class(wid),
        "x": x,
        "y": y,
        "width": width,
        "height": height,
    }


def get_windows_from_tree():
    out = run(["xwininfo", "-root", "-tree"])
    windows = []
    pattern = re.compile(
        r'^\s{5}(0x[0-9a-fA-F]+)\s+(?:"(.*?)":\s*)?\(.*?\)\s+'
        r'(\d+)x(\d+)\+(-?\d+)\+(-?\d+)\s+\+(-?\d+)\+(-?\d+)'
    )
    for line in out.splitlines():
        m = pattern.match(line)
        if not m:
            continue
        wid, title, width, height, _, _, absx, absy = m.groups()
        width, height, absx, absy = int(width), int(height), int(absx), int(absy)
        if width <= 1 or height <= 1:
            continue
        windows.append(
            {
                "id": wid,
                "title": title or "",
                "cls": "",
                "x": absx,
                "y": absy,
                "width": width,
                "height": height,
            }
        )
    return windows


def get_windows():
    windows = []
    out = run(["xprop", "-root", "_NET_CLIENT_LIST"])
    ids = re.findall(r"0x[0-9a-fA-F]+", out)
    for wid in ids:
        info = get_window_info(wid)
        if info:
            windows.append(info)
    if not windows:
        windows = get_windows_from_tree()
    return windows


def collect_atspi_worker(screen_w, screen_h, out_queue):
    if not os.environ.get("DBUS_SESSION_BUS_ADDRESS"):
        out_queue.put(([], "Sin bus de sesión D-Bus"))
        return
    try:
        import gi

        gi.require_version("Atspi", "2.0")
        from gi.repository import Atspi  # type: ignore
    except Exception as exc:
        out_queue.put(([], "AT-SPI no disponible: %s" % exc))
        return

    try:
        desktop = Atspi.get_desktop(0)
    except Exception as exc:
        out_queue.put(([], "No se pudo consultar AT-SPI: %s" % exc))
        return
    if desktop is None:
        out_queue.put(([], "No hay escritorio AT-SPI"))
        return

    elements = []
    seen = set()
    visited = [0]

    def visit(acc, app_name, depth):
        if acc is None or depth > MAX_DEPTH or visited[0] >= MAX_NODES:
            return
        visited[0] += 1
        try:
            role = acc.get_role_name()
        except Exception:
            return

        category = ROLE_CATEGORIES.get(role)
        if category:
            try:
                state_set = acc.get_state_set()
                showing = state_set.contains(Atspi.StateType.SHOWING)
                enabled = state_set.contains(Atspi.StateType.ENABLED)
                editable = state_set.contains(Atspi.StateType.EDITABLE)
            except Exception:
                showing = enabled = editable = False
            if role == "text" and not editable:
                showing = False
            if showing:
                try:
                    rect = acc.get_extents(Atspi.CoordType.SCREEN)
                    x, y, w, h = rect.x, rect.y, rect.width, rect.height
                except Exception:
                    x = y = w = h = 0
                if (
                    w > 1
                    and h > 1
                    and x + w > 0
                    and y + h > 0
                    and (screen_w <= 0 or x < screen_w)
                    and (screen_h <= 0 or y < screen_h)
                ):
                    try:
                        name = acc.get_name() or ""
                    except Exception:
                        name = ""
                    key = (category, role, name, app_name, x, y, w, h)
                    if key not in seen:
                        seen.add(key)
                        elements.append(
                            {
                                "role": role,
                                "category": category,
                                "name": name,
                                "app": app_name,
                                "enabled": enabled,
                                "x": x,
                                "y": y,
                                "width": w,
                                "height": h,
                            }
                        )

        try:
            count = min(acc.get_child_count(), 200)
        except Exception:
            count = 0
        for i in range(count):
            if visited[0] >= MAX_NODES:
                break
            try:
                child = acc.get_child_at_index(i)
            except Exception:
                continue
            visit(child, app_name, depth + 1)

    try:
        app_count = min(desktop.get_child_count(), 100)
    except Exception:
        app_count = 0
    for i in range(app_count):
        try:
            app = desktop.get_child_at_index(i)
        except Exception:
            continue
        if app is None:
            continue
        try:
            app_name = app.get_name() or ""
        except Exception:
            app_name = ""
        visit(app, app_name, 0)

    out_queue.put((elements, None))


def collect_atspi(screen_w, screen_h, timeout=3.0):
    ctx = multiprocessing.get_context("fork")
    queue = ctx.Queue()
    proc = ctx.Process(target=collect_atspi_worker, args=(screen_w, screen_h, queue))
    proc.daemon = True
    proc.start()
    proc.join(timeout)
    if proc.is_alive():
        proc.terminate()
        proc.join(0.5)
        return [], "AT-SPI no respondió a tiempo"
    try:
        return queue.get_nowait()
    except Exception:
        return [], "AT-SPI falló"


def main():
    screen_w, screen_h = get_screen_size()
    windows = get_windows()
    elements, atspi_error = collect_atspi(screen_w, screen_h)
    result = {
        "ok": True,
        "display": os.environ.get("DISPLAY", ""),
        "screen": {"width": screen_w, "height": screen_h},
        "windows": windows,
        "elements": elements,
    }
    if atspi_error:
        result["warning"] = atspi_error
    sys.stdout.write(json.dumps(result))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        sys.stdout.write(json.dumps({"ok": False, "error": str(exc)}))
