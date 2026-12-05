"""
Purchasing & stock control: suppliers, purchase orders (draft → ordered →
partial/received), receiving into batches (lots with expiry), reorder
suggestions and stock-takes. All quantity changes go through ledger.move_stock.
"""
from datetime import date, datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from auth import current_user, require_auth
from database import get_db
import syncdb
from ledger import move_stock, now_local, qty_at, stock_branch
from models import (ActivityLog, InventoryItem, PurchaseOrder, Settings, StockLot, StockMovement,
                    StockTake, Supplier, User)
from schemas import (PurchaseOrderIn, PurchaseOrderOut, ReceiveIn, StockLotOut, StockMovementOut,
                     StockTakeOut, StockTakeUpdate, SupplierIn, SupplierOut)

router = APIRouter(prefix="/api", tags=["purchasing"], dependencies=[Depends(require_auth)])


def _who(u: User) -> str:
    return u.display_name or u.username


def _get(db, model, row_id, what):
    row = db.get(model, row_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{what} not found")
    return row


# ── Suppliers ─────────────────────────────────────────────────────────────────

@router.get("/suppliers", response_model=List[SupplierOut])
def list_suppliers(archived: bool = False, db: Session = Depends(get_db)):
    return db.query(Supplier).filter(Supplier.archived == archived).order_by(Supplier.name).all()


@router.post("/suppliers", response_model=SupplierOut, status_code=201)
def create_supplier(body: SupplierIn, db: Session = Depends(get_db)):
    row = Supplier(**body.model_dump(by_alias=False))
    db.add(row); db.commit(); db.refresh(row)
    return row


@router.put("/suppliers/{sid}", response_model=SupplierOut)
def update_supplier(sid: int, body: SupplierIn, db: Session = Depends(get_db)):
    row = _get(db, Supplier, sid, "Supplier")
    for k, v in body.model_dump(by_alias=False).items():
        setattr(row, k, v)
    db.commit(); db.refresh(row)
    return row


@router.delete("/suppliers/{sid}", status_code=204)
def archive_supplier(sid: int, db: Session = Depends(get_db)):
    _get(db, Supplier, sid, "Supplier").archived = True
    db.commit()


# ── Purchase orders ───────────────────────────────────────────────────────────

def _clean_lines(db: Session, lines):
    out = []
    for ln in lines or []:
        item = db.get(InventoryItem, int(ln.get("itemId") or 0))
        if not item:
            raise HTTPException(status_code=400, detail="Unknown inventory item on the order")
        qty = int(ln.get("qty") or 0)
        if qty <= 0:
            raise HTTPException(status_code=400, detail=f"Quantity for {item.name} must be at least 1")
        out.append({"itemId": item.id, "name": item.name, "qty": qty,
                    "unitCost": int(ln.get("unitCost") or 0), "receivedQty": int(ln.get("receivedQty") or 0)})
    return out


@router.get("/purchase-orders", response_model=List[PurchaseOrderOut])
def list_pos(status_filter: Optional[str] = Query(None, alias="status"), db: Session = Depends(get_db)):
    q = db.query(PurchaseOrder)
    if status_filter:
        q = q.filter(PurchaseOrder.status == status_filter)
    return q.order_by(PurchaseOrder.id.desc()).all()


@router.get("/purchase-orders/{po_id}", response_model=PurchaseOrderOut)
def get_po(po_id: int, db: Session = Depends(get_db)):
    return _get(db, PurchaseOrder, po_id, "Purchase order")


@router.post("/purchase-orders", response_model=PurchaseOrderOut, status_code=201)
def create_po(body: PurchaseOrderIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    code = syncdb.series()
    number = syncdb.next_number(db.connection(), "purchase_orders", "number", f"PO-{code}-" if code else "PO-")
    row = PurchaseOrder(number=number, supplier_id=body.supplier_id, lines=_clean_lines(db, body.lines),
                        expected_iso=body.expected_iso, notes=body.notes, created_by=_who(user),
                        branch_id=stock_branch(db))  # pinned, so receiving stocks this branch
    db.add(row); db.commit(); db.refresh(row)
    return row


@router.put("/purchase-orders/{po_id}", response_model=PurchaseOrderOut)
def update_po(po_id: int, body: PurchaseOrderIn, db: Session = Depends(get_db)):
    row = _get(db, PurchaseOrder, po_id, "Purchase order")
    if row.status not in ("draft", "ordered"):
        raise HTTPException(status_code=400, detail="Only draft or ordered purchase orders can be edited")
    row.supplier_id, row.expected_iso, row.notes = body.supplier_id, body.expected_iso, body.notes
    row.lines = _clean_lines(db, body.lines)
    db.commit(); db.refresh(row)
    return row


@router.post("/purchase-orders/{po_id}/order", response_model=PurchaseOrderOut)
def mark_ordered(po_id: int, db: Session = Depends(get_db)):
    row = _get(db, PurchaseOrder, po_id, "Purchase order")
    if row.status != "draft":
        raise HTTPException(status_code=400, detail="Only a draft can be marked as ordered")
    if not row.lines:
        raise HTTPException(status_code=400, detail="Add at least one item first")
    row.status, row.ordered_at_iso = "ordered", now_local()
    db.commit(); db.refresh(row)
    return row


@router.post("/purchase-orders/{po_id}/cancel", response_model=PurchaseOrderOut)
def cancel_po(po_id: int, db: Session = Depends(get_db)):
    row = _get(db, PurchaseOrder, po_id, "Purchase order")
    if row.status in ("received", "partial"):
        raise HTTPException(status_code=400, detail="Stock has already been received on this order")
    row.status = "cancelled"
    db.commit(); db.refresh(row)
    return row


def _receive(db: Session, lines, who: str, po: Optional[PurchaseOrder] = None):
    today = date.today().isoformat()
    # Work on a copy: mutating the stored JSON in place hides the change from SQLAlchemy.
    po_lines = [dict(x) for x in po.lines] if po else []
    branch = stock_branch(db, po.branch_id if po else None)   # goods arrive at the order's branch
    for ln in lines:
        if ln.qty <= 0:
            continue
        item = _get(db, InventoryItem, ln.item_id, "Inventory item")
        cost = ln.unit_cost if ln.unit_cost is not None else (item.unit_cost or 0)
        db.add(StockLot(item_id=item.id, po_id=po.id if po else None, batch_number=ln.batch_number,
                        expiry_iso=ln.expiry_iso, quantity=ln.qty, unit_cost=cost or 0, received_by=who,
                        received_at_iso=now_local(), branch_id=branch))
        move_stock(db, item, ln.qty, "receive", ref_type="purchase_order" if po else None,
                   ref_id=po.id if po else None, note=(po.number if po else "Manual receipt") +
                   (f" · {ln.batch_number}" if ln.batch_number else ""), by=who, branch_id=branch)
        if cost:
            item.unit_cost = cost
        # The item's expiry shows the soonest still-valid batch.
        if ln.expiry_iso and ln.expiry_iso[:10] >= today and (not item.expiry_iso or item.expiry_iso[:10] < today or ln.expiry_iso < item.expiry_iso):
            item.expiry_iso = ln.expiry_iso[:10]
        if po:
            for pl in po_lines:
                if pl["itemId"] == item.id:
                    pl["receivedQty"] = int(pl.get("receivedQty") or 0) + ln.qty
                    break
    if po:
        po.lines = po_lines
        done = all(int(x.get("receivedQty") or 0) >= int(x["qty"]) for x in po_lines)
        po.status = "received" if done else "partial"


@router.post("/purchase-orders/{po_id}/receive", response_model=PurchaseOrderOut)
def receive_po(po_id: int, body: ReceiveIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    po = _get(db, PurchaseOrder, po_id, "Purchase order")
    if po.status not in ("ordered", "partial", "draft"):
        raise HTTPException(status_code=400, detail=f"Can't receive on a {po.status} order")
    on_order = {x["itemId"] for x in po.lines}
    if any(ln.item_id not in on_order for ln in body.lines):
        raise HTTPException(status_code=400, detail="An item is not on this purchase order")
    _receive(db, body.lines, _who(user), po)
    db.add(ActivityLog(action="purchase.receive", message=f"{po.number} received ({sum(l.qty for l in body.lines)} units)", ref_type="purchase_order", ref_id=po.id))
    db.commit(); db.refresh(po)
    return po


@router.post("/stock/receive")
def receive_manual(body: ReceiveIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Receive stock without a purchase order (e.g. a walk-in delivery)."""
    _receive(db, body.lines, _who(user))
    db.commit()
    return {"received": sum(max(0, l.qty) for l in body.lines)}


# ── Reorder suggestions, lots, movements ──────────────────────────────────────

@router.get("/purchasing/suggestions")
def suggestions(db: Session = Depends(get_db)):
    s = db.get(Settings, 1)
    default_level = s.low_stock_threshold if s else 10
    branch = stock_branch(db)   # with branches, suggest what this branch is short of
    out = []
    for it in db.query(InventoryItem).filter(InventoryItem.archived == False).all():
        level = it.reorder_level if it.reorder_level is not None else default_level
        have = qty_at(db, it, branch)
        if have <= level:
            want = it.reorder_qty or max(level * 2 - have, 1)
            out.append({"itemId": it.id, "name": it.name, "quantity": have, "reorderLevel": level,
                        "suggestedQty": want, "supplier": it.supplier, "unitCost": it.unit_cost or 0})
    return sorted(out, key=lambda x: ((x["supplier"] or "~").lower(), x["name"].lower()))


@router.get("/inventory/items/{item_id}/lots", response_model=List[StockLotOut])
def item_lots(item_id: int, db: Session = Depends(get_db)):
    return db.query(StockLot).filter(StockLot.item_id == item_id).order_by(StockLot.id.desc()).all()


@router.get("/inventory/items/{item_id}/movements", response_model=List[StockMovementOut])
def item_movements(item_id: int, limit: int = 200, db: Session = Depends(get_db)):
    return (db.query(StockMovement).filter(StockMovement.item_id == item_id)
            .order_by(StockMovement.id.desc()).limit(min(limit, 1000)).all())


# ── Stock-takes ───────────────────────────────────────────────────────────────

@router.get("/stock-takes", response_model=List[StockTakeOut])
def list_takes(db: Session = Depends(get_db)):
    q = db.query(StockTake)
    branch = stock_branch(db)
    if branch is not None:
        q = q.filter(StockTake.branch_id == branch)
    return q.order_by(StockTake.id.desc()).all()


@router.get("/stock-takes/{tid}", response_model=StockTakeOut)
def get_take(tid: int, db: Session = Depends(get_db)):
    return _get(db, StockTake, tid, "Stock-take")


@router.post("/stock-takes", response_model=StockTakeOut, status_code=201)
def start_take(user: User = Depends(current_user), db: Session = Depends(get_db)):
    branch = stock_branch(db)   # each branch counts its own shelves
    if db.query(StockTake).filter(StockTake.status == "open", StockTake.branch_id.is_(branch) if branch is None else StockTake.branch_id == branch).first():
        raise HTTPException(status_code=400, detail="Finish the open stock-take first")
    items = db.query(InventoryItem).filter(InventoryItem.archived == False).order_by(InventoryItem.name).all()
    row = StockTake(created_by=_who(user), branch_id=branch,
                    lines=[{"itemId": i.id, "name": i.name, "expected": qty_at(db, i, branch), "counted": None} for i in items])
    db.add(row); db.commit(); db.refresh(row)
    return row


@router.put("/stock-takes/{tid}", response_model=StockTakeOut)
def save_take(tid: int, body: StockTakeUpdate, db: Session = Depends(get_db)):
    row = _get(db, StockTake, tid, "Stock-take")
    if row.status != "open":
        raise HTTPException(status_code=400, detail="This stock-take is already finalised")
    counted = {}
    for l in body.lines:
        c = l.get("counted")
        if c not in (None, ""):
            try:
                c = int(c)
            except (TypeError, ValueError):
                raise HTTPException(status_code=400, detail="Counts must be whole numbers")
            if c < 0:
                raise HTTPException(status_code=400, detail="Counts can't be negative")
        counted[int(l["itemId"])] = c
    row.lines = [{**l, "counted": counted.get(l["itemId"], l.get("counted"))} for l in row.lines]  # new list → saved
    row.notes = body.notes
    db.commit(); db.refresh(row)
    return row


@router.post("/stock-takes/{tid}/finalize", response_model=StockTakeOut)
def finalize_take(tid: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = _get(db, StockTake, tid, "Stock-take")
    if row.status != "open":
        raise HTTPException(status_code=400, detail="Already finalised")
    who = _who(user)
    changed = 0
    for l in row.lines:
        if l.get("counted") in (None, ""):
            continue
        item = db.get(InventoryItem, l["itemId"])
        if not item:
            continue
        # Compare with the live quantity: sales since the count started are respected.
        delta = int(l["counted"]) - int(l["expected"])
        if delta:
            move_stock(db, item, delta, "stocktake", ref_type="stock_take", ref_id=row.id, note=f"Count {l['counted']} vs {l['expected']}", by=who, branch_id=row.branch_id)
            changed += 1
    row.status, row.finalized_at_iso = "finalized", now_local()
    db.add(ActivityLog(action="stock.take", message=f"Stock-take #{row.id} finalised — {changed} item(s) adjusted", ref_type="stock_take", ref_id=row.id))
    db.commit(); db.refresh(row)
    return row
