from typing import List, Optional
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session
from database import get_db
import syncdb
from models import Estimate, Invoice, InvoiceLineItem, Pet, Settings
from ledger import next_invoice_number, stock_branch
from schemas import EstimateIn, EstimateOut, InvoiceOut
from auth import require_auth
from routers.invoices import _adjust_stock, _to_out as _invoice_out

router = APIRouter(prefix="/api/estimates", tags=["estimates"], dependencies=[Depends(require_auth)])


def _to_out(e: Estimate) -> EstimateOut:
    return EstimateOut(
        id=e.id, number=e.number, pet_id=e.pet_id, owner_id=e.owner_id, date_iso=e.date_iso,
        line_items=e.line_items or [], discount_type=e.discount_type, discount_value=e.discount_value,
        grand_total=e.grand_total, notes=e.notes, status=e.status,
        converted_invoice_id=e.converted_invoice_id, archived=e.archived, archived_at_iso=e.archived_at_iso,
    )


@router.get("", response_model=List[EstimateOut])
def list_estimates(archived: Optional[bool] = None, db: Session = Depends(get_db)):
    q = db.query(Estimate)
    if archived is None:
        q = q.filter(Estimate.archived == False)
    elif archived:
        q = q.filter(Estimate.archived == True)
    return [_to_out(e) for e in q.order_by(Estimate.date_iso.desc()).all()]


@router.post("", response_model=EstimateOut, status_code=status.HTTP_201_CREATED)
def create_estimate(body: EstimateIn, db: Session = Depends(get_db)):
    row = Estimate(
        pet_id=body.pet_id, owner_id=body.owner_id, date_iso=body.date_iso,
        line_items=body.line_items or [],
        discount_type=body.discount.type if body.discount else None,
        discount_value=body.discount.value if body.discount else 0,
        grand_total=body.grand_total, notes=body.notes, status=body.status or "draft",
    )
    code = syncdb.series()
    row.number = syncdb.next_number(db.connection(), "estimates", "number", f"EST-{code}-" if code else "EST-")
    db.add(row)
    db.flush()
    db.commit()
    db.refresh(row)
    return _to_out(row)


@router.put("/{estimate_id}", response_model=EstimateOut)
def update_estimate(estimate_id: int, body: EstimateIn, db: Session = Depends(get_db)):
    row = db.get(Estimate, estimate_id)
    if not row:
        raise HTTPException(status_code=404, detail="Estimate not found")
    if row.status == "converted":
        raise HTTPException(status_code=400, detail="A converted estimate can't be edited")
    row.pet_id = body.pet_id
    row.owner_id = body.owner_id
    row.date_iso = body.date_iso
    row.line_items = body.line_items or []
    row.discount_type = body.discount.type if body.discount else None
    row.discount_value = body.discount.value if body.discount else 0
    row.grand_total = body.grand_total
    row.notes = body.notes
    if body.status:
        row.status = body.status
    db.commit()
    db.refresh(row)
    return _to_out(row)


@router.post("/{estimate_id}/convert", response_model=InvoiceOut)
def convert_estimate(estimate_id: int, db: Session = Depends(get_db)):
    est = db.get(Estimate, estimate_id)
    if not est:
        raise HTTPException(status_code=404, detail="Estimate not found")
    # Claim the estimate in SQL first: a double click (or two devices) converts it once.
    claimed = db.execute(text("UPDATE estimates SET status = 'converted' WHERE id = :id AND status != 'converted'"),
                         {"id": estimate_id}).rowcount
    if not claimed:
        raise HTTPException(status_code=400, detail="This estimate was already converted")

    owner_id = est.owner_id or (db.get(Pet, est.pet_id).owner_id if est.pet_id and db.get(Pet, est.pet_id) else None)
    if not owner_id:
        raise HTTPException(status_code=400, detail="Choose the owner before converting this estimate")

    number = next_invoice_number(db)

    items = est.line_items or []
    grand = est.grand_total or 0
    inv = Invoice(
        invoice_number=number, pet_id=est.pet_id, owner_id=owner_id, branch_id=stock_branch(db),
        date_iso=datetime.now().strftime("%Y-%m-%d"),
        discount_type=est.discount_type, discount_value=est.discount_value,
        grand_total=grand, payment_status="Unpaid", amount_paid=0, balance=grand,
    )
    for li in items:
        inv.line_items.append(InvoiceLineItem(
            type=li.get("type", "service"), ref_id=li.get("refId"),
            name=li.get("name", ""), qty=li.get("qty", 1), unit_price=li.get("unitPrice", 0),
        ))
    db.add(inv)
    db.flush()
    _adjust_stock(db, [{"type": li.get("type"), "ref_id": li.get("refId"), "qty": li.get("qty", 0)} for li in items], -1, inv)
    est.status = "converted"
    est.converted_invoice_id = inv.id
    db.commit()
    db.refresh(inv)
    return _invoice_out(inv)


@router.delete("/{estimate_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_estimate(estimate_id: int, db: Session = Depends(get_db)):
    row = db.get(Estimate, estimate_id)
    if not row:
        raise HTTPException(status_code=404, detail="Estimate not found")
    row.archived = True
    row.archived_at_iso = datetime.now(timezone.utc).isoformat()
    db.commit()


@router.post("/{estimate_id}/restore", response_model=EstimateOut)
def restore_estimate(estimate_id: int, db: Session = Depends(get_db)):
    row = db.get(Estimate, estimate_id)
    if not row:
        raise HTTPException(status_code=404, detail="Estimate not found")
    row.archived = False
    row.archived_at_iso = None
    db.commit()
    db.refresh(row)
    return _to_out(row)


@router.delete("/{estimate_id}/permanent", status_code=status.HTTP_204_NO_CONTENT)
def delete_estimate_permanent(estimate_id: int, db: Session = Depends(get_db)):
    row = db.get(Estimate, estimate_id)
    if not row:
        raise HTTPException(status_code=404, detail="Estimate not found")
    db.delete(row)
    db.commit()
