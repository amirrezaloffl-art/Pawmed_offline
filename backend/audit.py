"""
Field-level audit trail.

`install(app)` adds a middleware that remembers who is making each API request
(from the Bearer token), and a SQLAlchemy `after_flush` hook that writes one
AuditEntry per created / updated / deleted row — in the same transaction, so an
audit line exists exactly when the change is committed.
"""
import json
from contextvars import ContextVar
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import event, inspect, insert
from sqlalchemy.orm import Session

current_actor: ContextVar = ContextVar("current_actor", default=None)
current_branch: ContextVar = ContextVar("current_branch", default=None)

# Tables that are themselves logs (or too noisy) are not audited.
SKIP_TABLES = {"audit_entries", "activity_log", "stock_movements", "branch_stock"}
# Never store these values — just note that they changed.
SECRET_FIELDS = {"password_hash"}
BLOB_FIELDS = {"clinic_logo", "photo"}
LABEL_FIELDS = ("invoice_number", "number", "name", "username", "drug_name", "text", "day_iso", "department", "test_type")
MAX_TEXT = 500


def _plain(v):
    if v is None or isinstance(v, (bool, int, float)):
        return v
    if isinstance(v, Decimal):
        return float(v)
    if isinstance(v, (datetime, date)):
        return v.isoformat()
    if isinstance(v, (dict, list)):
        s = json.dumps(v, ensure_ascii=False, default=str)
        return v if len(s) <= 2000 else s[:2000] + "…"
    s = str(v)
    return s if len(s) <= MAX_TEXT else s[:MAX_TEXT] + "…"


def _value(field, v):
    if field in SECRET_FIELDS:
        return "•••" if v else None
    if field in BLOB_FIELDS:
        return "[file]" if v else None
    return _plain(v)


def _label(obj):
    for f in LABEL_FIELDS:
        v = getattr(obj, f, None)
        if v:
            return str(v)[:200]
    return None


def _diff(field, old, new, out):
    """Dict JSON columns (record data) are diffed key by key so the trail is readable."""
    if isinstance(old, dict) or isinstance(new, dict):
        o, n = old or {}, new or {}
        for k in sorted(set(o) | set(n)):
            if o.get(k) != n.get(k):
                out[f"{field}.{k}"] = [_plain(o.get(k)), _plain(n.get(k))]
        return
    if old != new:
        out[field] = [_value(field, old), _value(field, new)]


def _changes(obj, mode):
    st = inspect(obj)
    out = {}
    for attr in st.mapper.column_attrs:
        key = attr.key
        hist = st.attrs[key].history
        if mode == "create":
            v = getattr(obj, key)
            if v not in (None, "", [], {}) and key != "id":
                _diff(key, None, v, out)
        elif mode == "delete":
            v = hist.unchanged[0] if hist.unchanged else (hist.deleted[0] if hist.deleted else None)
            if v not in (None, "", [], {}) and key != "id":
                out[key] = [_value(key, v), None]
        elif hist.has_changes():
            old = hist.deleted[0] if hist.deleted else None
            new = hist.added[0] if hist.added else None
            _diff(key, old, new, out)
    return out


def _after_flush(session, _ctx):
    from models import AuditEntry  # local import avoids a cycle at startup
    rows = []
    now = datetime.now().isoformat(timespec="seconds")
    actor = current_actor.get()
    for mode, objs in (("create", session.new), ("update", session.dirty), ("delete", session.deleted)):
        for obj in objs:
            table = getattr(obj, "__tablename__", None)
            if not table or table in SKIP_TABLES:
                continue
            if mode == "update" and not session.is_modified(obj, include_collections=False):
                continue
            ch = _changes(obj, mode)
            if mode == "update" and not ch:
                continue
            # New rows have their primary key by now, but not yet an identity key.
            ident = inspect(obj).identity
            row_id = ident[0] if ident else getattr(obj, "id", None)
            rows.append({"at_iso": now, "actor": actor, "table_name": table, "row_id": row_id,
                         "action": mode, "label": _label(obj), "changes": ch})
    if rows:
        import syncdb
        rng = syncdb.id_range()
        if rng is not None:   # synced database: audit ids come from this place's range too
            first = syncdb.alloc_ids(session.connection(), "audit_entries", len(rows), rng)
            for i, r in enumerate(rows):
                r["id"] = first + i
        session.connection().execute(insert(AuditEntry.__table__), rows)


def install(app):
    from jose import jwt, JWTError
    from auth import SECRET_KEY, ALGORITHM

    event.listen(Session, "after_flush", _after_flush)

    @app.middleware("http")
    async def _who(request, call_next):
        actor = None
        h = request.headers.get("authorization", "")
        if h.lower().startswith("bearer "):
            try:
                actor = jwt.decode(h[7:], SECRET_KEY, algorithms=[ALGORITHM]).get("sub")
            except JWTError:
                actor = None
        branch = request.headers.get("x-branch")
        t1 = current_actor.set(actor)
        t2 = current_branch.set(int(branch) if branch and branch.isdigit() else None)
        try:
            return await call_next(request)
        finally:
            current_actor.reset(t1)
            current_branch.reset(t2)
