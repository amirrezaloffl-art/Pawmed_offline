"""
Website (cloud) mode: the clinic directory and per-request clinic selection.

`control.db` (beside the clinics' folders) lists clinics and their linked
desktops. Each request is bound to one clinic before any database access:
- a signed-in user's token carries the clinic code (`cid`);
- a desktop syncing sends its device token (`X-Device-Token`);
- sign-in and device registration send the clinic code (`X-Clinic`).
"""
import hashlib
import os
import re
import secrets
import sqlite3
import threading
from contextvars import ContextVar
from datetime import datetime, timezone

from database import CLOUD, current_clinic, data_root

current_device: ContextVar = ContextVar("current_device", default=None)
CODE_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,39}$")
_lock = threading.Lock()


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _conn():
    c = sqlite3.connect(os.path.join(data_root(), "control.db"), timeout=30)
    c.row_factory = sqlite3.Row
    return c


def init():
    with _lock, _conn() as c:
        c.execute("CREATE TABLE IF NOT EXISTS clinics (code TEXT PRIMARY KEY, name TEXT NOT NULL, "
                  "active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, last_web_at TEXT)")
        c.execute("CREATE TABLE IF NOT EXISTS devices (id INTEGER PRIMARY KEY AUTOINCREMENT, clinic TEXT NOT NULL, "
                  "device_no INTEGER NOT NULL, name TEXT, token_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, "
                  "last_sync_at TEXT, pull_cursor INTEGER NOT NULL DEFAULT 0, revoked INTEGER NOT NULL DEFAULT 0, "
                  "UNIQUE (clinic, device_no))")


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


# ── Clinics ───────────────────────────────────────────────────────────────────

def create_clinic(code: str, name: str):
    code = code.strip().lower()
    if not CODE_RE.match(code):
        raise ValueError("Clinic code: 2-40 lowercase letters, digits or dashes")
    with _lock, _conn() as c:
        c.execute("INSERT INTO clinics (code, name, created_at) VALUES (?, ?, ?)", (code, name, _now()))
    return code


def get_clinic(code):
    if not code:
        return None
    with _conn() as c:
        r = c.execute("SELECT * FROM clinics WHERE code = ?", (code.strip().lower(),)).fetchone()
    return dict(r) if r else None


def set_active(code, active: bool):
    with _lock, _conn() as c:
        c.execute("UPDATE clinics SET active = ? WHERE code = ?", (1 if active else 0, code))


def list_clinics():
    with _conn() as c:
        return [dict(r) for r in c.execute("SELECT * FROM clinics ORDER BY code")]


def touch_web(code):
    with _lock, _conn() as c:
        c.execute("UPDATE clinics SET last_web_at = ? WHERE code = ?", (_now(), code))


# ── Devices (linked desktops) ─────────────────────────────────────────────────

def register_device(code: str, name: str):
    token = secrets.token_urlsafe(32)
    with _lock, _conn() as c:
        no = (c.execute("SELECT COALESCE(MAX(device_no), 0) FROM devices WHERE clinic = ?", (code,)).fetchone()[0]) + 1
        c.execute("INSERT INTO devices (clinic, device_no, name, token_hash, created_at) VALUES (?, ?, ?, ?, ?)",
                  (code, no, name, _hash(token), _now()))
    return no, token


def device_by_token(token):
    if not token:
        return None
    with _conn() as c:
        r = c.execute("SELECT d.* FROM devices d JOIN clinics k ON k.code = d.clinic "
                      "WHERE d.token_hash = ? AND d.revoked = 0 AND k.active = 1", (_hash(token),)).fetchone()
    return dict(r) if r else None


def touch_device(device_id, pull_cursor=None):
    with _lock, _conn() as c:
        if pull_cursor is None:
            c.execute("UPDATE devices SET last_sync_at = ? WHERE id = ?", (_now(), device_id))
        else:
            c.execute("UPDATE devices SET last_sync_at = ?, pull_cursor = ? WHERE id = ?", (_now(), pull_cursor, device_id))


def list_devices(code):
    with _conn() as c:
        return [dict(r) for r in c.execute("SELECT id, device_no, name, created_at, last_sync_at, revoked "
                                           "FROM devices WHERE clinic = ? ORDER BY device_no", (code,))]


def revoke_devices(code, device_id=None):
    with _lock, _conn() as c:
        if device_id is None:
            c.execute("UPDATE devices SET revoked = 1 WHERE clinic = ?", (code,))
        else:
            c.execute("UPDATE devices SET revoked = 1 WHERE clinic = ? AND id = ?", (code, device_id))


# ── Per-request clinic ────────────────────────────────────────────────────────

def install(app):
    if not CLOUD:
        return
    init()
    from jose import jwt, JWTError
    from auth import SECRET_KEY, ALGORITHM

    @app.middleware("http")
    async def _clinic(request, call_next):
        code, device = None, None
        h = request.headers.get("authorization", "")
        if h.lower().startswith("bearer "):
            try:
                code = jwt.decode(h[7:], SECRET_KEY, algorithms=[ALGORITHM]).get("cid")
            except JWTError:
                code = None
        if not code and request.headers.get("x-device-token"):
            device = device_by_token(request.headers["x-device-token"])
            code = device["clinic"] if device else None
        if not code and request.headers.get("x-clinic"):
            code = request.headers["x-clinic"].strip().lower()
        clinic = get_clinic(code)
        if not clinic or not clinic["active"]:
            code = None
        t1 = current_clinic.set(code)
        t2 = current_device.set(device)
        try:
            return await call_next(request)
        finally:
            current_clinic.reset(t1)
            current_device.reset(t2)
