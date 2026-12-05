from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime, timezone
from database import get_db
from models import Symptom
from schemas import SymptomIn, SymptomOut
from auth import require_auth

router = APIRouter(prefix="/api/symptoms", tags=["symptoms"], dependencies=[Depends(require_auth)])


@router.get("", response_model=List[SymptomOut])
def list_symptoms(db: Session = Depends(get_db)):
    return db.query(Symptom).order_by(Symptom.name).all()


@router.post("", response_model=SymptomOut, status_code=status.HTTP_201_CREATED)
def create_symptom(body: SymptomIn, db: Session = Depends(get_db)):
    row = Symptom(**body.model_dump(by_alias=False))
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/{symptom_id}", response_model=SymptomOut)
def update_symptom(symptom_id: int, body: SymptomIn, db: Session = Depends(get_db)):
    row = db.get(Symptom, symptom_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Symptom not found")
    row.name = body.name
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{symptom_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_symptom(symptom_id: int, db: Session = Depends(get_db)):
    row = db.get(Symptom, symptom_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Symptom not found")
    row.archived = True
    row.archived_at = datetime.now(timezone.utc)
    db.commit()


@router.post("/{symptom_id}/restore", response_model=SymptomOut)
def restore_symptom(symptom_id: int, db: Session = Depends(get_db)):
    row = db.get(Symptom, symptom_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Symptom not found")
    row.archived = False
    row.archived_at = None
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{symptom_id}/permanent", status_code=status.HTTP_204_NO_CONTENT)
def delete_symptom_permanent(symptom_id: int, db: Session = Depends(get_db)):
    row = db.get(Symptom, symptom_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Symptom not found")
    db.delete(row)
    db.commit()
