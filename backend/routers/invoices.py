from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime, timezone
from database import get_db
from models import Invoice, InvoiceLineItem, Settings, InventoryItem, User, Payment
from schemas import InvoiceIn, InvoiceOut
from auth import require_auth, current_user
from ledger import move_stock, next_invoice_number, paid_total, recalc_invoice, stock_branch, sync_invoice_paid

router = APIRouter(prefix="/api/invoices", tags=["invoices"], dependencies=[Depends(require_auth)])


def _entries(line_items):
    """Normalise ORM or pydantic line items to {type, ref_id, qty} dicts."""
    out = []
    for li in (line_items or []):
        out.append({
            "type": getattr(li, "type", None),
            "ref_id": getattr(li, "ref_id", None),
            "qty": getattr(li, "qty", 0) or 0,
        })
    return out


def _adjust_stock(db: Session, entries, sign: int, inv: Invoice = None, reason: str = "invoice", by: str = None):
    """Add (sign=+1) or consume (sign=-1) inventory for consumable line items.
    A consumable is any non-service line that points at an inventory item.
    Each change is written to the stock-movement trail."""
    for e in entries:
        if e["type"] == "service" or not e["ref_id"]:
            continue
        item = db.get(InventoryItem, e["ref_id"])
        if item is not None:
            move_stock(db, item, sign * (e["qty"] or 0), reason, ref_type="invoice",
                       ref_id=inv.id if inv is not None else None,
                       note=inv.invoice_number if inv is not None else None, by=by,
                       branch_id=inv.branch_id if inv is not None else None)  # stock returns to the invoice's branch


def _check_paid(body: InvoiceIn, grand_total: int):
    """'Paid now' in the editor: a real payment method, and never more than the total."""
    if body.payment_method not in (None, "cash", "card", "transfer", "other"):
        raise HTTPException(status_code=400, detail="Unknown payment method")
    if (body.amount_paid or 0) > max(grand_total or 0, 0):
        raise HTTPException(status_code=400, detail="Amount paid is more than the invoice total — record the rest as a deposit")


def _to_out(inv: Invoice) -> InvoiceOut:
    return InvoiceOut(
        id=inv.id,
        invoice_number=inv.invoice_number,
        pet_id=inv.pet_id,
        owner_id=inv.owner_id,
        appointment_id=inv.appointment_id,
        record_id=inv.record_id,
        date_iso=inv.date_iso,
        line_items=inv.line_items,
        discount_type=inv.discount_type,
        discount_value=inv.discount_value,
        grand_total=inv.grand_total,
        payment_status=inv.payment_status,
        amount_paid=inv.amount_paid,
        balance=inv.balance,
        vet=inv.vet,
        branch_id=inv.branch_id,
        archived=inv.archived,
        archived_at_iso=inv.archived_at_iso,
    )


@router.get("", response_model=List[InvoiceOut])
def list_invoices(archived: Optional[bool] = None, db: Session = Depends(get_db)):
    q = db.query(Invoice)
    if archived is None:
        q = q.filter(Invoice.archived == False)
    elif archived:
        q = q.filter(Invoice.archived == True)
    return [_to_out(i) for i in q.order_by(Invoice.date_iso.desc()).all()]


@router.get("/{invoice_id}", response_model=InvoiceOut)
def get_invoice(invoice_id: int, db: Session = Depends(get_db)):
    row = db.get(Invoice, invoice_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")
    return _to_out(row)


@router.post("", response_model=InvoiceOut, status_code=status.HTTP_201_CREATED)
def create_invoice(body: InvoiceIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    who = user.display_name or user.username
    _check_paid(body, body.grand_total)
    invoice_number = next_invoice_number(db)

    data = body.model_dump(by_alias=False, exclude={"line_items", "discount", "payment_method", "amount_paid", "balance", "payment_status", "vet"})
    row = Invoice(
        **data,
        vet=body.vet or who,
        amount_paid=0, balance=body.grand_total or 0, payment_status="Unpaid",
        invoice_number=invoice_number,
        discount_type=body.discount.type if body.discount else None,
        discount_value=body.discount.value if body.discount else 0,
    )
    for li in body.line_items:
        row.line_items.append(InvoiceLineItem(**li.model_dump(by_alias=False)))

    # Pin the branch now, so stock later returned on void/edit goes back where it came from.
    row.branch_id = stock_branch(db)
    db.add(row)
    db.flush()
    _adjust_stock(db, _entries(body.line_items), -1, row, by=who)  # consume dispensed stock
    sync_invoice_paid(db, row, body.amount_paid, body.payment_method, who)
    db.commit()
    db.refresh(row)
    return _to_out(row)


@router.put("/{invoice_id}", response_model=InvoiceOut)
def update_invoice(invoice_id: int, body: InvoiceIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    who = user.display_name or user.username
    row = db.get(Invoice, invoice_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")

    # Paid amount / balance / status are derived from the payments ledger.
    data = body.model_dump(by_alias=False, exclude={"line_items", "discount", "payment_method", "amount_paid", "balance", "payment_status"}, exclude_unset=True)
    for field, value in data.items():
        setattr(row, field, value)

    if "discount" in body.model_fields_set and body.discount:
        row.discount_type = body.discount.type
        row.discount_value = body.discount.value

    if "line_items" in body.model_fields_set:
        # Rebalance stock: return the old consumables, consume the new ones
        # (only while the invoice is active — an archived one holds no stock).
        if not row.archived:
            _adjust_stock(db, _entries(row.line_items), +1, row, reason="invoice-edit", by=who)
        row.line_items.clear()
        for li in body.line_items:
            row.line_items.append(InvoiceLineItem(**li.model_dump(by_alias=False)))
        if not row.archived:
            _adjust_stock(db, _entries(body.line_items), -1, row, reason="invoice-edit", by=who)

    if "amount_paid" in body.model_fields_set:
        _check_paid(body, row.grand_total)
        sync_invoice_paid(db, row, body.amount_paid, body.payment_method, who)
    else:
        recalc_invoice(db, row)
    db.commit()
    db.refresh(row)
    return _to_out(row)


@router.delete("/{invoice_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_invoice(invoice_id: int, db: Session = Depends(get_db)):
    row = db.get(Invoice, invoice_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")
    if not row.archived:
        if paid_total(db, row.id) > 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Refund the payments on this invoice before voiding it")
        _adjust_stock(db, _entries(row.line_items), +1, row, reason="void")  # return stock when voided
    row.archived = True
    row.archived_at_iso = datetime.now(timezone.utc).isoformat()
    db.commit()


@router.post("/{invoice_id}/restore", response_model=InvoiceOut)
def restore_invoice(invoice_id: int, db: Session = Depends(get_db)):
    row = db.get(Invoice, invoice_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")
    if row.archived:
        _adjust_stock(db, _entries(row.line_items), -1, row, reason="restore")  # re-consume on restore
    row.archived = False
    row.archived_at_iso = None
    db.commit()
    db.refresh(row)
    return _to_out(row)


@router.delete("/{invoice_id}/permanent", status_code=status.HTTP_204_NO_CONTENT)
def delete_invoice_permanent(invoice_id: int, db: Session = Depends(get_db)):
    row = db.get(Invoice, invoice_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")
    if not row.archived:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Void the invoice before deleting it")
    # Keep the payment history, but unlink it: SQLite can reuse this id for the next
    # invoice, which would otherwise inherit these payments.
    db.query(Payment).filter(Payment.invoice_id == row.id).update({Payment.invoice_id: None})
    db.delete(row)
    db.commit()
