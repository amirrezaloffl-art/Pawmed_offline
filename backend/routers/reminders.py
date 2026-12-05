"""
Client reminders — SMS / WhatsApp.

Flow: scan for what is due (vaccines, follow-ups, appointments) → queue rendered
messages in the outbox → send through the configured provider adapter.

No gateway is connected yet: while `enabled` is off or the provider is not
implemented, "send" never contacts anything — the message is marked `skipped`
with the reason, so the whole workflow can be used and reviewed safely.
"""
from datetime import date, datetime, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from auth import current_user, require_auth, require_role
from database import get_db
from jalali import fa_date
from models import (Appointment, DeptRecord, MedicalRecord, Owner, Pet, ReminderMessage,
                    ReminderSettings, Settings, User, Vaccine)
from reminders_providers import ProviderNotReady, get_provider, normalize_phone, provider_catalog
from schemas import (ReminderMessageIn, ReminderMessageOut, ReminderQueueIn,
                     ReminderSettingsIO, ReminderSettingsOut)

router = APIRouter(prefix="/api/reminders", tags=["reminders"], dependencies=[Depends(require_auth)])

DEFAULT_TEMPLATES = {
    "vaccine": "{owner} عزیز، واکسن «{vaccine}» {pet} در تاریخ {date} سررسید می‌شود. برای نوبت با {clinic} تماس بگیرید: {clinic_phone}",
    "followup": "{owner} عزیز، زمان معاینه پیگیری {pet} در تاریخ {date} است. {clinic} — {clinic_phone}",
    "appointment": "یادآوری نوبت: {pet} — {date} ساعت {time} در {clinic}. در صورت لغو لطفاً اطلاع دهید: {clinic_phone}",
    "custom": "{owner} عزیز، {clinic}: ",
}
KINDS = tuple(DEFAULT_TEMPLATES)
# A reminder counts as "already handled" once it is queued, sent, or recorded as skipped.
HANDLED = ("queued", "sent", "skipped")


def _settings(db: Session) -> ReminderSettings:
    row = db.get(ReminderSettings, 1)
    if not row:
        row = ReminderSettings(id=1, templates=dict(DEFAULT_TEMPLATES))
        db.add(row)
        try:
            db.commit()
        except IntegrityError:
            # The due list and settings can both load on a clinic's first visit.
            db.rollback()
            row = db.get(ReminderSettings, 1)
            if row is None:
                raise
        db.refresh(row)
    return row


def _templates(cfg: ReminderSettings) -> dict:
    return {**DEFAULT_TEMPLATES, **{k: v for k, v in (cfg.templates or {}).items() if v}}


def _settings_out(cfg: ReminderSettings) -> ReminderSettingsOut:
    prov = get_provider(cfg.provider)
    return ReminderSettingsOut(
        enabled=cfg.enabled, provider=cfg.provider, default_channel=cfg.default_channel,
        sender_line=cfg.sender_line, vaccine_days_before=cfg.vaccine_days_before,
        followup_days_before=cfg.followup_days_before, appointment_hours_before=cfg.appointment_hours_before,
        templates=_templates(cfg), provider_ready=bool(cfg.enabled and prov.implemented),
        providers=provider_catalog(),
    )


def _render(text: str, values: dict) -> str:
    class Safe(dict):
        def __missing__(self, k):
            return "{" + k + "}"
    try:
        return text.format_map(Safe(values))
    except Exception:  # a typo like {owner.x} must never break the reminder list
        return text


def _context(db: Session, pet: Optional[Pet], owner: Optional[Owner], due_iso: Optional[str], extra: dict) -> dict:
    clinic = db.get(Settings, 1)
    time = ""
    if due_iso and "T" in due_iso:
        time = due_iso.split("T", 1)[1][:5]
    return {
        "owner": (owner.name if owner else "") or "",
        "pet": pet.name if pet else "",
        "clinic": clinic.clinic_name if clinic else "PawMed",
        "clinic_phone": (clinic.clinic_phone if clinic else "") or "",
        "date": fa_date(due_iso) if due_iso else "",
        "time": time,
        **extra,
    }


def _iso_day(v) -> Optional[str]:
    """Accept only ISO 'YYYY-MM-DD…' strings (Jalali display strings are ignored)."""
    if not isinstance(v, str) or len(v) < 10:
        return None
    try:
        date.fromisoformat(v[:10])
        return v[:10]
    except ValueError:
        return None


# ── Settings ──────────────────────────────────────────────────────────────────

@router.get("/settings", response_model=ReminderSettingsOut)
def get_settings(db: Session = Depends(get_db)):
    return _settings_out(_settings(db))


