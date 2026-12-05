import os
from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from database import CLOUD, MODE, engine, SessionLocal
from models import Base, User
from passlib.context import CryptContext

_pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")

from routers import auth
from routers import users as users_router
from routers import settings
from routers import owners
from routers import pets
from routers import appointments
from routers import medical_records
from routers import invoices
from routers import estimates
from routers import inventory
from routers import services
from routers import symptoms
from routers import drugs
from routers import activity_log
from routers import restore
from routers import vaccines
from routers import lab_results
from routers import dept_records
from routers import petshop
from routers import reminders
from routers import clinical
from routers import snapshots
from routers import purchasing
from routers import stock_transfers
from routers import payments
from routers import audit_log
from routers import search
from routers import branches
from routers import sync as sync_router
import audit
import syncdb
import sync_client
import tenancy

# ── Online/offline sync: where new ids and visible numbers come from ──────────
if CLOUD:
    syncdb.configure(lambda: (0, syncdb.RANGE), lambda: "W")
else:
    syncdb.configure(sync_client.id_range, sync_client.series)
syncdb.install_id_allocator()

# ── Create tables and bring an older database up to the current schema ───────
# (website: each clinic's database is migrated when it is first opened)
import migrations
if not CLOUD:
    migrations.run(engine)

# ── Seed default admin user (runs only when the users table is empty) ─────────
def _seed_users():
    if CLOUD:   # website clinics get their admin from scripts/clinics.py
        return
    db = SessionLocal()
    try:
        if db.query(User).count() == 0:
            db.add(User(
                username="clinic",
                password_hash=os.environ.get(
                    "CLINIC_PASSWORD_HASH",
                    _pwd.hash("clinic1234")
                ),
                role="admin",
                display_name="Administrator",
            ))
            db.commit()
    finally:
        db.close()

_seed_users()

# ── App ───────────────────────────────────────────────────────────────────────
app = FastAPI(
    title="PawMed API",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)

# ── CORS ──────────────────────────────────────────────────────────────────────
_origins_raw = os.environ.get(
    "ALLOWED_ORIGINS",
    "http://localhost:8000,http://127.0.0.1:8000,http://localhost:5500,http://127.0.0.1:5500"
)
origins = [o.strip() for o in _origins_raw.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(auth.router)
app.include_router(users_router.router)
app.include_router(settings.router)
app.include_router(owners.router)
app.include_router(pets.router)
app.include_router(appointments.router)
app.include_router(medical_records.router)
app.include_router(invoices.router)
app.include_router(estimates.router)
app.include_router(inventory.router)
app.include_router(services.router)
app.include_router(symptoms.router)
app.include_router(drugs.router)
app.include_router(activity_log.router)
app.include_router(restore.router)
app.include_router(vaccines.router)
app.include_router(lab_results.router)
app.include_router(dept_records.router)
app.include_router(petshop.router)
app.include_router(reminders.router)
app.include_router(clinical.router)
app.include_router(snapshots.router)
app.include_router(purchasing.router)
app.include_router(stock_transfers.router)
app.include_router(payments.router)
app.include_router(audit_log.router)
app.include_router(search.router)
app.include_router(branches.router)
app.include_router(sync_router.router)
branches.install_stamping()
audit.install(app)
tenancy.install(app)
snapshots.start_auto_backups()
sync_client.start_background()

@app.get("/api/health")
def health():
    return {"status": "ok", "mode": MODE}

# ── Serve the frontend static files ───────────────────────────────────────────
# Using a GET route instead of app.mount("/", StaticFiles(...)) so that the
# StaticFiles catch-all never intercepts POST/PUT/DELETE requests to /api/*
import sys as _sys
if getattr(_sys, 'frozen', False):
    # PyInstaller bundle: data files live in sys._MEIPASS. The React build is
    # bundled under "react/"; the vanilla frontend (+ petshop-app) at the root.
    _BUNDLE = getattr(_sys, '_MEIPASS', os.path.dirname(_sys.executable))
    _REACT_DIR = os.path.join(_BUNDLE, "react")
    _VANILLA_DIR = _BUNDLE
else:
    # Development: sibling folders one level above backend/.
    _ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    _REACT_DIR = os.path.realpath(os.environ.get(
        "PAWMED_WEB_BUILD_DIR", os.path.join(_ROOT, "frontend-react", "dist")
    ))
    _VANILLA_DIR = os.path.realpath(os.path.join(_ROOT, "frontend"))

# Serve the React SPA when a build is present; otherwise fall back to the
# vanilla frontend. The Pet shop (standalone Appavet PWA) always comes from the
# vanilla tree, since it is not part of the React bundle.
_USE_REACT = os.path.isfile(os.path.join(_REACT_DIR, "index.html"))
if CLOUD and not _USE_REACT:
    raise RuntimeError("Cloud mode needs the complete React build (npm run build in frontend-react)")
_FRONTEND_DIR = _REACT_DIR if _USE_REACT else _VANILLA_DIR

# Local/offline app: never let the browser serve stale HTML/JS from cache.
# "no-cache" allows storage but forces revalidation (fast 304 via ETag when
# unchanged), so navigating between pages always gets the latest markup/scripts.
_NO_CACHE = {"Cache-Control": "no-cache"}


@app.get("/{full_path:path}")
async def _serve_frontend(full_path: str):
    # Missing API routes must stay API errors, never a successful HTML response.
    prefix = full_path.split("/", 1)[0]
    if prefix == "api":
        raise HTTPException(status_code=404)
    # Pet shop static assets resolve against the vanilla tree in every mode.
    base = _VANILLA_DIR if prefix == "petshop-app" else _FRONTEND_DIR
    target = os.path.realpath(os.path.join(base, full_path))
    root = os.path.realpath(base)
    if os.path.commonpath([target, root]) != root:
        raise HTTPException(status_code=403)
    if os.path.isfile(target):
        return FileResponse(target, headers=_NO_CACHE)
    index = os.path.join(target, "index.html")
    if os.path.isfile(index):
        return FileResponse(index, headers=_NO_CACHE)
    if base == _REACT_DIR and prefix == "assets":
        raise HTTPException(status_code=404)
    # SPA fallback — client-side routes (e.g. /patients/5) get the app shell.
    root_index = os.path.join(base, "index.html")
    if os.path.isfile(root_index):
        return FileResponse(root_index, headers=_NO_CACHE)
    raise HTTPException(status_code=404)
