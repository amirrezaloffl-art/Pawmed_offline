"""
Desktop side of online/offline sync (see SYNC-DESIGN.md).

The link to the website lives in `sync.json` beside the database (never inside
it, so copying a whole database from the website can't overwrite it). A sync
pushes this PC's changes first, then pulls the website's, then fetches missing
attachment files. It runs every few minutes in the background, on "Sync now",
and once more when the app is closed (after a full local snapshot).
"""
import json
import os
import tempfile
import threading
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

from sqlalchemy import text

import syncdb
from database import CLOUD, data_dir, data_root

PAGE = 300
CLOSE_WAIT = 25          # seconds the closing app waits for the last sync
_cfg = None
_cfg_lock = threading.Lock()
_run_lock = threading.Lock()


class SyncError(Exception):
    pass


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


# ── Link settings (sync.json) ─────────────────────────────────────────────────

def _path():
    return os.path.join(data_root(), "sync.json")


def cfg() -> dict:
    global _cfg
    if _cfg is None:
        with _cfg_lock:
            try:
                with open(_path(), encoding="utf-8") as f:
                    _cfg = json.load(f)
            except (OSError, ValueError):
                _cfg = {}
    return _cfg


def save(**changes):
    global _cfg
    with _cfg_lock:
        data = {**cfg(), **changes}
        tmp = _path() + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
        os.replace(tmp, _path())
        _cfg = data


def linked() -> bool:
    return bool(cfg().get("linked") and cfg().get("deviceToken"))


def id_range():
    n = cfg().get("deviceNo") if cfg().get("deviceToken") else None
    return (n * syncdb.RANGE, (n + 1) * syncdb.RANGE) if n else None


def series() -> str:
    n = cfg().get("deviceNo") if cfg().get("deviceToken") else None
    return f"D{n}" if n and n > 1 else ""


# ── HTTP to the website ───────────────────────────────────────────────────────

