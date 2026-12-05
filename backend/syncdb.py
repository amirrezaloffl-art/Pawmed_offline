"""
Database side of online/offline sync (see SYNC-DESIGN.md).

- Triggers record every changed row in `sync_log` (one entry per row, newest wins),
  tagged with where the change came from (`sync_state.origin`).
- `collect` reads changed rows as raw column values; `apply` writes the other
  side's changes, adding stock movements' deltas instead of overwriting counts.
- Ids are minted from a per-place range so rows made offline and online never
  share an id (`install_id_allocator`).
"""
import base64
import json
from datetime import datetime

from sqlalchemy import Integer, event, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from models import Base

RANGE = 2 ** 40                 # ids per place: website 0…2^40, desktop N: N·2^40…
LOCAL_ONLY = {"branch_stock"}   # rebuilt from stock movements on each side

# Where ids come from, set by the mode: None = plain AUTOINCREMENT (unlinked desktop).
_id_range = lambda: None        # noqa: E731
_series = lambda: ""            # noqa: E731


def configure(id_range, series):
    global _id_range, _series
    _id_range, _series = id_range, series


def series() -> str:
    """'' for the first desktop, 'W' for the website, 'D<n>' for other desktops."""
    return _series() or ""


# ── Tables & triggers ─────────────────────────────────────────────────────────

def synced_tables():
    """(table name, key columns) for every table that is synced."""
    out = []
    for t in Base.metadata.sorted_tables:
        if t.name in LOCAL_ONLY:
            continue
        out.append((t.name, [c.name for c in t.primary_key.columns]))
    return out


def _key_sql(cols, ref):
    return " || ':' || ".join(f"CAST({ref}.{c} AS TEXT)" for c in cols)


def install(engine, default_origin):
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE IF NOT EXISTS sync_log (seq INTEGER PRIMARY KEY AUTOINCREMENT, "
                          "tbl TEXT NOT NULL, row_key TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, "
                          "origin TEXT, UNIQUE (tbl, row_key))"))
        conn.execute(text("CREATE TABLE IF NOT EXISTS sync_state (id INTEGER PRIMARY KEY, origin TEXT NOT NULL)"))
        conn.execute(text("CREATE TABLE IF NOT EXISTS sync_ids (tbl TEXT PRIMARY KEY, last_id INTEGER NOT NULL)"))
        conn.execute(text("CREATE TABLE IF NOT EXISTS sync_counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL)"))
        conn.execute(text("CREATE TABLE IF NOT EXISTS sync_conflicts (id INTEGER PRIMARY KEY AUTOINCREMENT, "
                          "at_iso TEXT NOT NULL, tbl TEXT NOT NULL, row_key TEXT NOT NULL, source TEXT, "
                          "reason TEXT NOT NULL, kept TEXT, lost TEXT)"))
        conn.execute(text("INSERT OR IGNORE INTO sync_state (id, origin) VALUES (1, :o)"), {"o": default_origin})
        existing = {r[0] for r in conn.execute(text("SELECT name FROM sqlite_master WHERE type='trigger'"))}
        tables = {r[0] for r in conn.execute(text("SELECT name FROM sqlite_master WHERE type='table'"))}
        origin = "(SELECT origin FROM sync_state WHERE id = 1)"
        for name, cols in synced_tables():
            if name not in tables:
                continue
            for kind, when, ref, deleted in (("ai", "INSERT", "NEW", 0), ("au", "UPDATE", "NEW", 0), ("ad", "DELETE", "OLD", 1)):
                trg = f"sync_{kind}_{name}"
                if trg in existing:
                    continue
                conn.execute(text(
                    f"CREATE TRIGGER {trg} AFTER {when} ON {name} BEGIN "
                    f"INSERT OR REPLACE INTO sync_log (tbl, row_key, deleted, origin) "
                    f"VALUES ('{name}', {_key_sql(cols, ref)}, {deleted}, {origin}); END"))


