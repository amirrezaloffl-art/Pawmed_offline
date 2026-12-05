"""
Migration v2 — adds new columns to owners and pets tables.
Safe to run multiple times (skips columns that already exist).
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

    print("=== Migrating owners table ===")
    add_column(cur, "owners", "file_number",      "TEXT")
    add_column(cur, "owners", "first_name",        "TEXT")
    add_column(cur, "owners", "last_name",         "TEXT")
    add_column(cur, "owners", "second_phone",      "TEXT")
    add_column(cur, "owners", "birth_date_iso",    "TEXT")
    add_column(cur, "owners", "referral_source",   "TEXT")
    add_column(cur, "owners", "national_code",     "TEXT")
    add_column(cur, "owners", "occupation",        "TEXT")
    add_column(cur, "owners", "education",         "TEXT")
    add_column(cur, "owners", "marital_status",    "TEXT")
    add_column(cur, "owners", "gender",            "TEXT")
    add_column(cur, "owners", "is_vip",            "INTEGER NOT NULL DEFAULT 0")
    add_column(cur, "owners", "vip_note",          "TEXT")
    add_column(cur, "owners", "notes",             "TEXT")
    add_column(cur, "owners", "archived",          "INTEGER NOT NULL DEFAULT 0")
    add_column(cur, "owners", "archived_at_iso",   "TEXT")

    print("=== Migrating pets table ===")
    add_column(cur, "pets", "age_years",          "INTEGER")
    add_column(cur, "pets", "age_months",         "INTEGER")
    add_column(cur, "pets", "surgery_history",    "INTEGER NOT NULL DEFAULT 0")
    add_column(cur, "pets", "microchip_date_iso", "TEXT")
    add_column(cur, "pets", "body_colors",        "TEXT NOT NULL DEFAULT '[]'")
    add_column(cur, "pets", "eye_color",          "TEXT")
    add_column(cur, "pets", "body_shape",         "TEXT")
    add_column(cur, "pets", "behavior",           "TEXT")
    add_column(cur, "pets", "how_acquired",       "TEXT")
    add_column(cur, "pets", "residence_type",     "TEXT")

    con.commit()
    con.close()
    print("=== Migration complete ===")


if __name__ == "__main__":
    run()
