from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime
from database import get_db
from models import LabResult
from schemas import LabResultIn, LabResultOut
from auth import require_auth

router = APIRouter(prefix="/api/lab-results", tags=["lab-results"], dependencies=[Depends(require_auth)])


@router.get("", response_model=List[LabResultOut])
def list_lab_results(
    pet_id: Optional[int] = None,
    test_type: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(LabResult)
    if pet_id is not None:
        q = q.filter(LabResult.pet_id == pet_id)
    if test_type is not None:
        q = q.filter(LabResult.test_type == test_type)
    return q.order_by(LabResult.result_date_iso.desc(), LabResult.id.desc()).all()


@router.get("/{result_id}", response_model=LabResultOut)
def get_lab_result(result_id: int, db: Session = Depends(get_db)):
    row = db.get(LabResult, result_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lab result not found")
    return row


@router.post("", response_model=LabResultOut, status_code=status.HTTP_201_CREATED)
def create_lab_result(body: LabResultIn, db: Session = Depends(get_db)):
    now = datetime.utcnow().isoformat()
    row = LabResult(**body.model_dump(by_alias=False), created_at_iso=now, updated_at_iso=now)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/{result_id}", response_model=LabResultOut)
def update_lab_result(result_id: int, body: LabResultIn, db: Session = Depends(get_db)):
    row = db.get(LabResult, result_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lab result not found")
    for field, value in body.model_dump(exclude_unset=True, by_alias=False).items():
        setattr(row, field, value)
    row.updated_at_iso = datetime.utcnow().isoformat()
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{result_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_lab_result(result_id: int, db: Session = Depends(get_db)):
    row = db.get(LabResult, result_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lab result not found")
    db.delete(row)
    db.commit()
