from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime, timezone
from database import get_db
from models import PetshopOrder
from schemas import PetshopOrderIn, PetshopOrderOut
from auth import require_auth

router = APIRouter(prefix="/api/petshop/orders", tags=["petshop"], dependencies=[Depends(require_auth)])


@router.get("", response_model=List[PetshopOrderOut])
def list_orders(archived: Optional[bool] = None, db: Session = Depends(get_db)):
    q = db.query(PetshopOrder)
    if archived is None:
        q = q.filter(PetshopOrder.archived == False)
    elif archived:
        q = q.filter(PetshopOrder.archived == True)
    return q.order_by(PetshopOrder.date_iso.desc(), PetshopOrder.id.desc()).all()


@router.get("/{order_id}", response_model=PetshopOrderOut)
def get_order(order_id: int, db: Session = Depends(get_db)):
    row = db.get(PetshopOrder, order_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return row


@router.post("", response_model=PetshopOrderOut, status_code=status.HTTP_201_CREATED)
def create_order(body: PetshopOrderIn, db: Session = Depends(get_db)):
    row = PetshopOrder(**body.model_dump(by_alias=False),
                       created_at_iso=datetime.utcnow().isoformat())
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/{order_id}", response_model=PetshopOrderOut)
def update_order(order_id: int, body: PetshopOrderIn, db: Session = Depends(get_db)):
    row = db.get(PetshopOrder, order_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    for field, value in body.model_dump(exclude_unset=True, by_alias=False).items():
        setattr(row, field, value)
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_order(order_id: int, db: Session = Depends(get_db)):
    row = db.get(PetshopOrder, order_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    row.archived = True
    row.archived_at_iso = datetime.now(timezone.utc).isoformat()
    db.commit()


@router.post("/{order_id}/restore", response_model=PetshopOrderOut)
def restore_order(order_id: int, db: Session = Depends(get_db)):
    row = db.get(PetshopOrder, order_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    row.archived = False
    row.archived_at_iso = None
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{order_id}/permanent", status_code=status.HTTP_204_NO_CONTENT)
def delete_order_permanent(order_id: int, db: Session = Depends(get_db)):
    row = db.get(PetshopOrder, order_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    db.delete(row)
    db.commit()
