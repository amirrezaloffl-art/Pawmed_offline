from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional
import calendar
from datetime import datetime, timedelta, timezone
from database import get_db
from models import MedicalRecord, Prescription, Symptom, Appointment
from schemas import MedicalRecordIn, MedicalRecordOut
from auth import require_auth

def _set_followup(row: MedicalRecord):
    """Follow-up date = visit date + value × unit, so follow-up reminders can fire."""
    try:
        start = datetime.fromisoformat((row.date_iso or "")[:10]).date()
    except ValueError:
        return
    n, unit = row.followup_value, row.followup_unit or "week"
    if not n or n <= 0:
        row.followup_date_iso = None
        return
    if unit == "month":
        m = start.month - 1 + n
        y, m = start.year + m // 12, m % 12 + 1
        d = min(start.day, calendar.monthrange(y, m)[1])
        row.followup_date_iso = start.replace(year=y, month=m, day=d).isoformat()
    else:
        row.followup_date_iso = (start + timedelta(days=n * (7 if unit == "week" else 1))).isoformat()


router = APIRouter(prefix="/api/medical-records", tags=["medical-records"], dependencies=[Depends(require_auth)])


def _to_out(record: MedicalRecord) -> MedicalRecordOut:
    return MedicalRecordOut(
        id=record.id,
        pet_id=record.pet_id,
        appointment_id=record.appointment_id,
        date_iso=record.date_iso,
        symptoms=[s.id for s in record.symptoms],
        diagnosis=record.diagnosis,
        prescriptions=record.prescriptions,
        followup_value=record.followup_value,
        followup_unit=record.followup_unit,
        followup_date_iso=record.followup_date_iso,
        line_items=record.line_items or {},
        archived=record.archived,
        archived_at_iso=record.archived_at_iso,
    )


@router.get("", response_model=List[MedicalRecordOut])
def list_records(archived: Optional[bool] = None, db: Session = Depends(get_db)):
    q = db.query(MedicalRecord)
    if archived is None:
        q = q.filter(MedicalRecord.archived == False)
    elif archived:
        q = q.filter(MedicalRecord.archived == True)
    return [_to_out(r) for r in q.order_by(MedicalRecord.date_iso.desc()).all()]


@router.get("/{record_id}", response_model=MedicalRecordOut)
def get_record(record_id: int, db: Session = Depends(get_db)):
    row = db.get(MedicalRecord, record_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")
    return _to_out(row)


@router.post("", response_model=MedicalRecordOut, status_code=status.HTTP_201_CREATED)
def create_record(body: MedicalRecordIn, db: Session = Depends(get_db)):
    data = body.model_dump(by_alias=False, exclude={"symptoms", "prescriptions"})
    row = MedicalRecord(**data)
    _set_followup(row)

    # Attach symptoms
    if body.symptoms:
        row.symptoms = db.query(Symptom).filter(Symptom.id.in_(body.symptoms)).all()

    # Attach prescriptions
    for rx in body.prescriptions:
        row.prescriptions.append(Prescription(**rx.model_dump(by_alias=False)))

    db.add(row)
    db.commit()
    db.refresh(row)

    # Mark linked appointment as Completed
    if row.appointment_id:
        appt = db.get(Appointment, row.appointment_id)
        if appt:
            appt.status = "Completed"
            db.commit()

    return _to_out(row)


@router.put("/{record_id}", response_model=MedicalRecordOut)
def update_record(record_id: int, body: MedicalRecordIn, db: Session = Depends(get_db)):
    row = db.get(MedicalRecord, record_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")

    data = body.model_dump(by_alias=False, exclude={"symptoms", "prescriptions"}, exclude_unset=True)
    for field, value in data.items():
        setattr(row, field, value)
    if {"followup_value", "followup_unit", "date_iso"} & data.keys():
        _set_followup(row)

    if body.symptoms is not None:
        row.symptoms = db.query(Symptom).filter(Symptom.id.in_(body.symptoms)).all()

    if body.prescriptions is not None:
        row.prescriptions.clear()
        for rx in body.prescriptions:
            row.prescriptions.append(Prescription(**rx.model_dump(by_alias=False)))

    db.commit()
    db.refresh(row)
    return _to_out(row)


@router.delete("/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_record(record_id: int, db: Session = Depends(get_db)):
    row = db.get(MedicalRecord, record_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")
    row.archived = True
    row.archived_at_iso = datetime.now(timezone.utc).isoformat()
    db.commit()


@router.post("/{record_id}/restore", response_model=MedicalRecordOut)
def restore_record(record_id: int, db: Session = Depends(get_db)):
    row = db.get(MedicalRecord, record_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")
    row.archived = False
    row.archived_at_iso = None
    db.commit()
    db.refresh(row)
    return _to_out(row)


@router.delete("/{record_id}/permanent", status_code=status.HTTP_204_NO_CONTENT)
def delete_record_permanent(record_id: int, db: Session = Depends(get_db)):
    row = db.get(MedicalRecord, record_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")
    db.delete(row)
    db.commit()
