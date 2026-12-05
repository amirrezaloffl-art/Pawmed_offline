"""Database schema migrations, run at startup and again after a snapshot restore,
so an older database (an old install, or a snapshot taken before a change) is
always brought up to the current schema before it is used.

Every step is idempotent: running it on an up-to-date database changes nothing.
"""
import os
import shutil
from datetime import datetime

from sqlalchemy import Integer, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.dialects import sqlite
from sqlalchemy.schema import CreateIndex, CreateTable

from models import Base


def run(engine):
    Base.metadata.create_all(bind=engine)
    _migrate_users(engine)
    _migrate_tier3(engine)
    _add_missing_columns(engine)
    _migrate_autoincrement(engine)
    _migrate_branches(engine)
    # Change capture for online/offline sync (CHANGE-043): last, since the steps
    # above may rebuild tables (which drops their triggers).
    import syncdb
    from database import CLOUD
    syncdb.install(engine, "web" if CLOUD else "local")


# ── Users: role / display_name ────────────────────────────────────────────────
def _migrate_users(engine):
    with engine.begin() as conn:
        cols = {r[1] for r in conn.execute(text("PRAGMA table_info(users)"))}
        if "role" not in cols:
            conn.execute(text("ALTER TABLE users ADD COLUMN role VARCHAR(30) NOT NULL DEFAULT 'admin'"))
        if "display_name" not in cols:
            conn.execute(text("ALTER TABLE users ADD COLUMN display_name VARCHAR(120)"))


# ── Purchasing / payments columns (CHANGE-037) ────────────────────────────────
def _migrate_tier3(engine):
    with engine.begin() as conn:
        inv = {r[1] for r in conn.execute(text("PRAGMA table_info(inventory_items)"))}
        for col, ddl in (("unit_cost", "BIGINT"), ("reorder_level", "INTEGER"), ("reorder_qty", "INTEGER")):
            if col not in inv:
                conn.execute(text(f"ALTER TABLE inventory_items ADD COLUMN {col} {ddl}"))
        invc = {r[1] for r in conn.execute(text("PRAGMA table_info(invoices)"))}
        if "vet" not in invc:
            conn.execute(text("ALTER TABLE invoices ADD COLUMN vet VARCHAR(120)"))
        # One-time backfill: invoices paid before the payments ledger existed get a
        # single "other" payment dated on the invoice, so reports and balances agree.
        if conn.execute(text("SELECT COUNT(*) FROM payments")).scalar() == 0:
            conn.execute(text(
                "INSERT INTO payments (invoice_id, owner_id, kind, method, amount, note, by, at_iso, voided) "
                "SELECT id, owner_id, 'payment', 'other', amount_paid, 'Recorded before payment tracking', NULL, "
                "substr(date_iso, 1, 10) || 'T12:00', 0 FROM invoices WHERE amount_paid > 0"))


# ── Any other column the models have but an older database lacks ──────────────
# (replaces the hand-run migrate_v2.py / migrate_lab.py scripts, which were tied
# to backend/pawmed.db and never ran on an installed copy).
def _add_missing_columns(engine):
    dialect = sqlite.dialect()
    with engine.begin() as conn:
        existing = {r[0] for r in conn.execute(text("SELECT name FROM sqlite_master WHERE type='table'"))}
        for table in Base.metadata.sorted_tables:
            if table.name not in existing:
                continue
            have = {r[1] for r in conn.execute(text(f"PRAGMA table_info({table.name})"))}
            for col in table.columns:
                if col.name in have:
                    continue
                ddl = f"ALTER TABLE {table.name} ADD COLUMN {col.name} {col.type.compile(dialect=dialect)}"
                default = _literal_default(col)
                if default is not None:
                    ddl += f" {'NOT NULL ' if not col.nullable else ''}DEFAULT {default}"
                conn.execute(text(ddl))


def _literal_default(col):
    d = col.default
    if d is None or not getattr(d, "is_scalar", False):
        return None
    v = d.arg
    if isinstance(v, bool):
        return "1" if v else "0"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, str):
        return "'" + v.replace("'", "''") + "'"
    return None


# ── Never reuse ids ───────────────────────────────────────────────────────────
# SQLite without AUTOINCREMENT hands the highest deleted id to the next new row.
# Foreign keys aren't enforced, so rows left pointing at a deleted record (payments,
# lab results, reminders…) silently attach to the new one. Rebuild each table
# with AUTOINCREMENT once; a copy of the database is kept first.
def _set_autoincrement():
    for table in Base.metadata.tables.values():
        pk = list(table.primary_key.columns)
        if len(pk) == 1 and isinstance(pk[0].type, Integer):
            table.dialect_kwargs["sqlite_autoincrement"] = True


_set_autoincrement()   # also makes create_all build new tables with AUTOINCREMENT


