"""
Clinical extensions: hospitalization (admissions), attachments, record templates,
the controlled-drug register and patient alerts.
"""
import base64
import binascii
import math
import os
import re
import uuid
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from auth import current_user, require_auth, require_role
from database import data_dir, get_db
from models import (ActivityLog, Admission, Attachment, ControlledDrugEntry, PatientAlert, Pet,
                    RecordTemplate, User)
from schemas import (AdmissionIn, AdmissionOut, AttachmentOut, AttachmentUpdate, ControlledDrugIn,
                     ControlledDrugOut, PatientAlertIn, PatientAlertOut, RecordTemplateIn,
                     RecordTemplateOut)

router = APIRouter(prefix="/api", tags=["clinical"], dependencies=[Depends(require_auth)])


def _now() -> str:
    return datetime.utcnow().isoformat()


def _who(user: User) -> str:
    return user.display_name or user.username


def _log(db: Session, action: str, message: str, ref_type: str = None, ref_id: int = None):
    db.add(ActivityLog(action=action, message=message, ref_type=ref_type, ref_id=ref_id))


def _get(db: Session, model, row_id: int, what: str):
    row = db.get(model, row_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{what} not found")
    return row


# ── Admissions (hospitalization / boarding) ───────────────────────────────────

@router.get("/admissions", response_model=List[AdmissionOut])
def list_admissions(status_filter: Optional[str] = Query(None, alias="status"), pet_id: Optional[int] = None, db: Session = Depends(get_db)):
    q = db.query(Admission)
    if status_filter:
        q = q.filter(Admission.status == status_filter)
    if pet_id is not None:
        q = q.filter(Admission.pet_id == pet_id)
    return q.order_by(Admission.admitted_at_iso.desc()).all()


@router.get("/admissions/{adm_id}", response_model=AdmissionOut)
def get_admission(adm_id: int, db: Session = Depends(get_db)):
    return _get(db, Admission, adm_id, "Admission")


@router.post("/admissions", response_model=AdmissionOut, status_code=status.HTTP_201_CREATED)
def admit(body: AdmissionIn, db: Session = Depends(get_db)):
    pet = _get(db, Pet, body.pet_id, "Patient")
    active = db.query(Admission).filter(Admission.pet_id == pet.id, Admission.status == "admitted").first()
    if active:
        raise HTTPException(status_code=400, detail=f"{pet.name} is already admitted")
    data = body.model_dump(by_alias=False)
    data["admitted_at_iso"] = data.get("admitted_at_iso") or datetime.now().isoformat(timespec="minutes")
    data["status"] = "admitted"
    row = Admission(**data)
    db.add(row)
    db.flush()
    _log(db, "admission.admit", f"{pet.name} admitted ({row.kind}){' — kennel ' + row.kennel if row.kennel else ''}", "admission", row.id)
    db.commit()
    db.refresh(row)
    return row


@router.put("/admissions/{adm_id}", response_model=AdmissionOut)
def update_admission(adm_id: int, body: AdmissionIn, db: Session = Depends(get_db)):
    row = _get(db, Admission, adm_id, "Admission")
    for k, v in body.model_dump(exclude_unset=True, by_alias=False).items():
        if k in ("pet_id",):
            continue
        setattr(row, k, v)
    db.commit()
    db.refresh(row)
    return row


class DischargeIn(BaseModel):
    dischargeNotes: Optional[str] = None


@router.post("/admissions/{adm_id}/discharge", response_model=AdmissionOut)
def discharge(adm_id: int, body: DischargeIn, db: Session = Depends(get_db)):
    row = _get(db, Admission, adm_id, "Admission")
    row.status = "discharged"
    row.discharged_at_iso = datetime.now().isoformat(timespec="minutes")
    if body.dischargeNotes is not None:
        row.discharge_notes = body.dischargeNotes
    pet = db.get(Pet, row.pet_id)
    _log(db, "admission.discharge", f"{pet.name if pet else 'Patient'} discharged", "admission", row.id)
    db.commit()
    db.refresh(row)
    return row


@router.delete("/admissions/{adm_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_admission(adm_id: int, _: User = Depends(require_role("vet")), db: Session = Depends(get_db)):
    db.delete(_get(db, Admission, adm_id, "Admission"))
    db.commit()


# ── Attachments ───────────────────────────────────────────────────────────────
# Upload as JSON with a base64 data URL (no multipart dependency needed in the
# bundled app). Files are stored under <data dir>/attachments/.

MAX_BYTES = 20 * 1024 * 1024
ALLOWED_MIME = re.compile(r"^(image/(png|jpe?g|gif|webp|bmp)|application/pdf|text/plain|application/dicom|application/octet-stream)$")


def _att_dir() -> str:
    path = os.path.join(data_dir(), "attachments")
    os.makedirs(path, exist_ok=True)
    return path


class AttachmentUpload(BaseModel):
    petId: int
    refType: Optional[str] = None
    refId: Optional[int] = None
    category: Optional[str] = "other"
    title: Optional[str] = None
    filename: str
    dataUrl: str


@router.get("/attachments", response_model=List[AttachmentOut])
def list_attachments(pet_id: Optional[int] = None, ref_type: Optional[str] = None, ref_id: Optional[int] = None,
                     db: Session = Depends(get_db)):
    q = db.query(Attachment)
    if pet_id is not None:
        q = q.filter(Attachment.pet_id == pet_id)
    if ref_type:
        q = q.filter(Attachment.ref_type == ref_type)
    if ref_id is not None:
        q = q.filter(Attachment.ref_id == ref_id)
    return q.order_by(Attachment.id.desc()).all()


@router.post("/attachments", response_model=AttachmentOut, status_code=status.HTTP_201_CREATED)
def upload_attachment(body: AttachmentUpload, user: User = Depends(current_user), db: Session = Depends(get_db)):
    _get(db, Pet, body.petId, "Patient")
    m = re.match(r"^data:([\w.+/-]*)(;[\w=.-]+)*;base64,(.*)$", body.dataUrl, re.S)
    if not m:
        raise HTTPException(status_code=400, detail="Expected a base64 data URL")
    mime = m.group(1) or "application/octet-stream"
    if not ALLOWED_MIME.match(mime):
        raise HTTPException(status_code=400, detail=f"File type not allowed: {mime}")
    try:
        raw = base64.b64decode(m.group(3), validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=400, detail="Corrupt file data")
    if len(raw) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="File is larger than 20 MB")
    safe_name = os.path.basename(body.filename)[:200] or "file"
    ext = os.path.splitext(safe_name)[1][:10]
    stored = f"{uuid.uuid4().hex}{ext}"
    with open(os.path.join(_att_dir(), stored), "wb") as fh:
        fh.write(raw)
    row = Attachment(pet_id=body.petId, ref_type=body.refType, ref_id=body.refId, category=body.category,
                     title=body.title or safe_name, filename=safe_name, stored_name=stored, mime=mime,
                     size_bytes=len(raw), uploaded_by=_who(user))
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.get("/attachments/{att_id}/file")
def download_attachment(att_id: int, db: Session = Depends(get_db)):
    row = _get(db, Attachment, att_id, "Attachment")
    path = os.path.join(_att_dir(), row.stored_name)
    if not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="File is missing on disk")
    return FileResponse(path, media_type=row.mime or "application/octet-stream", filename=row.filename,
                        content_disposition_type="inline")


