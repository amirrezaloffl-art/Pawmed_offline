from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime, timezone
from database import get_db
from models import Appointment
from schemas import AppointmentIn, AppointmentOut
from auth import require_auth

router = APIRouter(prefix="/api/appointments", tags=["appointments"], dependencies=[Depends(require_auth)])


@router.get("", response_model=List[AppointmentOut])
def list_appointments(archived: Optional[bool] = None, db: Session = Depends(get_db)):
    q = db.query(Appointment)
    if archived is None:
        q = q.filter(Appointment.archived == False)
    elif archived:
        q = q.filter(Appointment.archived == True)
    return q.order_by(Appointment.date_iso.desc()).all()


@router.get("/{appt_id}", response_model=AppointmentOut)
def get_appointment(appt_id: int, db: Session = Depends(get_db)):
    row = db.get(Appointment, appt_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")
    return row


@router.post("", response_model=AppointmentOut, status_code=status.HTTP_201_CREATED)
def create_appointment(body: AppointmentIn, db: Session = Depends(get_db)):
    row = Appointment(**body.model_dump(by_alias=False))
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/{appt_id}", response_model=AppointmentOut)
def update_appointment(appt_id: int, body: AppointmentIn, db: Session = Depends(get_db)):
    row = db.get(Appointment, appt_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")
    for field, value in body.model_dump(exclude_unset=True, by_alias=False).items():
        setattr(row, field, value)
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{appt_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_appointment(appt_id: int, db: Session = Depends(get_db)):
    row = db.get(Appointment, appt_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")
    row.archived = True
    row.archived_at_iso = datetime.now(timezone.utc).isoformat()
    db.commit()


@router.post("/{appt_id}/restore", response_model=AppointmentOut)
def restore_appointment(appt_id: int, db: Session = Depends(get_db)):
    row = db.get(Appointment, appt_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")
    row.archived = False
    row.archived_at_iso = None
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{appt_id}/permanent", status_code=status.HTTP_204_NO_CONTENT)
def delete_appointment_permanent(appt_id: int, db: Session = Depends(get_db)):
    row = db.get(Appointment, appt_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")
    db.delete(row)
    db.commit()