def _http(method, path, *, body=None, raw=None, base=None, headers=None, timeout=30):
    url = (base or cfg().get("url", "")).rstrip("/") + path
    h = {"Accept": "application/json", **(headers or {})}
    if cfg().get("deviceToken") and base is None:
        h["X-Device-Token"] = cfg()["deviceToken"]
    data = None
    if body is not None:
        data = json.dumps(body, ensure_ascii=False, default=str).encode("utf-8")
        h["Content-Type"] = "application/json"
    elif raw is not None:
        data = raw
        h["Content-Type"] = "application/octet-stream"
    req = urllib.request.Request(url, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        detail = None
        try:
            detail = json.loads(e.read().decode("utf-8")).get("detail")
        except Exception:
            pass
        if e.code == 401 and base is None:
            raise SyncError("This PC is no longer linked to the website — connect it again")
        if e.code == 404 and detail is None:
            raise SyncError("The website address looks wrong — check it")
        raise SyncError(detail if isinstance(detail, str) else f"Website error {e.code}")
    except (urllib.error.URLError, OSError, ValueError):
        raise SyncError("Can't reach the website — check the internet connection")


def _json(method, path, **kw):
    _, _, data = _http(method, path, **kw)
    return json.loads(data.decode("utf-8")) if data else {}


# ── Linking ───────────────────────────────────────────────────────────────────

def _engine():
    from database import engine
    return engine


def _session():
    from database import SessionLocal
    return SessionLocal()


def link(url, clinic, username, password, device_name, strategy=None):
    """Connect this PC to the clinic's website account. Returns {"needsChoice": True}
    when both sides already hold data and the caller hasn't chosen which to keep."""
    url = url.strip().rstrip("/")
    if not url.startswith(("http://", "https://")):
        url = "https://" + url
    clinic = clinic.strip().lower()
    creds = {"username": username, "password": password, "deviceName": device_name}
    hdr = {"X-Clinic": clinic}
    pre = _json("POST", "/api/sync/register", base=url, headers=hdr, body={**creds, "dryRun": True})
    with _engine().connect() as conn:
        local_has = syncdb.has_data(conn)
    cloud_has = bool(pre.get("cloudHasData"))
    if cloud_has and local_has and strategy not in ("upload", "download"):
        return {"needsChoice": True, "clinicName": pre.get("clinicName")}
    strategy = strategy or ("download" if cloud_has else "upload")

    with _run_lock:
        reg = _json("POST", "/api/sync/register", base=url, headers=hdr, body=creds)
        save(url=url, clinic=clinic, clinicName=reg.get("clinicName"), deviceName=device_name,
             deviceToken=reg["deviceToken"], deviceNo=reg["deviceNo"], linked=False,
             pushCursor=0, pullCursor=0, lastError=None, lastSyncAt=None)
        from routers import snapshots
        with tempfile.TemporaryDirectory() as tmp:
            zpath = os.path.join(tmp, "seed.zip")
            if strategy == "upload":
                snapshots.write_zip(zpath)
                with open(zpath, "rb") as f:
                    res = _json("POST", f"/api/sync/seed?force={1 if cloud_has else 0}", raw=f.read(), timeout=600)
                cursor = int(res.get("cursor") or 0)
            else:
                snapshots.take_snapshot("pre-restore")      # this PC's data, kept before replacing it
                _, headers, data = _http("GET", "/api/sync/seed", timeout=600)
                with open(zpath, "wb") as f:
                    f.write(data)
                snapshots.restore_zip(zpath)
                cursor = int({k.lower(): v for k, v in headers.items()}.get("x-sync-cursor") or 0)
        with _engine().begin() as conn:
            syncdb.reset(conn, "local")
        save(linked=True, pushCursor=0, pullCursor=cursor, linkedAt=_now())
    sync_once()
    return status()


def unlink():
    if cfg().get("deviceToken"):
        try:
            _http("POST", "/api/sync/unlink", timeout=10)
        except SyncError:
            pass
    save(linked=False, deviceToken=None, deviceNo=None, lastError=None)


def after_restore():
    """A snapshot was restored: the change log no longer matches the other side."""
    from database import current_clinic, current_engine
    if CLOUD:
        import tenancy
        tenancy.revoke_devices(current_clinic.get())     # desktops must link again
        with current_engine().begin() as conn:
            syncdb.reset(conn, "web")
        return
    with _engine().begin() as conn:
        syncdb.reset(conn, "local")
    if linked():
        save(linked=False, deviceToken=None, deviceNo=None,
             lastError="A backup was restored — connect to the website again to resume syncing")


# ── One sync ──────────────────────────────────────────────────────────────────

def _push():
    while True:
        with _engine().connect() as conn:
            changes, last, more = syncdb.collect(conn, cfg().get("pushCursor", 0), PAGE, only_origin="local")
        if last == cfg().get("pushCursor", 0):
            return
        if changes:
            res = _json("POST", "/api/sync/push", body={"cursor": cfg().get("pullCursor", 0), "changes": changes}, timeout=120)
            for name in res.get("missingFiles") or []:
                p = os.path.join(data_dir(), "attachments", os.path.basename(name))
                if os.path.isfile(p):
                    with open(p, "rb") as f:
                        _http("PUT", f"/api/sync/files/{urllib.parse.quote(name)}", raw=f.read(), timeout=300)
        save(pushCursor=last)
        if not more:
            return


def _pull():
    while True:
        res = _json("GET", f"/api/sync/pull?cursor={cfg().get('pullCursor', 0)}&limit={PAGE}", timeout=120)
        changes = res.get("changes") or []
        if changes:
            db = _session()
            try:
                syncdb.apply(db, changes, "remote", keep_unpushed_after=cfg().get("pushCursor", 0))
                db.commit()
            except Exception:
                db.rollback()
                raise
            finally:
                db.close()
        save(pullCursor=int(res.get("cursor") or cfg().get("pullCursor", 0)))
        if not res.get("more"):
            return


def _files():
    att = os.path.join(data_dir(), "attachments")
    os.makedirs(att, exist_ok=True)
    with _engine().connect() as conn:
        names = [r[0] for r in conn.execute(text("SELECT stored_name FROM attachments"))]
    for name in names:
        if not name or os.path.basename(name) != name or os.path.isfile(os.path.join(att, name)):
            continue
        try:
            _, _, data = _http("GET", f"/api/sync/files/{urllib.parse.quote(name)}", timeout=300)
        except SyncError:
            continue   # not on the website either
        with open(os.path.join(att, name), "wb") as f:
            f.write(data)


def sync_once():
    if not linked() or not _run_lock.acquire(blocking=False):
        return status()
    try:
        save(lastAttemptAt=_now())
        _push()
        _pull()
        _files()
        save(lastSyncAt=_now(), lastError=None)
    except SyncError as e:
        save(lastError=str(e))
    except Exception as e:
        traceback.print_exc()
        save(lastError=f"Sync failed: {e}")
    finally:
        _run_lock.release()
    return status()


# ── Status / background / close ───────────────────────────────────────────────

def _stale_days():
    with _engine().connect() as conn:
        v = conn.execute(text("SELECT sync_stale_days FROM settings WHERE id = 1")).scalar()
    return int(v or 3)


def status():
    c = cfg()
    pending = 0
    if linked():
        with _engine().connect() as conn:
            pending = syncdb.pending_count(conn, c.get("pushCursor", 0))
    stale_days = _stale_days()
    last = c.get("lastSyncAt") or c.get("linkedAt")
    days = None
    if last:
        days = (datetime.now(timezone.utc) - datetime.fromisoformat(last)).total_seconds() / 86400
    return {
        "mode": "local", "linked": linked(), "url": c.get("url"), "clinic": c.get("clinic"),
        "clinicName": c.get("clinicName"), "deviceName": c.get("deviceName"), "deviceNo": c.get("deviceNo") if linked() else None,
        "lastSyncAt": c.get("lastSyncAt"), "lastAttemptAt": c.get("lastAttemptAt"), "lastError": c.get("lastError"),
        "pending": pending, "intervalMin": int(c.get("intervalMin") or 15), "auto": c.get("auto", True) is not False,
        "staleDays": stale_days, "daysSinceSync": round(days, 1) if days is not None else None,
        "stale": bool(linked() and days is not None and days >= stale_days), "running": _run_lock.locked(),
    }


def _loop():
    time.sleep(20)            # let the app finish starting
    while True:
        try:
            c = cfg()
            if linked() and c.get("auto", True) is not False:
                last = c.get("lastAttemptAt")
                gap = (datetime.now(timezone.utc) - datetime.fromisoformat(last)).total_seconds() if last else None
                if gap is None or gap >= int(c.get("intervalMin") or 15) * 60:
                    sync_once()
        except Exception as e:
            print(f"[sync] background sync failed: {e}")
        time.sleep(30)


def start_background():
    if CLOUD or os.environ.get("PAWMED_AUTO_SYNC", "1") == "0":
        return
    threading.Thread(target=_loop, name="pawmed-sync", daemon=True).start()


def on_close():
    """Called by the desktop launcher when the window closes: back up, then try one sync."""
    from routers import snapshots
    try:
        snapshots.take_snapshot("close")
    except Exception as e:
        print(f"[sync] backup on close failed: {e}")
    if linked():
        # Don't hold the closing window for long on a slow connection: whatever isn't
        # sent now goes next time (each page is committed on its own, so stopping is safe).
        t = threading.Thread(target=sync_once, name="pawmed-sync-close", daemon=True)
        t.start()
        t.join(CLOSE_WAIT)
