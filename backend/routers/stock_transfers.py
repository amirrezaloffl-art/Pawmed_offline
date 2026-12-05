"""
Stock transfers between branches. A transfer happens at once: each line writes
one movement out of the source branch and one into the destination, so the
clinic total never changes.
"""
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from auth import current_user, require_auth
from database import get_db
from ledger import move_stock, now_local, qty_at
from models import ActivityLog, Branch, InventoryItem, StockTransfer, User
from schemas import StockTransferIn, StockTransferOut

router = APIRouter(prefix="/api/stock-transfers", tags=["stock-transfers"], dependencies=[Depends(require_auth)])


@router.get("", response_model=List[StockTransferOut])
def list_transfers(item_id: Optional[int] = None, limit: int = 200, db: Session = Depends(get_db)):
    rows = db.query(StockTransfer).order_by(StockTransfer.id.desc()).limit(min(limit, 1000)).all()
    if item_id:
        rows = [r for r in rows if any(int(l.get("itemId") or 0) == item_id for l in r.lines or [])]
    return rows


@router.post("", response_model=StockTransferOut, status_code=201)
def create_transfer(body: StockTransferIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    src, dst = db.get(Branch, body.from_branch_id), db.get(Branch, body.to_branch_id)
    if not src or not dst:
        raise HTTPException(status_code=404, detail="Branch not found")
    if src.id == dst.id:
        raise HTTPException(status_code=400, detail="Choose two different branches")
    if not dst.active:
        raise HTTPException(status_code=400, detail=f"{dst.name} is not active")
    # Merge repeated items so the stock check sees the full amount.
    wanted = {}
    for ln in body.lines:
        if ln.qty > 0:
            wanted[ln.item_id] = wanted.get(ln.item_id, 0) + ln.qty
    if not wanted:
        raise HTTPException(status_code=400, detail="Add at least one item")

    items = {}
    for iid, qty in wanted.items():
        item = db.get(InventoryItem, iid)
        if not item:
            raise HTTPException(status_code=404, detail="Inventory item not found")
        have = qty_at(db, item, src.id)
        if qty > have:
            raise HTTPException(status_code=400, detail=f"Not enough stock: {item.name} — {have} at {src.name}")
        items[iid] = item

    who = user.display_name or user.username
    n = (db.query(StockTransfer.id).order_by(StockTransfer.id.desc()).limit(1).scalar() or 0) + 1
    row = StockTransfer(number=f"ST-{n}", from_branch_id=src.id, to_branch_id=dst.id, note=body.note, by=who, at_iso=now_local(),
                        lines=[{"itemId": iid, "name": items[iid].name, "qty": qty} for iid, qty in wanted.items()])
    db.add(row)
    db.flush()
    for iid, qty in wanted.items():
        move_stock(db, items[iid], -qty, "transfer", ref_type="stock_transfer", ref_id=row.id, note=f"{row.number} → {dst.name}", by=who, branch_id=src.id)
        move_stock(db, items[iid], qty, "transfer", ref_type="stock_transfer", ref_id=row.id, note=f"{row.number} ← {src.name}", by=who, branch_id=dst.id)
    db.add(ActivityLog(action="stock.transfer", message=f"{row.number}: {src.name} → {dst.name} ({sum(wanted.values())} units)",
                       ref_type="stock_transfer", ref_id=row.id))
    db.commit(); db.refresh(row)
    return row
