"""
Website operator tool: manage clinic accounts (cloud mode).

Usage (on the server, same PAWMED_DATA_DIR as the website):
  python clinics.py create <code> "<Clinic name>" <admin-username> <admin-password>
  python clinics.py list              every clinic: last web sign-in, desktops and their last sync
  python clinics.py disable <code>    block sign-in and sync (data is kept)
  python clinics.py enable <code>
"""
import os
import sys
from datetime import datetime, timezone

_BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, _BACKEND_DIR)
os.chdir(_BACKEND_DIR)
os.environ["PAWMED_MODE"] = "cloud"
from dotenv import load_dotenv
load_dotenv(os.path.join(_BACKEND_DIR, ".env"))

import syncdb
import tenancy
from auth import hash_password
from database import current_clinic, tenant
from models import User

syncdb.configure(lambda: (0, syncdb.RANGE), lambda: "W")
syncdb.install_id_allocator()


def _ago(iso):
    if not iso:
        return "never"
    days = (datetime.now(timezone.utc) - datetime.fromisoformat(iso)).total_seconds() / 86400
    return f"{iso[:16].replace('T', ' ')} ({days:.0f}d ago)" if days >= 1 else f"{iso[:16].replace('T', ' ')} (today)"


def create(code, name, username, password):
    code = tenancy.create_clinic(code, name)
    tok = current_clinic.set(code)
    try:
        db = tenant(code)[1]()
        try:
            db.add(User(username=username, password_hash=hash_password(password), role="admin", display_name="Administrator"))
            db.commit()
        finally:
            db.close()
    finally:
        current_clinic.reset(tok)
    print(f"Clinic '{code}' created. Sign in on the website with clinic code '{code}' and user '{username}'.")


def list_all():
    for c in tenancy.list_clinics():
        state = "" if c["active"] else "  [disabled]"
        print(f"{c['code']:<24} {c['name']}{state}")
        print(f"    last web sign-in: {_ago(c['last_web_at'])}")
        for d in tenancy.list_devices(c["code"]):
            if not d["revoked"]:
                print(f"    desktop #{d['device_no']} {d['name'] or '':<20} last sync: {_ago(d['last_sync_at'])}")


def main(argv):
    tenancy.init()
    if len(argv) == 5 and argv[0] == "create":
        create(*argv[1:])
    elif argv[:1] == ["list"]:
        list_all()
    elif len(argv) == 2 and argv[0] in ("disable", "enable"):
        tenancy.set_active(argv[1], argv[0] == "enable")
        print(f"Clinic '{argv[1]}' {argv[0]}d.")
    else:
        print(__doc__)
        sys.exit(1)


if __name__ == "__main__":
    main(sys.argv[1:])
