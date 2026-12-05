from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime, timezone
from database import get_db
from models import Service
from schemas import ServiceIn, ServiceOut
from auth import require_auth

router = APIRouter(prefix="/api/services", tags=["services"], dependencies=[Depends(require_auth)])


@router.get("", response_model=List[ServiceOut])
def list_services(db: Session = Depends(get_db)):
    return db.query(Service).order_by(Service.name).all()


@router.post("", response_model=ServiceOut, status_code=status.HTTP_201_CREATED)
def create_service(body: ServiceIn, db: Session = Depends(get_db)):
    row = Service(**body.model_dump(by_alias=False))
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/{service_id}", response_model=ServiceOut)
def update_service(service_id: int, body: ServiceIn, db: Session = Depends(get_db)):
    row = db.get(Service, service_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Service not found")
    for field, value in body.model_dump(exclude_unset=True, by_alias=False).items():
        setattr(row, field, value)
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{service_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_service(service_id: int, db: Session = Depends(get_db)):
    row = db.get(Service, service_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Service not found")
    row.archived = True
    row.archived_at = datetime.now(timezone.utc)
    db.commit()


@router.post("/{service_id}/restore", response_model=ServiceOut)
def restore_service(service_id: int, db: Session = Depends(get_db)):
    row = db.get(Service, service_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Service not found")
    row.archived = False
    row.archived_at = None
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{service_id}/permanent", status_code=status.HTTP_204_NO_CONTENT)
def delete_service_permanent(service_id: int, db: Session = Depends(get_db)):
    row = db.get(Service, service_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Service not found")
    db.delete(row)
    db.commit()
