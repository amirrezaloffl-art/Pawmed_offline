"""
Full backups ("snapshots"): a consistent copy of the whole SQLite database plus the
attachments folder, zipped. Unlike the JSON export this covers every table.

- Automatic: one snapshot a day (checked hourly in a background thread), keeping
  the newest AUTO_KEEP automatic ones.
- Manual: admins can take, download and restore snapshots from Settings.
- On close: the desktop launcher takes one each time the app is closed, keeping
  the newest CLOSE_KEEP.
Restoring first takes a safety snapshot of the current data.
"""
import os
import re
import shutil
import sqlite3
import tempfile
import threading
import time
import zipfile
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse

from auth import require_auth, require_role
import migrations
from database import CLOUD, current_clinic, current_engine, data_dir
from models import User

router = APIRouter(prefix="/api/backup", tags=["backup"], dependencies=[Depends(require_auth)])

AUTO_KEEP = int(os.environ.get("PAWMED_AUTO_KEEP", "14"))
CLOSE_KEEP = 10
NAME_RE = re.compile(r"^pawmed-(auto|manual|close|pre-restore)-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.zip$")
_lock = threading.Lock()


def _db_path() -> str:
    path = current_engine().url.database
    if not path:
        raise HTTPException(status_code=400, detail="Snapshots need the SQLite database")
    return os.path.abspath(path)


def _snap_dir() -> str:
    path = os.path.join(data_dir(), "backups")
    os.makedirs(path, exist_ok=True)
    return path


def _att_dir() -> str:
    return os.path.join(data_dir(), "attachments")


def write_zip(target: str):
    """The whole database (consistent copy, safe while the app runs) plus attachments."""
    with tempfile.TemporaryDirectory() as tmp:
        copy = os.path.join(tmp, "pawmed.db")
        src = sqlite3.connect(_db_path())
        dst = sqlite3.connect(copy)
        try:
            src.backup(dst)
        finally:
            dst.close()
            src.close()
        with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
            z.write(copy, "pawmed.db")
            att = _att_dir()
            if os.path.isdir(att):
                for f in os.listdir(att):
                    p = os.path.join(att, f)
                    if os.path.isfile(p):
                        z.write(p, f"attachments/{f}")


def take_snapshot(kind: str = "manual") -> dict:
    with _lock:
        stamp = datetime.now().strftime("%Y-%m-%dT%H-%M-%S")
        name = f"pawmed-{kind}-{stamp}.zip"
        write_zip(os.path.join(_snap_dir(), name))
        if kind in ("auto", "close"):
            _prune(kind, AUTO_KEEP if kind == "auto" else CLOSE_KEEP)
        return _info(name)


def _info(name: str) -> dict:
    p = os.path.join(_snap_dir(), name)
    st = os.stat(p)
    kind = name.split("-")[1] if not name.startswith("pawmed-pre-restore") else "pre-restore"
    return {"name": name, "kind": kind, "sizeBytes": st.st_size,
            "createdAtIso": datetime.fromtimestamp(st.st_mtime).isoformat(timespec="seconds")}


def _list():
    return sorted((_info(n) for n in os.listdir(_snap_dir()) if NAME_RE.match(n)),
                  key=lambda x: x["createdAtIso"], reverse=True)


def _prune(kind, keep):
    old = [s for s in _list() if s["kind"] == kind]
    for s in old[keep:]:
        try:
            os.remove(os.path.join(_snap_dir(), s["name"]))
        except OSError:
            pass


def _safe_name(name: str) -> str:
    if not NAME_RE.match(name):
        raise HTTPException(status_code=400, detail="Invalid snapshot name")
    p = os.path.join(_snap_dir(), name)
    if not os.path.isfile(p):
        raise HTTPException(status_code=404, detail="Snapshot not found")
    return p


@router.get("/snapshots")
def list_snapshots(_: User = Depends(require_role("admin"))):
    return _list()


@router.post("/snapshots")
def create_snapshot(_: User = Depends(require_role("admin"))):
    return take_snapshot("manual")


@router.get("/snapshots/{name}")
def download_snapshot(name: str, _: User = Depends(require_role("admin"))):
    return FileResponse(_safe_name(name), media_type="application/zip", filename=name)


@router.post("/snapshots/{name}/restore")
def restore_snapshot(name: str, _: User = Depends(require_role("admin"))):
    path = _safe_name(name)
    safety = take_snapshot("pre-restore")
    restore_zip(path)
    # The restored data no longer matches what the other side has: start sync afresh.
    import sync_client
    sync_client.after_restore()
    return {"restored": name, "safetySnapshot": safety["name"]}


def restore_zip(path: str):
    """Replace the live database and attachments with a snapshot zip (no safety copy)."""
    engine = current_engine()
    with _lock, tempfile.TemporaryDirectory() as tmp:
        with zipfile.ZipFile(path) as z:
            members = z.namelist()
            if "pawmed.db" not in members:
                raise HTTPException(status_code=400, detail="Snapshot has no database")
            for m in members:   # refuse anything that would escape the temp folder
                if m.startswith("/") or ".." in m.replace("\\", "/").split("/"):
                    raise HTTPException(status_code=400, detail="Snapshot contains unsafe paths")
            z.extractall(tmp)
        engine.dispose()        # drop pooled connections before overwriting the live DB
        src = sqlite3.connect(os.path.join(tmp, "pawmed.db"))
        dst = sqlite3.connect(_db_path())
        try:
            src.backup(dst)
        finally:
            dst.close()
            src.close()
        att_src = os.path.join(tmp, "attachments")
        att = _att_dir()
        if os.path.isdir(att):
            shutil.rmtree(att)
        if os.path.isdir(att_src):
            shutil.copytree(att_src, att)
        else:
            os.makedirs(att, exist_ok=True)
        # A snapshot from an older version lacks newer columns/tables: migrate it now,
        # not at the next restart (queries would fail until then).
        engine.dispose()
        migrations.run(engine)


# ── Automatic daily snapshot ──────────────────────────────────────────────────

def _auto_once():
    autos = [s for s in _list() if s["kind"] == "auto"]
    newest = datetime.fromisoformat(autos[0]["createdAtIso"]) if autos else None
    if not newest or datetime.now() - newest > timedelta(hours=24):
        take_snapshot("auto")


def _auto_loop():
    while True:
        if CLOUD:   # website: every active clinic gets its own daily snapshot
            import tenancy
            codes = [c["code"] for c in tenancy.list_clinics() if c["active"]]
        else:
            codes = [None]
        for code in codes:
            tok = current_clinic.set(code)
            try:
                _auto_once()
            except Exception as e:  # never let backups crash the server
                print(f"[snapshots] auto backup failed ({code or 'local'}): {e}")
            finally:
                current_clinic.reset(tok)
        time.sleep(3600)


def start_auto_backups():
    if os.environ.get("PAWMED_AUTO_BACKUP", "1") == "0":
        return
    threading.Thread(target=_auto_loop, name="pawmed-auto-backup", daemon=True).start()