@router.put("/attachments/{att_id}", response_model=AttachmentOut)
def update_attachment(att_id: int, body: AttachmentUpdate, db: Session = Depends(get_db)):
    row = _get(db, Attachment, att_id, "Attachment")
    for k, v in body.model_dump(exclude_unset=True, by_alias=False).items():
        setattr(row, k, v)
    db.commit()
    db.refresh(row)
    return row


@router.delete("/attachments/{att_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_attachment(att_id: int, db: Session = Depends(get_db)):
    row = _get(db, Attachment, att_id, "Attachment")
    try:
        os.remove(os.path.join(_att_dir(), row.stored_name))
    except FileNotFoundError:
        pass
    db.delete(row)
    db.commit()


# ── Record templates / quick text ─────────────────────────────────────────────

@router.get("/templates", response_model=List[RecordTemplateOut])
def list_templates(scope: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(RecordTemplate)
    if scope:
        q = q.filter(RecordTemplate.scope == scope)
    return q.order_by(RecordTemplate.name).all()


@router.post("/templates", response_model=RecordTemplateOut, status_code=status.HTTP_201_CREATED)
def create_template(body: RecordTemplateIn, db: Session = Depends(get_db)):
    row = RecordTemplate(**body.model_dump(by_alias=False))
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/templates/{tpl_id}", response_model=RecordTemplateOut)
def update_template(tpl_id: int, body: RecordTemplateIn, db: Session = Depends(get_db)):
    row = _get(db, RecordTemplate, tpl_id, "Template")
    for k, v in body.model_dump(by_alias=False).items():
        setattr(row, k, v)
    db.commit()
    db.refresh(row)
    return row


@router.delete("/templates/{tpl_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_template(tpl_id: int, db: Session = Depends(get_db)):
    db.delete(_get(db, RecordTemplate, tpl_id, "Template"))
    db.commit()


# ── Controlled-drug register ──────────────────────────────────────────────────
# Append-only ledger. Corrections are new "adjust" lines, never edits — that is
# what an inspector expects to see.

KIND_SIGN = {"receive": 1, "dispense": -1, "waste": -1, "adjust": 1}


def _qty(s: str) -> float:
    try:
        v = float(str(s).replace(",", "."))
    except ValueError:
        raise HTTPException(status_code=400, detail="Quantity must be a number")
    if not math.isfinite(v):
        raise HTTPException(status_code=400, detail="Quantity must be a number")
    return v


@router.get("/controlled-drugs", response_model=List[ControlledDrugOut])
def list_cd(drug: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(ControlledDrugEntry)
    if drug:
        q = q.filter(ControlledDrugEntry.drug_name == drug)
    return q.order_by(ControlledDrugEntry.at_iso.desc(), ControlledDrugEntry.id.desc()).all()


@router.get("/controlled-drugs/balances")
def cd_balances(db: Session = Depends(get_db)):
    bal = {}
    for e in db.query(ControlledDrugEntry).all():
        b = bal.setdefault(e.drug_name, {"drugName": e.drug_name, "unit": e.unit, "balance": 0.0, "lastIso": e.at_iso})
        b["balance"] = round(b["balance"] + KIND_SIGN.get(e.kind, 0) * _qty(e.quantity), 3)
        b["lastIso"] = max(b["lastIso"], e.at_iso)
    return sorted(bal.values(), key=lambda b: b["drugName"].lower())


@router.post("/controlled-drugs", response_model=ControlledDrugOut, status_code=status.HTTP_201_CREATED)
def add_cd(body: ControlledDrugIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if body.kind not in KIND_SIGN:
        raise HTTPException(status_code=400, detail="Kind must be receive, dispense, waste or adjust")
    q = _qty(body.quantity)
    if body.kind != "adjust" and q <= 0:
        raise HTTPException(status_code=400, detail="Quantity must be greater than zero")
    if body.kind == "dispense" and not body.pet_id:
        raise HTTPException(status_code=400, detail="A dispense line needs the patient")
    if body.kind in ("dispense", "waste"):
        current = sum(KIND_SIGN.get(e.kind, 0) * _qty(e.quantity)
                      for e in db.query(ControlledDrugEntry).filter(ControlledDrugEntry.drug_name == body.drug_name))
        if q > current + 1e-9:
            raise HTTPException(status_code=400, detail=f"Not enough {body.drug_name} on the register (balance {round(current, 3)})")
    data = body.model_dump(by_alias=False)
    data["at_iso"] = data.get("at_iso") or datetime.now().isoformat(timespec="minutes")
    row = ControlledDrugEntry(**data, recorded_by=_who(user))
    db.add(row)
    db.flush()
    _log(db, f"controlled.{body.kind}", f"{body.drug_name}: {body.kind} {body.quantity} {body.unit}", "controlled_drug", row.id)
    db.commit()
    db.refresh(row)
    return row


# ── Patient alerts ────────────────────────────────────────────────────────────

@router.get("/patient-alerts", response_model=List[PatientAlertOut])
def list_alerts(pet_id: Optional[int] = None, active: Optional[bool] = None, db: Session = Depends(get_db)):
    q = db.query(PatientAlert)
    if pet_id is not None:
        q = q.filter(PatientAlert.pet_id == pet_id)
    if active is not None:
        q = q.filter(PatientAlert.active == active)
    return q.order_by(PatientAlert.id.desc()).all()


@router.post("/patient-alerts", response_model=PatientAlertOut, status_code=status.HTTP_201_CREATED)
def create_alert(body: PatientAlertIn, db: Session = Depends(get_db)):
    _get(db, Pet, body.pet_id, "Patient")
    row = PatientAlert(**body.model_dump(by_alias=False))
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/patient-alerts/{alert_id}", response_model=PatientAlertOut)
def update_alert(alert_id: int, body: PatientAlertIn, db: Session = Depends(get_db)):
    row = _get(db, PatientAlert, alert_id, "Alert")
    for k, v in body.model_dump(by_alias=False).items():
        setattr(row, k, v)
    db.commit()
    db.refresh(row)
    return row


@router.delete("/patient-alerts/{alert_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_alert(alert_id: int, db: Session = Depends(get_db)):
    db.delete(_get(db, PatientAlert, alert_id, "Alert"))
    db.commit()