def _migrate_autoincrement(engine):
    dialect = sqlite.dialect()
    with engine.connect() as conn:
        sql = dict(conn.execute(text("SELECT name, sql FROM sqlite_master WHERE type='table'")).all())
    todo = [t for t in Base.metadata.sorted_tables
            if t.dialect_kwargs.get("sqlite_autoincrement") and t.name in sql
            and "AUTOINCREMENT" not in (sql[t.name] or "").upper()]
    if not todo:
        return
    _backup_db(engine, "pre-autoincrement")
    try:
        _rebuild(engine, todo, dialect)
    except Exception as e:  # all-or-nothing; the app still works without it
        print(f"[migrations] AUTOINCREMENT rebuild skipped: {e}")


def _rebuild(engine, todo, dialect):
    with engine.begin() as conn:
        # Rows are copied with their ids unchanged; foreign keys are off (the default).
        for table in todo:
            tmp = f"{table.name}__rebuild"
            have = [r[1] for r in conn.execute(text(f"PRAGMA table_info({table.name})"))]
            cols = ", ".join(c.name for c in table.columns if c.name in have)
            ddl = str(CreateTable(table).compile(dialect=dialect)).replace(
                f"CREATE TABLE {table.name} (", f"CREATE TABLE {tmp} (", 1)
            conn.execute(text(f"DROP TABLE IF EXISTS {tmp}"))
            conn.execute(text(ddl))
            conn.execute(text(f"INSERT INTO {tmp} ({cols}) SELECT {cols} FROM {table.name}"))
            conn.execute(text(f"DROP TABLE {table.name}"))
            conn.execute(text(f"ALTER TABLE {tmp} RENAME TO {table.name}"))
            for idx in table.indexes:
                try:
                    conn.execute(CreateIndex(idx, if_not_exists=True))
                except IntegrityError:  # old data breaks a newer UNIQUE index: keep a plain one
                    conn.execute(text(f"CREATE INDEX IF NOT EXISTS {idx.name} ON {table.name} "
                                      f"({', '.join(c.name for c in idx.columns)})"))


def _backup_db(engine, label):
    path = engine.url.database
    if not path or path == ":memory:" or not os.path.isfile(path):
        return
    folder = os.path.join(os.path.dirname(os.path.abspath(path)), "backups")
    os.makedirs(folder, exist_ok=True)
    stamp = datetime.now().strftime("%Y-%m-%dT%H-%M-%S")
    shutil.copy2(path, os.path.join(folder, f"pawmed-{label}-{stamp}.db"))


# ── Branch columns (CHANGE-038) and per-branch stock (CHANGE-039) ─────────────
def _migrate_branches(engine):
    from models import BRANCHED_TABLES
    with engine.begin() as conn:
        for table in (*BRANCHED_TABLES, "users"):
            cols = {r[1] for r in conn.execute(text(f"PRAGMA table_info({table})"))}
            if "branch_id" not in cols:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN branch_id INTEGER"))
        # day_closes was created with UNIQUE(day_iso); closes are now per day *and* branch.
        uniq = [r for r in conn.execute(text("PRAGMA index_list(day_closes)")) if r[2] == 1 and str(r[1]).startswith("sqlite_autoindex")]
        if uniq:
            conn.execute(text("ALTER TABLE day_closes RENAME TO day_closes_old"))
            conn.execute(text(
                "CREATE TABLE day_closes (id INTEGER PRIMARY KEY AUTOINCREMENT, day_iso VARCHAR(10) NOT NULL, branch_id INTEGER, "
                "totals JSON NOT NULL, expected_cash BIGINT NOT NULL, counted_cash BIGINT NOT NULL, difference BIGINT NOT NULL, "
                "notes TEXT, closed_by VARCHAR(120), closed_at_iso VARCHAR(50) NOT NULL)"))
            conn.execute(text(
                "INSERT INTO day_closes (id, day_iso, branch_id, totals, expected_cash, counted_cash, difference, notes, closed_by, closed_at_iso) "
                "SELECT id, day_iso, branch_id, totals, expected_cash, counted_cash, difference, notes, closed_by, closed_at_iso FROM day_closes_old"))
            conn.execute(text("DROP TABLE day_closes_old"))
        conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ux_day_close_branch ON day_closes (day_iso, IFNULL(branch_id, 0))"))
        # Per-branch stock (CHANGE-039): clinics that set up branches earlier hold all
        # their stock at the main branch until they transfer some.
        main_branch = conn.execute(text("SELECT MIN(id) FROM branches")).scalar()
        if main_branch and conn.execute(text("SELECT COUNT(*) FROM branch_stock")).scalar() == 0:
            conn.execute(text("INSERT INTO branch_stock (item_id, branch_id, quantity) "
                              "SELECT id, :b, quantity FROM inventory_items WHERE quantity != 0"), {"b": main_branch})
            for table in ("purchase_orders", "stock_lots", "stock_movements", "stock_takes"):
                conn.execute(text(f"UPDATE {table} SET branch_id = :b WHERE branch_id IS NULL"), {"b": main_branch})
