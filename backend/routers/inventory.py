from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime, timezone
from database import get_db
from models import BranchStock, InventoryItem, InventoryCategory, User
from schemas import (InventoryOut, InventoryItemIn, InventoryItemOut,
                     InventoryCategoryIn, InventoryCategoryOut)
from auth import require_auth, current_user
from ledger import move_stock, present_items, qty_at, stock_branch

router = APIRouter(prefix="/api/inventory", tags=["inventory"], dependencies=[Depends(require_auth)])


@router.get("", response_model=InventoryOut)
def get_inventory(db: Session = Depends(get_db)):
    cats  = db.query(InventoryCategory).order_by(InventoryCategory.name).all()
    items = db.query(InventoryItem).order_by(InventoryItem.name).all()
    return InventoryOut(categories=cats, items=present_items(db, items))


# ── Items ─────────────────────────────────────────────────────────────────────

@router.post("/items", response_model=InventoryItemOut, status_code=status.HTTP_201_CREATED)
def create_item(body: InventoryItemIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    data = body.model_dump(by_alias=False)
    qty = data.pop("quantity", 0) or 0
    row = InventoryItem(**data, quantity=0)
    db.add(row)
    db.flush()
    move_stock(db, row, qty, "adjust", note="Opening stock", by=user.display_name or user.username)
    db.commit()
    db.refresh(row)
    return present_items(db, [row])[0]


@router.put("/items/{item_id}", response_model=InventoryItemOut)
def update_item(item_id: int, body: InventoryItemIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.get(InventoryItem, item_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item not found")
    data = body.model_dump(exclude_unset=True, by_alias=False)
    new_qty = data.pop("quantity", None)
    for field, value in data.items():
        setattr(row, field, value)
    # A typed-in quantity change is a manual adjustment — keep it on the stock trail.
    # With branches, the form shows (and edits) this branch's quantity.
    have = qty_at(db, row, stock_branch(db))
    if new_qty is not None and new_qty != have:
        move_stock(db, row, new_qty - have, "adjust", note="Edited on the item", by=user.display_name or user.username)
    db.commit()
    db.refresh(row)
    return present_items(db, [row])[0]


@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_item(item_id: int, db: Session = Depends(get_db)):
    row = db.get(InventoryItem, item_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item not found")
    row.archived = True
    row.archived_at = datetime.now(timezone.utc)
    db.commit()


@router.post("/items/{item_id}/restore", response_model=InventoryItemOut)
def restore_item(item_id: int, db: Session = Depends(get_db)):
    row = db.get(InventoryItem, item_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item not found")
    row.archived = False
    row.archived_at = None
    db.commit()
    db.refresh(row)
    return present_items(db, [row])[0]


@router.delete("/items/{item_id}/permanent", status_code=status.HTTP_204_NO_CONTENT)
def delete_item_permanent(item_id: int, db: Session = Depends(get_db)):
    row = db.get(InventoryItem, item_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item not found")
    db.query(BranchStock).filter(BranchStock.item_id == item_id).delete()
    db.delete(row)
    db.commit()


# ── Categories ────────────────────────────────────────────────────────────────

@router.get("/categories", response_model=List[InventoryCategoryOut])
def list_categories(db: Session = Depends(get_db)):
    return db.query(InventoryCategory).order_by(InventoryCategory.name).all()


@router.post("/categories", response_model=InventoryCategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(body: InventoryCategoryIn, db: Session = Depends(get_db)):
    row = InventoryCategory(**body.model_dump(by_alias=False))
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/categories/{cat_id}", response_model=InventoryCategoryOut)
def update_category(cat_id: int, body: InventoryCategoryIn, db: Session = Depends(get_db)):
    row = db.get(InventoryCategory, cat_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")
    row.name = body.name
    db.commit()
    db.refresh(row)
    return row


@router.delete("/categories/{cat_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(cat_id: int, db: Session = Depends(get_db)):
    row = db.get(InventoryCategory, cat_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")
    if db.query(InventoryItem).filter(InventoryItem.category_id == cat_id, InventoryItem.archived == False).count():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Reassign or archive all items in this category first"
        )
    db.delete(row)
    db.commit()
