from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime, timezone
from database import get_db
from models import Vaccine
from schemas import VaccineIn, VaccineOut
from auth import require_auth

router = APIRouter(prefix="/api/vaccines", tags=["vaccines"], dependencies=[Depends(require_auth)])


@router.get("", response_model=List[VaccineOut])
def list_vaccines(pet_id: Optional[int] = None, archived: Optional[bool] = None, db: Session = Depends(get_db)):
    q = db.query(Vaccine)
    if pet_id is not None:
        q = q.filter(Vaccine.pet_id == pet_id)
    if archived is None:
        q = q.filter(Vaccine.archived == False)
    elif archived:
        q = q.filter(Vaccine.archived == True)
    return q.order_by(Vaccine.date_given_iso.desc()).all()


@router.get("/{vaccine_id}", response_model=VaccineOut)
def get_vaccine(vaccine_id: int, db: Session = Depends(get_db)):
    row = db.get(Vaccine, vaccine_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vaccine record not found")
    return row


@router.post("", response_model=VaccineOut, status_code=status.HTTP_201_CREATED)
def create_vaccine(body: VaccineIn, db: Session = Depends(get_db)):
    row = Vaccine(**body.model_dump(by_alias=False))
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/{vaccine_id}", response_model=VaccineOut)
def update_vaccine(vaccine_id: int, body: VaccineIn, db: Session = Depends(get_db)):
    row = db.get(Vaccine, vaccine_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vaccine record not found")
    for field, value in body.model_dump(exclude_unset=True, by_alias=False).items():
        setattr(row, field, value)
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{vaccine_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_vaccine(vaccine_id: int, db: Session = Depends(get_db)):
    row = db.get(Vaccine, vaccine_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vaccine record not found")
    row.archived = True
    row.archived_at_iso = datetime.now(timezone.utc).isoformat()
    db.commit()


@router.post("/{vaccine_id}/restore", response_model=VaccineOut)
def restore_vaccine(vaccine_id: int, db: Session = Depends(get_db)):
    row = db.get(Vaccine, vaccine_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vaccine record not found")
    row.archived = False
    row.archived_at_iso = None
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{vaccine_id}/permanent", status_code=status.HTTP_204_NO_CONTENT)
def delete_vaccine_permanent(vaccine_id: int, db: Session = Depends(get_db)):
    row = db.get(Vaccine, vaccine_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vaccine record not found")
    db.delete(row)
    db.commit()
