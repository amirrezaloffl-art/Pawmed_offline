"""Adapt the real PawMed API to a single browser worker for test data."""

import base64
import json
import os
from pathlib import Path
import secrets
import sys

import anyio
import httpx
import passlib.context

_client = None


async def _serial_call(func, *args, **options):
    return func(*args)


class _BrowserPasswordContext(passlib.context.CryptContext):
    def __init__(self, *args, **kwargs):
        # A browser preview starts with its own database and password scheme.
        kwargs["schemes"] = ["pbkdf2_sha256"]
        super().__init__(*args, **kwargs)


def initialize(folder, username=None, password=None):
    global _client
    state = Path(folder)
    configured = state / "initialized"
    if not configured.is_file():
        if not username or not (1 <= len(username) <= 64) or not (12 <= len(password or "") <= 128):
            raise ValueError("Enter a username and a password of 12 to 128 characters.")
    elif username is not None:
        raise ValueError("This device already has a test account.")

    secret_file = state / "session-key"
    if not secret_file.exists():
        secret_file.write_text(secrets.token_hex(32))
    os.environ.update(
        PAWMED_MODE="local",
        PAWMED_LAN="1",
        PAWMED_AUTO_BACKUP="0",
        PAWMED_AUTO_SYNC="0",
        PAWMED_DATA_DIR=str(state),
        DATABASE_URL=f"sqlite:///{state / 'pawmed.db'}",
        SECRET_KEY=secret_file.read_text().strip(),
    )
    sys.path.insert(0, "/pawmed/backend")
    anyio.to_thread.run_sync = _serial_call
    previous_context = passlib.context.CryptContext
    passlib.context.CryptContext = _BrowserPasswordContext
    try:
        if username is not None:
            from auth import hash_password

            os.environ["CLINIC_PASSWORD_HASH"] = hash_password(password)

        from main import app
    finally:
        passlib.context.CryptContext = previous_context
        os.environ.pop("CLINIC_PASSWORD_HASH", None)

    if username is not None:
        from database import SessionLocal
        from models import User

        with SessionLocal() as db:
            account = db.query(User).filter_by(username="clinic").one()
            account.username = username
            db.commit()
        configured.touch()

    _client = httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://browser.local",
    )


async def dispatch(raw):
    message = json.loads(raw)
    path = message["url"]
    if not path.startswith("/api/"):
        raise ValueError("Invalid local request path.")
    if path.startswith("/api/sync/") and message["method"] != "GET":
        return json.dumps({
            "status": 403,
            "headers": [["content-type", "application/json"]],
            "body": base64.b64encode(b'{"detail":"Cloud sync is not available in this test build."}').decode("ascii"),
        })
    response = await _client.request(
        message["method"], path, headers=message["headers"],
        content=base64.b64decode(message["body"]) if message["body"] is not None else None,
    )
    return json.dumps({
        "status": response.status_code,
        "headers": list(response.headers.multi_items()),
        "body": base64.b64encode(response.content).decode("ascii"),
    })
