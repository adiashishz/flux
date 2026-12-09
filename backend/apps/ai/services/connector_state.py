"""The MCP connector's on/off switch and its last use, in DATA_DIR/connector.json (desktop app only).

Read from disk on every request: it's a few bytes, and it keeps the Settings view (a worker thread) and the
connector (the event loop) agreeing without shared state. "Last used" is the last tool call; the health
checks Claude Code makes (initialize, tools/list) don't count. Writes are kept too (the last few, with the
card), so the app can refresh, and reload a note that's open while Claude writes to it.
"""
import json
import os
import threading
from pathlib import Path

from django.conf import settings
from django.utils import timezone

FILE = "connector.json"
RECENT_WRITES = 20
_lock = threading.Lock()


def _path():
    return Path(settings.DATA_DIR) / FILE


def _load():
    try:
        data = json.loads(_path().read_text())
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def _save(data):
    path = _path()
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(data))
    os.replace(temporary, path)


def read():
    data = _load()
    return {
        "on": data.get("on") is not False,  # on unless switched off
        "last_used_at": data.get("last_used_at"),
        "last_tool": data.get("last_tool"),
        "last_write_at": data.get("last_write_at"),
        "recent_writes": data.get("recent_writes") or [],
    }


def set_on(on):
    with _lock:
        data = _load()
        data["on"] = bool(on)
        _save(data)
    return read()


def record_use(tool_name):
    with _lock:
        data = _load()
        data["last_used_at"] = timezone.now().isoformat()
        data["last_tool"] = tool_name
        _save(data)


def record_write(card_id):
    with _lock:
        data = _load()
        now = timezone.now().isoformat()
        writes = [entry for entry in data.get("recent_writes") or [] if isinstance(entry, dict)]
        data["last_write_at"] = now
        data["recent_writes"] = [*writes, {"card_id": str(card_id), "at": now}][-RECENT_WRITES:]
        _save(data)
