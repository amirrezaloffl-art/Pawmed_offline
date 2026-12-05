from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime
from database import get_db
from models import DeptRecord
from schemas import DeptRecordIn, DeptRecordOut
from auth import require_auth

router = APIRouter(prefix="/api/dept-records", tags=["dept-records"], dependencies=[Depends(require_auth)])


@router.get("", response_model=List[DeptRecordOut])
def list_dept_records(
    pet_id: Optional[int] = None,
    department: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(DeptRecord)
    if pet_id is not None:
        q = q.filter(DeptRecord.pet_id == pet_id)
    if department is not None:
        q = q.filter(DeptRecord.department == department)
    return q.order_by(DeptRecord.record_date_iso.desc(), DeptRecord.id.desc()).all()


@router.get("/{record_id}", response_model=DeptRecordOut)
def get_dept_record(record_id: int, db: Session = Depends(get_db)):
    row = db.get(DeptRecord, record_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")
    return row


@router.post("", response_model=DeptRecordOut, status_code=status.HTTP_201_CREATED)
def create_dept_record(body: DeptRecordIn, db: Session = Depends(get_db)):
    now = datetime.utcnow().isoformat()
    row = DeptRecord(**body.model_dump(by_alias=False), created_at_iso=now, updated_at_iso=now)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/{record_id}", response_model=DeptRecordOut)
def update_dept_record(record_id: int, body: DeptRecordIn, db: Session = Depends(get_db)):
    row = db.get(DeptRecord, record_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")
    for field, value in body.model_dump(exclude_unset=True, by_alias=False).items():
        setattr(row, field, value)
    row.updated_at_iso = datetime.utcnow().isoformat()
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_dept_record(record_id: int, db: Session = Depends(get_db)):
    row = db.get(DeptRecord, record_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")
    db.delete(row)
    db.commit()
