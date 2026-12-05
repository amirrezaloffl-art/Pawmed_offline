"""
Online/offline sync endpoints (see SYNC-DESIGN.md).

Website (cloud mode) — called by linked desktops with their device token:
  register, seed (whole-database copy, both ways), push, pull, files, unlink.
Desktop (local mode) — called by the app's own Settings → Sync card:
  status, link, now, unlink, options.
Both: status (the website lists the clinic's desktops), conflicts.
"""
import os
import re
import tempfile
import zipfile

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool

import syncdb
from auth import DEFAULT_PASSWORD, current_user, require_role, verify_user
from database import CLOUD, current_clinic, current_engine, data_dir, get_db
from models import Settings, User

router = APIRouter(prefix="/api/sync", tags=["sync"])
FILE_RE = re.compile(r"^[^/\\:\x00]{1,255}$")   # a bare file name, never a path


def _cloud():
    if not CLOUD:
        raise HTTPException(status_code=404)


def _local():
    if CLOUD:
        raise HTTPException(status_code=404)


def _device():
    import tenancy
    d = tenancy.current_device.get()
    if not d:
        raise HTTPException(status_code=401, detail="This PC is no longer linked to the website — connect it again")
    return d


def _stale_days(db: Session) -> int:
    s = db.get(Settings, 1)
    return int(getattr(s, "sync_stale_days", None) or 3)


def _att_path(name: str) -> str:
    if not FILE_RE.match(name or "") or name in (".", "..") or os.path.basename(name) != name:
        raise HTTPException(status_code=400, detail="Invalid file name")
    folder = os.path.join(data_dir(), "attachments")
    os.makedirs(folder, exist_ok=True)
    return os.path.join(folder, name)


# ── Both ──────────────────────────────────────────────────────────────────────

@router.get("/status")
def sync_status(_: User = Depends(current_user), db: Session = Depends(get_db)):
    if not CLOUD:
        import sync_client
        return sync_client.status()
    import tenancy
    from datetime import datetime, timezone
    stale_days = _stale_days(db)
    now = datetime.now(timezone.utc)
    devices = []
    for d in tenancy.list_devices(current_clinic.get()):
        if d["revoked"]:
            continue
        last = d["last_sync_at"] or d["created_at"]
        days = (now - datetime.fromisoformat(last)).total_seconds() / 86400
        devices.append({"id": d["id"], "deviceNo": d["device_no"], "name": d["name"], "linkedAt": d["created_at"],
                        "lastSyncAt": d["last_sync_at"], "daysSinceSync": round(days, 1), "stale": days >= stale_days})
    return {"mode": "cloud", "clinic": current_clinic.get(), "staleDays": stale_days, "devices": devices}


@router.get("/conflicts")
def list_conflicts(_: User = Depends(require_role("admin"))):
    with current_engine().connect() as conn:
        return syncdb.conflicts(conn)


# ── Website: called by desktops ───────────────────────────────────────────────

class RegisterIn(BaseModel):
    username: str
    password: str
    deviceName: str = Field("Desktop", max_length=80)
    dryRun: bool = False


@router.post("/register", dependencies=[Depends(_cloud)])
def register(body: RegisterIn, db: Session = Depends(get_db)):
    import tenancy
    if not verify_user(body.username, body.password, db):
        raise HTTPException(status_code=401, detail="Wrong username or password")
    if body.password == DEFAULT_PASSWORD:
        raise HTTPException(status_code=403, detail="This account still has the default password — change it in the desktop app first")
    user = db.query(User).filter(User.username == body.username).first()
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Only an admin can connect a PC to the website")
    code = current_clinic.get()
    clinic = tenancy.get_clinic(code)
    with current_engine().connect() as conn:
        has = syncdb.has_data(conn)
    out = {"cloudHasData": has, "clinicName": clinic["name"]}
    if body.dryRun:
        return out
    no, token = tenancy.register_device(code, (body.deviceName or "Desktop").strip() or "Desktop")
    return {**out, "deviceNo": no, "deviceToken": token}


@router.get("/seed", dependencies=[Depends(_cloud)])
def download_seed():
    """The clinic's whole database + attachments, for a desktop that starts from the website's data."""
    _device()
    from routers import snapshots
    with current_engine().connect() as conn:
        cursor = syncdb.max_seq(conn)        # taken first: re-pulling a few rows twice is harmless
    fd, path = tempfile.mkstemp(suffix=".zip")
    os.close(fd)
    snapshots.write_zip(path)
    return FileResponse(path, media_type="application/zip", filename="pawmed-seed.zip",
                        headers={"X-Sync-Cursor": str(cursor)}, background=BackgroundTask(os.remove, path))


@router.post("/seed", dependencies=[Depends(_cloud)])
async def upload_seed(request: Request, force: int = 0):
    """A desktop's whole database becomes the website's (first link). The website's
    current data is snapshotted first; its user accounts are kept."""
    dev = _device()
    raw = await request.body()
    return await run_in_threadpool(_seed_from, raw, dev, bool(force))