def reset(conn, origin):
    """Start the change log afresh (after a whole database was copied from the other side)."""
    conn.execute(text("DELETE FROM sync_log"))
    conn.execute(text("DELETE FROM sync_ids"))
    conn.execute(text("DELETE FROM sync_conflicts"))
    conn.execute(text("UPDATE sync_state SET origin = :o WHERE id = 1"), {"o": origin})


def max_seq(conn) -> int:
    return int(conn.execute(text("SELECT COALESCE(MAX(seq), 0) FROM sync_log")).scalar() or 0)


def pending_count(conn, since: int) -> int:
    return int(conn.execute(text("SELECT COUNT(*) FROM sync_log WHERE seq > :s AND origin = 'local'"),
                            {"s": since}).scalar() or 0)


def has_data(conn) -> bool:
    for t in ("owners", "pets", "invoices", "appointments", "inventory_items", "medical_records"):
        if conn.execute(text(f"SELECT 1 FROM {t} LIMIT 1")).first():
            return True
    return False


# ── Id ranges ─────────────────────────────────────────────────────────────────

def _allocatable(table):
    pk = list(table.primary_key.columns)
    return len(pk) == 1 and isinstance(pk[0].type, Integer) and pk[0].default is None and table.name not in LOCAL_ONLY


def alloc_ids(conn, tbl: str, k: int, rng):
    """First of k fresh ids for `tbl` inside this place's range (atomic: holds the write lock)."""
    base, top = rng
    conn.execute(text(f"INSERT OR IGNORE INTO sync_ids (tbl, last_id) "
                      f"SELECT :t, COALESCE(MAX(id), :b) FROM {tbl} WHERE id >= :b AND id < :top"),
                 {"t": tbl, "b": base, "top": top})
    last = conn.execute(text("UPDATE sync_ids SET last_id = last_id + :k WHERE tbl = :t RETURNING last_id"),
                        {"k": k, "t": tbl}).scalar()
    return last - k + 1


def id_range():
    return _id_range()


def install_id_allocator():
    @event.listens_for(Session, "before_flush")
    def _assign_ids(session, _ctx, _inst):
        rng = _id_range()
        if rng is None:
            return
        todo = {}
        for obj in session.new:
            table = getattr(obj, "__table__", None)
            if table is None or not _allocatable(table) or getattr(obj, "id", None) is not None:
                continue
            todo.setdefault(table.name, []).append(obj)
        conn = session.connection()
        for tbl, objs in todo.items():
            first = alloc_ids(conn, tbl, len(objs), rng)
            for i, obj in enumerate(objs):
                obj.id = first + i


def next_number(conn, table: str, column: str, prefix: str, width: int = 0) -> str:
    """Next free '<prefix><n>' (e.g. 'PO-W-12'). The counter is this place's own, so two
    places never mint the same number; it starts after the highest one already there."""
    name = f"{table}:{prefix}"
    if not conn.execute(text("SELECT 1 FROM sync_counters WHERE name = :n"), {"n": name}).first():
        glob = "".join(f"[{ch}]" if ch in "*?[]" else ch for ch in prefix) + "[0-9]*"
        start = conn.execute(text(f"SELECT MAX(CAST(SUBSTR({column}, :p) AS INTEGER)) FROM {table} WHERE {column} GLOB :g"),
                             {"p": len(prefix) + 1, "g": glob}).scalar() or 0
        conn.execute(text("INSERT OR IGNORE INTO sync_counters (name, value) VALUES (:n, :v)"), {"n": name, "v": start})
    while True:
        n = conn.execute(text("UPDATE sync_counters SET value = value + 1 WHERE name = :n RETURNING value"),
                         {"n": name}).scalar()
        number = f"{prefix}{n:0{width}d}" if width else f"{prefix}{n}"
        if not conn.execute(text(f"SELECT 1 FROM {table} WHERE {column} = :v"), {"v": number}).first():
            return number


# ── Reading changes ───────────────────────────────────────────────────────────

def _plain(v):
    if isinstance(v, (bytes, bytearray, memoryview)):
        return {"$b64": base64.b64encode(bytes(v)).decode()}
    return v


def _unplain(v):
    if isinstance(v, dict) and "$b64" in v:
        return base64.b64decode(v["$b64"])
    return v


