"""Start the full PawMed app with an isolated, persistent Codespaces test database."""

import argparse
import os
from pathlib import Path
import secrets
import subprocess
import sys
import time
import urllib.request


BACKEND_DIR = Path("/app/backend")
PREVIEW_DIR = Path("/workspaces/.pawmed-preview")
HOST = "127.0.0.1"
PORT = 8000
CLINIC = "pawmed-test"
USERNAME = "test-admin"


def stored_secret(path, generate):
    try:
        with path.open("x", encoding="utf-8") as file:
            file.write(generate() + "\n")
    except FileExistsError:
        pass
    return path.read_text(encoding="utf-8").strip()


def prepare_database():
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True, mode=0o700)
    password = stored_secret(PREVIEW_DIR / "test-password", lambda: secrets.token_urlsafe(24))
    os.environ.update(
        PAWMED_MODE="cloud",
        PAWMED_DATA_DIR=str(PREVIEW_DIR),
        SECRET_KEY=stored_secret(PREVIEW_DIR / "secret-key", lambda: secrets.token_hex(32)),
    )
    sys.path.insert(0, str(BACKEND_DIR))

    import tenancy
    from auth import hash_password
    from database import tenant
    from models import User

    tenancy.init()
    if not tenancy.get_clinic(CLINIC):
        tenancy.create_clinic(CLINIC, "PawMed Test Clinic")
    _, session = tenant(CLINIC)
    with session() as db:
        if not db.query(User).filter_by(username=USERNAME).first():
            db.add(User(
                username=USERNAME,
                password_hash=hash_password(password),
                role="admin",
                display_name="Test Administrator",
            ))
            db.commit()


def ready():
    try:
        with urllib.request.urlopen(f"http://{HOST}:{PORT}/api/health", timeout=1) as response:
            return response.status == 200
    except OSError:
        return False


def start_server():
    if ready():
        return
    prepare_database()
    log_path = PREVIEW_DIR / "preview.log"
    with log_path.open("ab") as log:
        server = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "main:app", "--host", HOST, "--port", str(PORT)],
            cwd=BACKEND_DIR,
            stdin=subprocess.DEVNULL,
            stdout=log,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        if ready():
            return
        if server.poll() is not None:
            break
        time.sleep(0.25)
    if server.poll() is None:
        server.terminate()
    raise SystemExit(f"PawMed did not start. Check {log_path} for details.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--credentials", action="store_true", help="show the first test login locally")
    args = parser.parse_args()
    os.umask(0o077)
    if args.credentials:
        path = PREVIEW_DIR / "test-password"
        if not path.is_file():
            raise SystemExit("Start the PawMed preview first.")
        print(f"Clinic code: {CLINIC}\nUsername: {USERNAME}\nPassword: {path.read_text().strip()}")
        return
    start_server()
    print(f"PawMed preview is ready on http://{HOST}:{PORT}. Open the forwarded port.")


if __name__ == "__main__":
    main()
