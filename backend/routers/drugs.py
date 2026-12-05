from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime, timezone
from database import get_db
from models import Drug
from schemas import DrugIn, DrugOut
from auth import require_auth

router = APIRouter(prefix="/api/drugs", tags=["drugs"], dependencies=[Depends(require_auth)])


@router.get("", response_model=List[DrugOut])
def list_drugs(db: Session = Depends(get_db)):
    return db.query(Drug).order_by(Drug.name).all()


@router.post("", response_model=DrugOut, status_code=status.HTTP_201_CREATED)
def create_drug(body: DrugIn, db: Session = Depends(get_db)):
    row = Drug(**body.model_dump(by_alias=False))
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/{drug_id}", response_model=DrugOut)
def update_drug(drug_id: int, body: DrugIn, db: Session = Depends(get_db)):
    row = db.get(Drug, drug_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Drug not found")
    for field, value in body.model_dump(exclude_unset=True, by_alias=False).items():
        setattr(row, field, value)
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{drug_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_drug(drug_id: int, db: Session = Depends(get_db)):
    row = db.get(Drug, drug_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Drug not found")
    row.archived = True
    row.archived_at = datetime.now(timezone.utc)
    db.commit()


@router.post("/{drug_id}/restore", response_model=DrugOut)
def restore_drug(drug_id: int, db: Session = Depends(get_db)):
    row = db.get(Drug, drug_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Drug not found")
    row.archived = False
    row.archived_at = None
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{drug_id}/permanent", status_code=status.HTTP_204_NO_CONTENT)
def delete_drug_permanent(drug_id: int, db: Session = Depends(get_db)):
    row = db.get(Drug, drug_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Drug not found")
    db.delete(row)
    db.commit()
