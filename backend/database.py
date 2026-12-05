import sys
import os
import threading
from contextvars import ContextVar
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from dotenv import load_dotenv

load_dotenv()

# "local": the desktop app (one clinic, one database).
# "cloud": the website — one database per clinic, chosen per request (tenancy.py).
MODE = os.environ.get("PAWMED_MODE", "local").strip().lower()
CLOUD = MODE == "cloud"

# The clinic the current request (or background job) works for — cloud mode only.
current_clinic: ContextVar = ContextVar("current_clinic", default=None)


def _appdata_dir() -> str:
    appdata = os.environ.get("APPDATA", os.path.join(os.path.expanduser("~"), "AppData", "Roaming"))
    return os.path.join(appdata, "PawMed")


def _resolve_database_url():
    url = os.environ.get("DATABASE_URL")
    if url:
        return url

    if getattr(sys, 'frozen', False):
        # Installed / PyInstaller bundle: store database in AppData so it
        # survives updates and is writable even when installed to Program Files.
        db_dir = _appdata_dir()
        os.makedirs(db_dir, exist_ok=True)
        return f"sqlite:///{os.path.join(db_dir, 'pawmed.db')}"

    # Development: keep the db file next to main.py in the backend folder
    return "sqlite:///./pawmed.db"


def _make_engine(url: str):
    # timeout: wait for another writer (a sync batch, a second device) instead of failing at once.
    connect_args = {"check_same_thread": False, "timeout": 30} if url.startswith("sqlite") else {}
    return create_engine(url, connect_args=connect_args, pool_pre_ping=True)


if CLOUD:
    DATABASE_URL = None
    engine = None
    SessionLocal = None
else:
    DATABASE_URL = _resolve_database_url()
    engine = _make_engine(DATABASE_URL)
    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)


def data_root() -> str:
    """Top data folder: beside the database (desktop) or the website's disk (cloud)."""
    if getattr(sys, 'frozen', False):
        base = _appdata_dir()
    else:
        base = os.path.dirname(os.path.abspath(__file__))
    path = os.environ.get("PAWMED_DATA_DIR", base)
    os.makedirs(path, exist_ok=True)
    return path


# ── Cloud: one SQLite database per clinic ─────────────────────────────────────
_tenants = {}
_tenant_lock = threading.Lock()


def clinic_dir(code: str) -> str:
    path = os.path.join(data_root(), "clinics", code)
    os.makedirs(path, exist_ok=True)
    return path


def tenant(code: str):
    """(engine, sessionmaker) for a clinic, opened and migrated on first use."""
    t = _tenants.get(code)
    if t:
        return t
    with _tenant_lock:
        t = _tenants.get(code)
        if not t:
            eng = _make_engine(f"sqlite:///{os.path.join(clinic_dir(code), 'pawmed.db')}")
            import migrations
            migrations.run(eng)
            t = (eng, sessionmaker(bind=eng, autocommit=False, autoflush=False))
            _tenants[code] = t
    return t


def _need_clinic() -> str:
    code = current_clinic.get()
    if not code:
        raise HTTPException(status_code=401, detail="Unknown clinic code — check it and sign in again")
    return code


def current_engine():
    """The database engine for this request: the desktop's, or the signed-in clinic's."""
    return tenant(_need_clinic())[0] if CLOUD else engine


def new_session():
    return tenant(_need_clinic())[1]() if CLOUD else SessionLocal()


def get_db():
    db = new_session()
    try:
        yield db
    finally:
        db.close()


def data_dir() -> str:
    """Folder for files that live beside the database (attachments, auto-backups)."""
    return clinic_dir(_need_clinic()) if CLOUD else data_root()
