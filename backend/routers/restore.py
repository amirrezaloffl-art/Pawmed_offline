import os
import json
import re
import sys
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import DateTime
from sqlalchemy.orm import Session
from database import CLOUD, data_dir, get_db
from ledger import move_stock, now_local, recalc_invoice
from routers.owners import _next_file_number
from auth import require_auth, require_role
from models import User
from models import (
    Settings, Owner, Pet, Service, Symptom, Drug,
    InventoryCategory, InventoryItem, Appointment,
    MedicalRecord, Prescription, Invoice, InvoiceLineItem,
    ActivityLog, record_symptoms, Vaccine, Payment,
)
from datetime import datetime, timezone

# Folder where backup files are saved: next to the project root in development; in the
# installed app, beside the database in %APPDATA%\PawMed (the install folder is read-only).
# On the website each clinic keeps its own folder.
def _backup_dir() -> str:
    if getattr(sys, "frozen", False) or CLOUD:
        return os.path.join(data_dir(), "backups")
    return os.path.join(os.path.dirname(__file__), "..", "..", "backups")

router = APIRouter(
    prefix="/api",
    tags=["backup", "restore"],
    dependencies=[Depends(require_auth)],
)


@router.post("/backup/save")
def save_backup(payload: dict, _: User = Depends(require_role("admin"))):
    try:
        backup_dir = _backup_dir()
        os.makedirs(backup_dir, exist_ok=True)
        stamp = datetime.now().strftime("%Y-%m-%dT%H-%M-%S")
        filename = f"pawmed-backup-{stamp}.json"
        filepath = os.path.join(backup_dir, filename)
        with open(filepath, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
        return {"success": True, "filename": filename, "path": os.path.abspath(filepath)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


def _parse_ts(s):
    if not s:
        return datetime.now(timezone.utc)
    try:
        return datetime.fromisoformat(s)
    except Exception:
        return datetime.now(timezone.utc)


def _fields(model, d: dict, skip=()) -> dict:
    """Backup rows are camelCase API output: keep the keys that are columns of model."""
    cols = {c.name: c for c in model.__table__.columns if c.name not in {"id", "branch_id", *skip}}
    out = {}
    for k, v in (d or {}).items():
        snake = re.sub(r"(?<!^)(?=[A-Z])", "_", k).lower()
        if snake not in cols:
            continue
        if isinstance(cols[snake].type, DateTime):
            v = _parse_ts(v) if v else None   # JSON carries ISO strings
            if v is None:
                continue
        out[snake] = v
    return out


def _existing(db: Session, model, **match):
    """Id of a row already here that this backup row duplicates (restoring the
    same file twice, or into the clinic it came from), else None."""
    q = db.query(model.id)
    for k, v in match.items():
        col = getattr(model, k)
        q = q.filter(col.is_(None) if v is None else col == v)
    row = q.first()
    return row[0] if row else None


def _dedup(items):
    """Return list deduplicated by 'id', preserving first occurrence."""
    seen = set()
    out = []
    for item in (items or []):
        if item.get("id") not in seen:
            seen.add(item["id"])
            out.append(item)
    return out


@router.post("/restore")
def restore_backup(payload: dict, _: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    """Merge a JSON export into this clinic, all or nothing: any error rolls back
    every section, so a failed restore never leaves half the data behind."""
    try:
        result = _restore(payload, db)
        db.commit()
        return result
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Restore failed — nothing was changed ({e})")


def _restore(payload: dict, db: Session):
    owner_map     = {}
    pet_map       = {}
    service_map   = {}
    symptom_map   = {}
    drug_map      = {}
    cat_map       = {}
    appt_map      = {}
    record_map    = {}
    invoice_map   = {}
    item_map      = {}
    vaccine_count = 0
    skipped_invoices = 0

    # ── Settings ──────────────────────────────────────────────────────────────
    s = payload.get("settings") or {}
    if s:
        row = db.get(Settings, 1)
        if not row:
            row = Settings(id=1)
            db.add(row)
        field_map = {
            "clinic_name":             "clinicName",
            "clinic_address":          "clinicAddress",
            "clinic_phone":            "clinicPhone",
            "clinic_logo":             "clinicLogo",
            "currency":                "currency",
            "low_stock_threshold":     "lowStockThreshold",
            "expiry_alert_days":       "expiryAlertDays",
            "default_followup_value":  "defaultFollowupValue",
            "default_followup_unit":   "defaultFollowupUnit",
            "calendar_default_locale": "calendarDefaultLocale",
            "invoice_counter":         "invoiceCounter",
        }
        for model_field, payload_key in field_map.items():
            if payload_key in s:
                if model_field == "invoice_counter":   # never move numbering backwards
                    setattr(row, model_field, max(int(s[payload_key] or 0), row.invoice_counter or 0))
                else:
                    setattr(row, model_field, s[payload_key])
        db.flush()

    # ── Owners ────────────────────────────────────────────────────────────────
    for o in _dedup(payload.get("owners", [])):
        same = _existing(db, Owner, name=o.get("name"), phone=o.get("phone"))
        if same:
            owner_map[o["id"]] = same
            continue
        obj = Owner(**_fields(Owner, o, skip=("file_number",)))
        obj.name = obj.name or " ".join(filter(None, (obj.first_name, obj.last_name))) or "Unknown"
        obj.file_number = _next_file_number(db)   # file numbers are unique per clinic
        db.add(obj)
        db.flush()
        owner_map[o["id"]] = obj.id
    db.flush()

    # ── Pets ──────────────────────────────────────────────────────────────────
    for p in _dedup(payload.get("pets", [])):
        new_owner = owner_map.get(p.get("ownerId"))
        if not new_owner:
            continue
        same = _existing(db, Pet, owner_id=new_owner, name=p.get("name"))
        if same:
            pet_map[p["id"]] = same
            continue
        obj = Pet(**_fields(Pet, p, skip=("owner_id",)))
        obj.owner_id = new_owner
        if obj.weight_kg is not None:
            obj.weight_kg = str(obj.weight_kg)
        db.add(obj)
        db.flush()
        pet_map[p["id"]] = obj.id
    db.flush()

    # ── Services ──────────────────────────────────────────────────────────────
    for item in _dedup(payload.get("services", [])):
        same = _existing(db, Service, name=item.get("name"))
        if same:
            service_map[item["id"]] = same
            continue
        obj = Service(
            name=item["name"],
            category=item.get("category"),
            default_price=item.get("defaultPrice", 0),
            archived=item.get("archived", False),
        )
        db.add(obj)
        db.flush()
        service_map[item["id"]] = obj.id
    db.flush()

    # ── Symptoms ──────────────────────────────────────────────────────────────
    for item in _dedup(payload.get("symptoms", [])):
        same = _existing(db, Symptom, name=item.get("name"))
        if same:
            symptom_map[item["id"]] = same
            continue
        obj = Symptom(
            name=item["name"],
            archived=item.get("archived", False),
        )
        db.add(obj)
        db.flush()
        symptom_map[item["id"]] = obj.id
    db.flush()

    # ── Drugs ─────────────────────────────────────────────────────────────────
    for item in _dedup(payload.get("drugs", [])):
        same = _existing(db, Drug, name=item.get("name"))
        if same:
            drug_map[item["id"]] = same
            continue
        obj = Drug(
            name=item["name"],
            unit=item.get("unit"),
            default_price=item.get("defaultPrice", 0),
            archived=item.get("archived", False),
        )
        db.add(obj)
        db.flush()
        drug_map[item["id"]] = obj.id
    db.flush()

    # ── Inventory categories ──────────────────────────────────────────────────
    inv = payload.get("inventory") or {}
    for c in _dedup(inv.get("categories", [])):
        same = _existing(db, InventoryCategory, name=c.get("name"))
        if same:
            cat_map[c["id"]] = same
            continue
        obj = InventoryCategory(name=c["name"])
        db.add(obj)
        db.flush()
        cat_map[c["id"]] = obj.id
    db.flush()

    # ── Inventory items ───────────────────────────────────────────────────────
    for it in _dedup(inv.get("items", [])):
        same = _existing(db, InventoryItem, name=it.get("name"))
        if same:   # already stocked here: don't add the backup's quantity on top
            item_map[it["id"]] = same
            continue
        obj = InventoryItem(
            name=it["name"],
            category_id=cat_map.get(it.get("categoryId")),
            drug_id=drug_map.get(it["drugId"]) if it.get("drugId") else None,
            quantity=0,
            unit_price=it.get("unitPrice", 0),
            supplier=it.get("supplier"),
            expiry_iso=it.get("expiryIso"),
            archived=it.get("archived", False),
        )
        db.add(obj)
        db.flush()
        item_map[it["id"]] = obj.id
        # Opening stock goes through the ledger, so per-branch amounts add up to the total.
        move_stock(db, obj, int(it.get("totalQuantity", it.get("quantity", 0)) or 0), "restore", note="Restored from backup")
    db.flush()

    # ── Appointments ──────────────────────────────────────────────────────────
    for a in _dedup(payload.get("appointments", [])):
        new_pet = pet_map.get(a.get("petId"))
        if not new_pet:
            continue
        same = _existing(db, Appointment, pet_id=new_pet, date_iso=a.get("dateIso", ""), type=a.get("type"))
        if same:
            appt_map[a["id"]] = same
            continue
        obj = Appointment(
            pet_id=new_pet,
            date_iso=a.get("dateIso", ""),
            duration_minutes=a.get("durationMinutes", 30),
            type=a.get("type"),
            status=a.get("status", "Upcoming"),
            reason=a.get("reason"),
            recurring=a.get("recurring", False),
            recurring_interval=a.get("recurringInterval"),
            archived=a.get("archived", False),
            archived_at_iso=a.get("archivedAtIso"),
        )
        db.add(obj)
        db.flush()
        appt_map[a["id"]] = obj.id
    db.flush()

    # ── Medical records ───────────────────────────────────────────────────────
    for r in _dedup(payload.get("medicalRecords", [])):
        new_pet = pet_map.get(r.get("petId"))
        if not new_pet:
            continue
        same = _existing(db, MedicalRecord, pet_id=new_pet, date_iso=r.get("dateIso", ""), diagnosis=r.get("diagnosis"))
        if same:
            record_map[r["id"]] = same
            continue
        obj = MedicalRecord(
            pet_id=new_pet,
            appointment_id=appt_map.get(r["appointmentId"]) if r.get("appointmentId") else None,
            date_iso=r.get("dateIso", ""),
            diagnosis=r.get("diagnosis"),
            followup_value=r.get("followupValue"),
            followup_unit=r.get("followupUnit"),
            followup_date_iso=r.get("followupDateIso"),
            archived=r.get("archived", False),
            archived_at_iso=r.get("archivedAtIso"),
        )
        db.add(obj)
        db.flush()
        record_map[r["id"]] = obj.id

        for old_sym_id in (r.get("symptoms") or []):
            new_sym = symptom_map.get(old_sym_id)
            if new_sym:
                db.execute(
                    record_symptoms.insert().values(record_id=obj.id, symptom_id=new_sym)
                )

        for rx in (r.get("prescriptions") or []):
            new_drug = drug_map.get(rx.get("drugId"))
            if new_drug:
                db.add(Prescription(
                    record_id=obj.id,
                    drug_id=new_drug,
                    dosage=rx.get("dosage"),
                    frequency=rx.get("frequency"),
                    duration=rx.get("duration"),
                    note=rx.get("note"),
                ))
    db.flush()

    # ── Invoices ──────────────────────────────────────────────────────────────
    for inv_item in _dedup(payload.get("invoices", [])):
        new_pet   = pet_map.get(inv_item.get("petId"))
        new_owner = owner_map.get(inv_item.get("ownerId"))
        if not new_pet or not new_owner:
            continue
        number = inv_item.get("invoiceNumber") or f"INV-{inv_item['id']}"
        same = _existing(db, Invoice, invoice_number=number)
        if same:
            invoice_map[inv_item["id"]] = same
            skipped_invoices += 1   # already here (restoring into the same clinic)
            continue
        disc = inv_item.get("discount") or {}
        obj = Invoice(
            invoice_number=number,
            pet_id=new_pet,
            owner_id=new_owner,
            appointment_id=appt_map.get(inv_item["appointmentId"]) if inv_item.get("appointmentId") else None,
            record_id=record_map.get(inv_item["recordId"]) if inv_item.get("recordId") else None,
            date_iso=inv_item.get("dateIso", ""),
            discount_type=disc.get("type"),
            discount_value=disc.get("value", 0),
            grand_total=inv_item.get("grandTotal", 0),
            payment_status="Unpaid", amount_paid=0, balance=inv_item.get("grandTotal", 0),
            archived=inv_item.get("archived", False),
            archived_at_iso=inv_item.get("archivedAtIso"),
        )
        db.add(obj)
        db.flush()
        invoice_map[inv_item["id"]] = obj.id

        for li in (inv_item.get("lineItems") or []):
            # Non-service lines point at inventory items (that's what stock moves use).
            ref_map = service_map if li.get("type") == "service" else item_map
            db.add(InvoiceLineItem(
                invoice_id=obj.id,
                type=li["type"],
                ref_id=ref_map.get(li.get("refId")),
                name=li["name"],
                qty=li.get("qty", 1),
                unit_price=li.get("unitPrice", 0),
            ))
        # Paid amounts live in the payments ledger; one payment carries the total over.
        paid = int(inv_item.get("amountPaid") or 0)
        if paid:
            db.add(Payment(invoice_id=obj.id, owner_id=new_owner, kind="payment", method="other", amount=paid,
                           note="Restored from backup", at_iso=(inv_item.get("dateIso") or now_local())[:10] + "T12:00"))
        recalc_invoice(db, obj)
    db.flush()

    # ── Vaccines ──────────────────────────────────────────────────────────────
    for v in _dedup(payload.get("vaccines", [])):
        new_pet = pet_map.get(v.get("petId"))
        if not new_pet:
            continue
        if _existing(db, Vaccine, pet_id=new_pet, name=v.get("name"), date_given_iso=v.get("dateGivenIso", "")):
            continue
        db.add(Vaccine(
            pet_id=new_pet,
            name=v["name"],
            batch_number=v.get("batchNumber"),
            date_given_iso=v.get("dateGivenIso", ""),
            next_due_iso=v.get("nextDueIso"),
            administered_by=v.get("administeredBy"),
            notes=v.get("notes"),
            archived=v.get("archived", False),
            archived_at_iso=v.get("archivedAtIso"),
        ))
        vaccine_count += 1
    db.flush()

    # ── Activity log ──────────────────────────────────────────────────────────
    for entry in _dedup(list(reversed(payload.get("activityLog", [])))):
        ref_type  = entry.get("refType")
        old_ref   = entry.get("refId")
        new_ref   = None
        if old_ref:
            if ref_type == "pet":         new_ref = pet_map.get(old_ref)
            elif ref_type == "appointment": new_ref = appt_map.get(old_ref)
            elif ref_type == "record":    new_ref = record_map.get(old_ref)
            elif ref_type == "invoice":   new_ref = invoice_map.get(old_ref)

        ts = _parse_ts(entry.get("timestampIso") or entry.get("timestamp"))
        if ts.tzinfo:   # stored as naive UTC
            ts = ts.astimezone(timezone.utc).replace(tzinfo=None)
        if _existing(db, ActivityLog, timestamp=ts, action=entry.get("action", ""), message=entry.get("message", "")):
            continue
        db.add(ActivityLog(
            timestamp=ts,
            action=entry.get("action", ""),
            message=entry.get("message", ""),
            ref_type=ref_type,
            ref_id=new_ref,
        ))
    db.flush()

    return {
        "success": True,
        "counts": {
            "owners":       len(owner_map),
            "pets":         len(pet_map),
            "services":     len(service_map),
            "symptoms":     len(symptom_map),
            "drugs":        len(drug_map),
            "appointments": len(appt_map),
            "records":      len(record_map),
            "invoices":     len(invoice_map),
            "vaccines":     vaccine_count,
        },
        "skippedInvoices": skipped_invoices,
    }
