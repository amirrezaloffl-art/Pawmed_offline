"""
Migration — adds the medical_records.line_items JSON column
(services / consumables recorded on an internal-medicine visit).
Also a no-op safety net for the lab_results / dept_records tables,
which are created automatically by create_all().
Safe to run multiple times.
"""
import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(__file__), "pawmed.db")


def add_column(cur, table, column, typedef):
    try:
        cur.execute(f"ALTER TABLE {table} ADD COLUMN {column} {typedef}")
        print(f"  + {table}.{column}")
    except sqlite3.OperationalError as e:
        if "duplicate column" in str(e).lower():
            print(f"  ~ {table}.{column} (already exists)")
        else:
            raise


def run():
    con = sqlite3.connect(DB_PATH)
    cur = con.cursor()

    print("=== Migrating medical_records ===")
    add_column(cur, "medical_records", "line_items", "TEXT NOT NULL DEFAULT '{}'")

    con.commit()
    con.close()
    print("=== Migration complete ===")


if __name__ == "__main__":
    run()