def _keys():
    return dict(synced_tables())


def _where(cols, key):
    parts = key.split(":") if len(cols) > 1 else [key]
    return " AND ".join(f"{c} = :k{i}" for i, c in enumerate(cols)), {f"k{i}": int(p) for i, p in enumerate(parts)}


def read_row(conn, tbl, cols, key):
    where, params = _where(cols, key)
    r = conn.execute(text(f"SELECT * FROM {tbl} WHERE {where}"), params).mappings().first()
    return {k: _plain(v) for k, v in r.items()} if r else None


def collect(conn, since: int, limit: int, only_origin=None, not_origin=None):
    """Changes after `since` as [{t, k, d, r}], plus the last seq included."""
    sql = "SELECT seq, tbl, row_key, deleted FROM sync_log WHERE seq > :s"
    params = {"s": since, "n": limit}
    if only_origin:
        sql += " AND origin = :o"
        params["o"] = only_origin
    if not_origin:
        sql += " AND (origin IS NULL OR origin != :x)"
        params["x"] = not_origin
    rows = conn.execute(text(sql + " ORDER BY seq LIMIT :n"), params).all()
    keys = _keys()
    out, last = [], since
    for seq, tbl, key, deleted in rows:
        last = seq
        cols = keys.get(tbl)
        if not cols:
            continue
        row = None if deleted else read_row(conn, tbl, cols, key)
        out.append({"t": tbl, "k": key, "d": 1 if row is None else 0, "r": row})
    return out, last, len(rows) == limit


# ── Applying the other side's changes ─────────────────────────────────────────

def _columns(conn, tbl, cache):
    if tbl not in cache:
        cache[tbl] = {r[1] for r in conn.execute(text(f"PRAGMA table_info({tbl})"))}
    return cache[tbl]


def _conflict(conn, tbl, key, source, reason, kept, lost):
    conn.execute(text("INSERT INTO sync_conflicts (at_iso, tbl, row_key, source, reason, kept, lost) "
                      "VALUES (:a, :t, :k, :s, :r, :kept, :lost)"),
                 {"a": datetime.now().isoformat(timespec="seconds"), "t": tbl, "k": key, "s": source, "r": reason,
                  "kept": json.dumps(kept, ensure_ascii=False, default=str) if kept is not None else None,
                  "lost": json.dumps(lost, ensure_ascii=False, default=str) if lost is not None else None})


def _log_entry(conn, tbl, key):
    return conn.execute(text("SELECT seq, origin FROM sync_log WHERE tbl = :t AND row_key = :k"),
                        {"t": tbl, "k": key}).first()