@router.put("/settings", response_model=ReminderSettingsOut)
def put_settings(body: ReminderSettingsIO, _: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    cfg = _settings(db)
    data = body.model_dump(by_alias=False)
    if data["provider"] not in {p["key"] for p in provider_catalog()}:
        raise HTTPException(status_code=400, detail="Unknown provider")
    if data["default_channel"] not in ("sms", "whatsapp"):
        raise HTTPException(status_code=400, detail="Unknown channel")
    for k, v in data.items():
        setattr(cfg, k, v)
    db.commit()
    db.refresh(cfg)
    return _settings_out(cfg)


@router.post("/preview")
def preview(body: ReminderMessageIn, db: Session = Depends(get_db)):
    """Render a template against a real (or sample) patient without saving anything."""
    cfg = _settings(db)
    pet = db.get(Pet, body.pet_id) if body.pet_id else None
    owner = db.get(Owner, pet.owner_id) if pet else None
    ctx = _context(db, pet, owner, body.due_iso or datetime.now().isoformat(timespec="minutes"),
                   {"vaccine": "DHPP"})
    if not pet:
        ctx.update(owner="سارا محمدی", pet="لونا")
    text = body.body if body.body is not None else _templates(cfg).get(body.kind, "")
    return {"text": _render(text, ctx)}


# ── Due scan ──────────────────────────────────────────────────────────────────

@router.get("/due")
def due(db: Session = Depends(get_db)):
    """Everything that should get a reminder now and hasn't been handled yet."""
    cfg = _settings(db)
    today = date.today()
    overdue_floor = (today - timedelta(days=30)).isoformat()   # don't nag about very old items
    handled = {(m.kind, m.ref_type, m.ref_id) for m in
               db.query(ReminderMessage).filter(ReminderMessage.status.in_(HANDLED)).all()}

    pets = {p.id: p for p in db.query(Pet).filter(Pet.archived == False).all()}
    owners = {o.id: o for o in db.query(Owner).all()}
    out = []

    def add(kind, ref_type, ref_id, pet_id, due_iso, label):
        if (kind, ref_type, ref_id) in handled:
            return
        pet = pets.get(pet_id)
        if not pet:
            return
        owner = owners.get(pet.owner_id)
        phone = normalize_phone(owner.phone if owner else None)
        out.append({
            "kind": kind, "refType": ref_type, "refId": ref_id, "petId": pet.id, "petName": pet.name,
            "ownerId": owner.id if owner else None, "ownerName": owner.name if owner else None,
            "toPhone": phone, "dueIso": due_iso, "label": label,
            "overdue": due_iso[:10] < today.isoformat(),
        })

    vac_until = (today + timedelta(days=cfg.vaccine_days_before)).isoformat()
    for v in db.query(Vaccine).filter(Vaccine.archived == False, Vaccine.next_due_iso.isnot(None)).all():
        d = _iso_day(v.next_due_iso)
        if d and overdue_floor <= d <= vac_until:
            add("vaccine", "vaccine", v.id, v.pet_id, d, v.name)

    fu_until = (today + timedelta(days=cfg.followup_days_before)).isoformat()
    for r in db.query(MedicalRecord).filter(MedicalRecord.archived == False).all():
        d = _iso_day(r.followup_date_iso)
        if d and overdue_floor <= d <= fu_until:
            add("followup", "medical_record", r.id, r.pet_id, d, "Internal medicine")
    for r in db.query(DeptRecord).all():
        d = _iso_day((r.data or {}).get("next_date")) or _iso_day((r.data or {}).get("follow_up_until"))
        if d and overdue_floor <= d <= fu_until:
            add("followup", "dept_record", r.id, r.pet_id, d, r.department.capitalize())

    now = datetime.now()
    ap_until = now + timedelta(hours=cfg.appointment_hours_before)
    for a in db.query(Appointment).filter(Appointment.archived == False, Appointment.status == "Upcoming").all():
        try:
            when = datetime.fromisoformat(a.date_iso)
        except (TypeError, ValueError):
            continue
        if when.tzinfo:
            when = when.astimezone().replace(tzinfo=None)
        if now <= when <= ap_until:
            add("appointment", "appointment", a.id, a.pet_id, a.date_iso, a.type or "Visit")

    out.sort(key=lambda x: x["dueIso"])
    return out


# ── Outbox ────────────────────────────────────────────────────────────────────

def _build(db: Session, cfg: ReminderSettings, item: ReminderMessageIn, user: User) -> ReminderMessage:
    if item.kind not in KINDS:
        raise HTTPException(status_code=400, detail=f"Unknown reminder kind: {item.kind}")
    pet = db.get(Pet, item.pet_id) if item.pet_id else None
    owner_id = item.owner_id or (pet.owner_id if pet else None)
    owner = db.get(Owner, owner_id) if owner_id else None
    extra = {}
    if item.ref_type == "vaccine" and item.ref_id:
        vac = db.get(Vaccine, item.ref_id)
        extra["vaccine"] = vac.name if vac else ""
    text = item.body if item.body else _render(_templates(cfg).get(item.kind, ""), _context(db, pet, owner, item.due_iso, extra))
    return ReminderMessage(
        kind=item.kind, channel=item.channel or cfg.default_channel,
        pet_id=pet.id if pet else None, owner_id=owner.id if owner else None,
        to_phone=normalize_phone(item.to_phone) or normalize_phone(owner.phone if owner else None),
        ref_type=item.ref_type, ref_id=item.ref_id, due_iso=item.due_iso, body=text,
        status="queued", created_by=user.display_name or user.username,
    )


@router.get("/messages", response_model=List[ReminderMessageOut])
def list_messages(status_: Optional[str] = Query(None, alias="status"), pet_id: Optional[int] = None, limit: int = 300, db: Session = Depends(get_db)):
    q = db.query(ReminderMessage)
    if status_:
        q = q.filter(ReminderMessage.status == status_)
    if pet_id is not None:
        q = q.filter(ReminderMessage.pet_id == pet_id)
    return q.order_by(ReminderMessage.id.desc()).limit(min(limit, 1000)).all()


@router.post("/messages", response_model=ReminderMessageOut, status_code=status.HTTP_201_CREATED)
def create_message(body: ReminderMessageIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    msg = _build(db, _settings(db), body, user)
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return msg


@router.post("/queue", response_model=List[ReminderMessageOut])
def queue(body: ReminderQueueIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    cfg = _settings(db)
    rows = [_build(db, cfg, it, user) for it in body.items]
    db.add_all(rows)
    db.commit()
    for r in rows:
        db.refresh(r)
    return rows


@router.put("/messages/{msg_id}", response_model=ReminderMessageOut)
def edit_message(msg_id: int, body: ReminderMessageIn, db: Session = Depends(get_db)):
    msg = db.get(ReminderMessage, msg_id)
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found")
    if msg.status == "sent":
        raise HTTPException(status_code=400, detail="A sent message can't be edited")
    if body.body is not None:
        msg.body = body.body
    if body.to_phone is not None:
        msg.to_phone = normalize_phone(body.to_phone)
    if body.channel:
        msg.channel = body.channel
    msg.status, msg.error = "queued", None
    db.commit()
    db.refresh(msg)
    return msg


def _send_one(db: Session, cfg: ReminderSettings, msg: ReminderMessage):
    prov = get_provider(cfg.provider)
    now = datetime.utcnow().isoformat()
    if not cfg.enabled:
        msg.status, msg.error = "skipped", "Sending is turned off (Settings → Reminders)"
    elif not prov.implemented:
        msg.status, msg.error = "skipped", f"Provider not connected: {prov.label}"
    elif not msg.to_phone:
        msg.status, msg.error = "failed", "No valid phone number"
    else:
        try:
            res = prov.send(msg.to_phone, msg.body, channel=msg.channel, sender=cfg.sender_line)
            msg.status = "sent" if res.ok else "failed"
            msg.error, msg.provider_ref = res.error, res.provider_ref
            if res.ok:
                msg.sent_at_iso = now
        except ProviderNotReady as e:
            msg.status, msg.error = "skipped", str(e)
        except Exception as e:  # network/gateway errors must not crash the batch
            msg.status, msg.error = "failed", str(e)[:500]


@router.post("/messages/{msg_id}/send", response_model=ReminderMessageOut)
def send_message(msg_id: int, db: Session = Depends(get_db)):
    msg = db.get(ReminderMessage, msg_id)
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found")
    if msg.status == "sent":
        return msg
    _send_one(db, _settings(db), msg)
    db.commit()
    db.refresh(msg)
    return msg


@router.post("/send-queued")
def send_queued(db: Session = Depends(get_db)):
    cfg = _settings(db)
    rows = db.query(ReminderMessage).filter(ReminderMessage.status.in_(("queued", "failed"))).all()
    for m in rows:
        _send_one(db, cfg, m)
    db.commit()
    counts = {}
    for m in rows:
        counts[m.status] = counts.get(m.status, 0) + 1
    return {"processed": len(rows), "counts": counts}


@router.delete("/messages/{msg_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_message(msg_id: int, db: Session = Depends(get_db)):
    msg = db.get(ReminderMessage, msg_id)
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found")
    db.delete(msg)
    db.commit()
