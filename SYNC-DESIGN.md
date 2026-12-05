# PawMed online + offline sync — design (CHANGE-043)

Goal: a clinic can sign in on the website and use the full app online, **and**
install the desktop app that works fully offline. The two keep each other up to
date: automatically every few minutes, manually ("Sync now") and when the
desktop app is closed. Every close also takes a full local backup. If the
desktop hasn't synced for several days, both sides show a warning.

The online client portal (booking etc.) is out of scope for this change.

## 1. One program, two modes

The same FastAPI backend and React app run in both places.

| | Desktop (default) | Website (`PAWMED_MODE=cloud`) |
|---|---|---|
| Database | one SQLite file in `%APPDATA%\PawMed` | one SQLite file **per clinic**: `<data>/clinics/<code>/pawmed.db` |
| Clinic directory | — | `<data>/control.db`: clinics, devices |
| Sign-in | username + password | **clinic code** + username + password |
| Sync role | client: pushes / pulls | server: accepts pushes, serves pulls |

Using one database per clinic means no table needs a `clinic_id` and no query
changes. A clinic's data can't leak to another because each request opens only
that clinic's file. The token carries the clinic code (`cid`), and every
request is bound to that clinic before any database access.

Hosting impact: no DBaaS is needed. A Liara app with a disk is enough (the
SQLite files and attachments live on the disk). Add DBaaS only if we ever
move to Postgres.

## 2. Change capture

- Every synced table has SQLite triggers (`AFTER INSERT/UPDATE/DELETE`). They
  write the row's key into `sync_log(seq, tbl, row_key, deleted, origin)`.
- The log keeps one entry per row: a newer change replaces the older entry, so
  the log never grows beyond the number of rows.
- `origin` says where the change came from. It is read from a one-row table,
  `sync_state`:
  - `local`: made on this desktop;
  - `web`: made on the website;
  - `remote`/`dev:N`: written by the sync itself.

  Sync sets the origin inside its own transaction, so pulled rows are never
  pushed back.
- Not synced:
  - the sync tables themselves;
  - `branch_stock`, which is rebuilt from stock movements (see 4).

## 3. Ids never collide

SQLite would give a row made offline and a row made online the same id. So
each place mints ids from its own range:

- the website uses ids from 0 up to 2^40;
- desktop number *N* uses N·2^40 up to (N+1)·2^40.

A `before_flush` hook assigns the next id from `sync_ids` with an atomic
`UPDATE … RETURNING`. Existing rows keep their ids. Up to 8 191 devices per
clinic fit, and every id stays below 2^53, the largest integer JavaScript can
hold exactly.

Numbers people see get a series per place, so two places never print the same
number:

| | First desktop | Website | Other desktops |
|---|---|---|---|
| Invoice | `INV-1067` (unchanged) | `INV-W-12` | `INV-D2-5` |
| File no. | `PM-2026-0042` | `PM-2026-W-0003` | `PM-2026-D2-0001` |
| Estimate / PO | `EST-…`, `PO-…` | `EST-W-…`, `PO-W-…` | `EST-D2-…`, `PO-D2-…` |

## 4. Applying changes

- Rows are copied as raw column values. Only columns both sides have are used,
  so different app versions can still sync.
- Rows are written with `INSERT … ON CONFLICT(id) DO UPDATE`.
- Deletes arrive as tombstones.
- **Stock**: counts are never overwritten by the other side. A stock
  movement this side hasn't seen yet adds its delta to the item and branch
  stock here, so stock sold offline and online adds up correctly.
- **Payments**: after a batch, every invoice that received a payment is
  recalculated (paid / balance / status).

## 5. Conflicts

When the same row was changed on both sides between two syncs, **the version
synced later wins**. The losing version is never thrown away: it is stored in
`sync_conflicts` (and listed in Settings → Sync).

- A desktop never overwrites a local change that it hasn't pushed yet.
- Each sync pushes first, then pulls.
- Rows that break a unique rule (for example the same username created in both
  places) are skipped and recorded as a conflict instead of failing the sync.

## 6. Linking a desktop to the website

Settings → Sync → *Connect to website*. You enter the website address, the
clinic code, and an admin user and password. The website registers the
device and returns a device token; the password is never stored. What happens
next depends on where data already exists:

| Website | This PC | What happens |
|---|---|---|
| empty | has data | This PC's database and attachments are uploaded and become the website's data. This is the normal first setup. The website's own user accounts are kept. |
| has data | empty | The website's data is downloaded to this PC. |
| has data | has data | You choose. Either keep the website's data (this PC's data is snapshotted first), or replace the website's data (it is snapshotted on the server first). |

## 7. When sync runs

- **Automatic**: every 15 minutes by default (configurable), only while linked.
- **Manual**: the *Sync now* button.
- **On close**: the launcher takes a full snapshot (`pawmed-close-…zip`, the
  newest 10 are kept), then tries one quick sync. If there's no internet the
  backup is still taken, and the changes go up next time.
- Attachments: files the other side lacks are uploaded or downloaded after the
  rows.

## 8. "Hasn't synced for days" warning

- **Desktop**: a banner is shown when the last successful sync is older than
  *N* days (default 3, configurable). It reads: "Not synced with the website
  for 5 days — connect to the internet and press Sync now."
- **Website**: a banner is shown when one of the clinic's desktops hasn't
  synced for *N* days. It reads: "Reception PC last synced 5 days ago — work
  done there since isn't here yet."
- **Operator**: `python scripts/clinics.py list` shows, for every clinic, the
  last web sign-in and each device's last sync.

## 9. Known limits (by design, for now)

- **Last-writer-wins works per row, not per field.** Two people editing
  different fields of the same record at the same time, one online and one
  offline, means one version wins and the other goes to the conflicts list.
- **Restoring a snapshot on a linked desktop unlinks it.** Link it again
  afterwards, so the two sides start from a known state.
- **The website runs as one instance.** SQLite needs one writer per file, which
  is fine for hundreds of clinics. Running several instances would need
  Postgres.