def _seed_from(raw: bytes, dev: dict, force: bool):
    import tenancy
    from routers import snapshots
    eng = current_engine()
    with eng.connect() as conn:
        if syncdb.has_data(conn) and not force:
            raise HTTPException(status_code=409, detail="The website already has data for this clinic")
        users = [dict(r) for r in conn.execute(text("SELECT * FROM users")).mappings()]
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, "seed.zip")
        with open(path, "wb") as f:
            f.write(raw)
        try:
            with zipfile.ZipFile(path) as z:
                if "pawmed.db" not in z.namelist():
                    raise HTTPException(status_code=400, detail="Upload has no database")
        except zipfile.BadZipFile:
            raise HTTPException(status_code=400, detail="Upload is not a PawMed backup")
        snapshots.take_snapshot("pre-restore")
        snapshots.restore_zip(path)
    with eng.begin() as conn:
        syncdb.reset(conn, "web")
        have = {r[0] for r in conn.execute(text("SELECT username FROM users"))}
        cols = {r[1] for r in conn.execute(text("PRAGMA table_info(users)"))}
        for u in users:                      # keep the website's own sign-ins
            if u["username"] in have:
                continue
            u = {k: v for k, v in u.items() if k in cols}
            u["id"] = syncdb.alloc_ids(conn, "users", 1, (0, syncdb.RANGE))
            conn.execute(text(f"INSERT INTO users ({', '.join(u)}) VALUES ({', '.join(':' + k for k in u)})"), u)
    # Other desktops held the old data: they must link again.
    for d in tenancy.list_devices(dev["clinic"]):
        if d["id"] != dev["id"]:
            tenancy.revoke_devices(dev["clinic"], d["id"])
    tenancy.touch_device(dev["id"], 0)
    return {"cursor": 0}


class PushIn(BaseModel):
    cursor: int = 0
    changes: list = []


@router.post("/push", dependencies=[Depends(_cloud)])
def push(body: PushIn, db: Session = Depends(get_db)):
    import tenancy
    dev = _device()
    try:
        stats = syncdb.apply(db, body.changes, f"dev:{dev['device_no']}", seen_until=body.cursor)
        db.commit()
    except Exception:
        db.rollback()
        raise
    missing = []
    for ch in body.changes:
        r = ch.get("r") or {}
        name = r.get("stored_name") if ch.get("t") == "attachments" else None
        if name and FILE_RE.match(name) and not os.path.isfile(_att_path(name)):
            missing.append(name)
    tenancy.touch_device(dev["id"])
    return {**stats, "missingFiles": missing}


@router.get("/pull", dependencies=[Depends(_cloud)])
def pull(cursor: int = 0, limit: int = 300):
    import tenancy
    dev = _device()
    with current_engine().connect() as conn:
        changes, last, more = syncdb.collect(conn, cursor, max(1, min(limit, 1000)), not_origin=f"dev:{dev['device_no']}")
    tenancy.touch_device(dev["id"], cursor)
    return {"changes": changes, "cursor": last, "more": more}


@router.get("/files/{name}", dependencies=[Depends(_cloud)])
def get_file(name: str):
    _device()
    path = _att_path(name)
    if not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(path)


@router.put("/files/{name}", dependencies=[Depends(_cloud)])
async def put_file(name: str, request: Request):
    _device()
    path = _att_path(name)
    raw = await request.body()
    if not os.path.isfile(path):
        tmp = path + ".part"
        with open(tmp, "wb") as f:
            f.write(raw)
        os.replace(tmp, path)
    return {"ok": True}


@router.post("/unlink", dependencies=[Depends(_cloud)])
def device_unlink():
    import tenancy
    dev = _device()
    tenancy.revoke_devices(dev["clinic"], dev["id"])
    return {"ok": True}


@router.delete("/devices/{device_id}", dependencies=[Depends(_cloud)])
def revoke_device(device_id: int, _: User = Depends(require_role("admin"))):
    import tenancy
    tenancy.revoke_devices(current_clinic.get(), device_id)
    return {"ok": True}


# ── Desktop: Settings → Sync ──────────────────────────────────────────────────

class LinkIn(BaseModel):
    url: str = Field(..., min_length=4, max_length=300)
    clinic: str = Field(..., min_length=2, max_length=40)
    username: str
    password: str
    deviceName: str = Field("Reception PC", max_length=80)
    strategy: str | None = None     # "upload" | "download" when both sides have data


@router.post("/link", dependencies=[Depends(_local)])
def link(body: LinkIn, _: User = Depends(require_role("admin"))):
    import sync_client
    try:
        return sync_client.link(body.url, body.clinic, body.username, body.password,
                                body.deviceName.strip() or "Desktop", body.strategy)
    except sync_client.SyncError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/now", dependencies=[Depends(_local)])
def sync_now(_: User = Depends(current_user)):
    import sync_client
    if not sync_client.linked():
        raise HTTPException(status_code=400, detail="This PC isn't connected to the website yet")
    return sync_client.sync_once()


@router.post("/disconnect", dependencies=[Depends(_local)])
def disconnect(_: User = Depends(require_role("admin"))):
    import sync_client
    sync_client.unlink()
    return sync_client.status()


class OptionsIn(BaseModel):
    intervalMin: int | None = Field(None, ge=5, le=1440)
    auto: bool | None = None


@router.put("/options", dependencies=[Depends(_local)])
def options(body: OptionsIn, _: User = Depends(require_role("admin"))):
    import sync_client
    sync_client.save(**{k: v for k, v in body.model_dump().items() if v is not None})
    return sync_client.status()