def apply(session: Session, changes, source: str, *, keep_unpushed_after=None, seen_until=None):
    """Write the other side's changes in this session's transaction (the caller commits).

    keep_unpushed_after — desktop: skip rows changed here after this seq (not pushed yet).
    seen_until — website: a row changed here after the sender's last pull is a conflict;
                 the sender's version wins and ours is kept in sync_conflicts.
    """
    conn = session.connection()
    prev = conn.execute(text("SELECT origin FROM sync_state WHERE id = 1")).scalar()
    conn.execute(text("UPDATE sync_state SET origin = :o WHERE id = 1"), {"o": source})
    keys, cache = _keys(), {}
    stats = {"applied": 0, "skipped": 0, "conflicts": 0}
    new_moves, invoices, new_branch = [], set(), False
    try:
        for ch in changes:
            tbl, key, row = ch.get("t"), str(ch.get("k")), ch.get("r")
            cols = keys.get(tbl)
            have = _columns(conn, tbl, cache) if cols else set()
            if not cols or not have:
                stats["skipped"] += 1
                continue
            entry = _log_entry(conn, tbl, key)
            if entry and keep_unpushed_after is not None and entry.origin == "local" and entry.seq > keep_unpushed_after:
                stats["skipped"] += 1          # changed here too; ours goes up on the next push
                continue
            current = read_row(conn, tbl, cols, key)
            if entry and seen_until is not None and entry.origin != source and entry.seq > seen_until and current != row:
                _conflict(conn, tbl, key, source, "changed in both places", row, current)
                stats["conflicts"] += 1
            where, params = _where(cols, key)
            if ch.get("d") or row is None:
                if current is not None:
                    conn.execute(text(f"DELETE FROM {tbl} WHERE {where}"), params)
                stats["applied"] += 1
                continue
            if current == row:                 # already the same here (e.g. a re-pulled page)
                stats["applied"] += 1
                continue
            data = {c: _unplain(v) for c, v in row.items() if c in have}
            if tbl == "inventory_items":
                # Counts move only through stock movements (below), never by overwrite.
                if current is not None:
                    data.pop("quantity", None)
                else:
                    data["quantity"] = 0
            if tbl == "stock_movements" and current is None:
                new_moves.append(data)
            if tbl == "payments":
                for inv in (data.get("invoice_id"), (current or {}).get("invoice_id")):
                    if inv:
                        invoices.add(inv)
            if tbl == "branches" and current is None:
                new_branch = True
            # Plain UPDATE / INSERT (not an upsert): an upsert would override the
            # change-log trigger's INSERT OR REPLACE and fail on its UNIQUE key.
            if current is not None:
                upd = [n for n in data if n not in cols]
                if not upd:
                    stats["applied"] += 1
                    continue
                sql = f"UPDATE {tbl} SET {', '.join(f'{n} = :{n}' for n in upd)} WHERE {where}"
                data = {**{n: data[n] for n in upd}, **params}
            else:
                sql = f"INSERT INTO {tbl} ({', '.join(data)}) VALUES ({', '.join(':' + n for n in data)})"
            try:
                with session.begin_nested():
                    session.connection().execute(text(sql), data)
                stats["applied"] += 1
            except IntegrityError as e:   # e.g. the same username made in both places
                _conflict(conn, tbl, key, source, f"not applied: {str(e.orig)[:200]}", current, row)
                stats["conflicts"] += 1
                if tbl == "stock_movements" and new_moves and new_moves[-1] is data:
                    new_moves.pop()

        if new_branch:
            _init_branch_stock(conn)
        for m in new_moves:
            _add_stock(conn, m)
        if invoices:
            _recalc(session, invoices)
    finally:
        session.connection().execute(text("UPDATE sync_state SET origin = :o WHERE id = 1"), {"o": prev})
    return stats


def _init_branch_stock(conn):
    """The first branch was made on the other side: hold all stock there, as branches.py does."""
    if conn.execute(text("SELECT COUNT(*) FROM branch_stock")).scalar():
        return
    main = conn.execute(text("SELECT MIN(id) FROM branches")).scalar()
    if main:
        conn.execute(text("INSERT INTO branch_stock (item_id, branch_id, quantity) "
                          "SELECT id, :b, quantity FROM inventory_items WHERE quantity != 0"), {"b": main})


def _add_stock(conn, m):
    delta, item = int(m.get("delta") or 0), m.get("item_id")
    if not delta or not item:
        return
    conn.execute(text("UPDATE inventory_items SET quantity = COALESCE(quantity, 0) + :d WHERE id = :i"),
                 {"d": delta, "i": item})
    if m.get("branch_id"):
        conn.execute(text("INSERT INTO branch_stock (item_id, branch_id, quantity) VALUES (:i, :b, :d) "
                          "ON CONFLICT(item_id, branch_id) DO UPDATE SET quantity = COALESCE(quantity, 0) + excluded.quantity"),
                     {"i": item, "b": m["branch_id"], "d": delta})


def _recalc(session, invoice_ids):
    from ledger import recalc_invoice
    from models import Invoice
    session.expire_all()
    for iid in invoice_ids:
        inv = session.get(Invoice, iid)
        if inv is not None:
            recalc_invoice(session, inv)
    session.flush()


def conflicts(conn, limit=100):
    rows = conn.execute(text("SELECT id, at_iso, tbl, row_key, source, reason, kept, lost FROM sync_conflicts "
                             "ORDER BY id DESC LIMIT :n"), {"n": limit}).mappings().all()
    return [dict(r) for r in rows]
