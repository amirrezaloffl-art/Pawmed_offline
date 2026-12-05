"""
Payments ledger and end-of-day cash-up.

Kinds: payment (against an invoice), refund (negative, against an invoice),
deposit (owner pre-payment / credit; negative = deposit returned) and credit
(an invoice paid from the owner's deposit balance — not new money in the till).
"""
import re
from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from auth import current_user, require_auth, require_role
from database import get_db
from audit import current_branch
from ledger import now_local, owner_credit, recalc_invoice
from models import ActivityLog, DayClose, Invoice, Owner, Payment, User
from schemas import DayCloseIn, DayCloseOut, PaymentIn, PaymentOut

router = APIRouter(prefix="/api", tags=["payments"], dependencies=[Depends(require_auth)])

METHODS = ("cash", "card", "transfer", "credit", "other")
KINDS = ("payment", "refund", "deposit", "credit")


def _who(u: User) -> str:
    return u.display_name or u.username


@router.get("/payments", response_model=List[PaymentOut])
def list_payments(from_: Optional[str] = Query(None, alias="from"), to: Optional[str] = None,
                  invoice_id: Optional[int] = None, owner_id: Optional[int] = None,
                  include_voided: bool = False, db: Session = Depends(get_db)):
    q = db.query(Payment)
    if from_:
        q = q.filter(Payment.at_iso >= from_[:10])
    if to:
        q = q.filter(Payment.at_iso < to[:10] + "T99")
    if invoice_id is not None:
        q = q.filter(Payment.invoice_id == invoice_id)
    if owner_id is not None:
        q = q.filter(Payment.owner_id == owner_id)
    if not include_voided:
        q = q.filter(Payment.voided == False)
    return q.order_by(Payment.at_iso.desc(), Payment.id.desc()).all()


@router.post("/payments", response_model=PaymentOut, status_code=201)
def add_payment(body: PaymentIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if body.kind not in KINDS:
        raise HTTPException(status_code=400, detail="Unknown payment kind")
    if body.method not in METHODS:
        raise HTTPException(status_code=400, detail="Unknown payment method")
    if body.amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be greater than zero")

    if body.method == "credit" and body.kind != "credit":
        raise HTTPException(status_code=400, detail="Owner credit can only be used as a credit payment")
    if body.at_iso and not re.match(r"^\d{4}-\d{2}-\d{2}", body.at_iso):
        raise HTTPException(status_code=400, detail="Invalid date")
    day = (body.at_iso or now_local())[:10]
    q = db.query(DayClose).filter(DayClose.day_iso == day)
    b = current_branch.get()
    if (q.filter(DayClose.branch_id == b) if b else q).first():
        raise HTTPException(status_code=400, detail="That day is already closed")

    # A deposit is owner credit, never money on an invoice (it would count twice).
    inv = db.get(Invoice, body.invoice_id) if body.invoice_id and body.kind != "deposit" else None
    if body.kind in ("payment", "refund", "credit") and not inv:
        raise HTTPException(status_code=400, detail="Choose the invoice this payment is for")
    owner_id = inv.owner_id if inv else body.owner_id
    if not owner_id or not db.get(Owner, owner_id):
        raise HTTPException(status_code=400, detail="Choose the owner")

    amount = body.amount
    method = body.method
    if body.kind == "refund":
        if body.amount > (inv.amount_paid or 0):
            raise HTTPException(status_code=400, detail="Refund is larger than what was paid on this invoice")
        amount = -body.amount
    if body.kind == "credit":
        method = "credit"
        avail = owner_credit(db, owner_id)
        if body.amount > avail:
            raise HTTPException(status_code=400, detail=f"Owner credit is only {avail}")
    if body.kind in ("payment", "credit") and inv and body.amount > max(inv.balance or 0, 0):
        raise HTTPException(status_code=400, detail="Amount is more than the invoice balance — record the rest as a deposit")

    p = Payment(invoice_id=inv.id if inv else None, owner_id=owner_id, kind=body.kind, method=method,
                amount=amount, reference=body.reference, note=body.note, by=_who(user),
                at_iso=(body.at_iso or now_local())[:16])
    db.add(p)
    if inv:
        recalc_invoice(db, inv)
    db.add(ActivityLog(action=f"payment.{body.kind}", message=f"{body.kind} {body.amount:,} ({method})" + (f" — {inv.invoice_number}" if inv else ""),
                       ref_type="invoice" if inv else "owner", ref_id=inv.id if inv else owner_id))
    db.commit(); db.refresh(p)
    return p


@router.post("/payments/{pid}/void", response_model=PaymentOut)
def void_payment(pid: int, _: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    p = db.get(Payment, pid)
    if not p:
        raise HTTPException(status_code=404, detail="Payment not found")
    if p.voided:
        raise HTTPException(status_code=400, detail="This payment is already voided")
    if p.kind == "deposit" and p.amount > 0 and owner_credit(db, p.owner_id) - p.amount < 0:
        raise HTTPException(status_code=400, detail="Part of this deposit was already spent — record a refund instead")
    q = db.query(DayClose).filter(DayClose.day_iso == p.at_iso[:10])
    if (q.filter(DayClose.branch_id == p.branch_id) if p.branch_id else q).first():
        raise HTTPException(status_code=400, detail="That day is already closed — record a refund instead")
    p.voided = True
    if p.invoice_id:
        inv = db.get(Invoice, p.invoice_id)
        if inv:
            recalc_invoice(db, inv)
    db.add(ActivityLog(action="payment.void", message=f"Payment #{p.id} voided ({p.amount:,})", ref_type="invoice", ref_id=p.invoice_id))
    db.commit(); db.refresh(p)
    return p


@router.get("/owners/{owner_id}/credit")
def get_owner_credit(owner_id: int, db: Session = Depends(get_db)):
    return {"ownerId": owner_id, "credit": owner_credit(db, owner_id)}


# ── Daily close ───────────────────────────────────────────────────────────────

def _branch_filter(q, col):
    """Cash is counted per branch: limit to the device's working branch when one is set."""
    b = current_branch.get()
    return q.filter(col == b) if b else q


def _close_for(db: Session, day_iso: str):
    b = current_branch.get()
    q = db.query(DayClose).filter(DayClose.day_iso == day_iso)
    return q.filter(DayClose.branch_id == b).first() if b else q.filter(DayClose.branch_id.is_(None)).first() or q.first()


def _day(db: Session, day_iso: str):
    q = db.query(Payment).filter(Payment.voided == False, Payment.at_iso >= day_iso, Payment.at_iso < day_iso + "T99")
    rows = _branch_filter(q, Payment.branch_id).order_by(Payment.at_iso).all()
    totals = {m: 0 for m in METHODS if m != "credit"}
    refunds = 0
    for p in rows:
        if p.method == "credit":
            continue            # paid from a deposit — no money moved today
        totals[p.method] = totals.get(p.method, 0) + p.amount
        if p.amount < 0:
            refunds += -p.amount
    return rows, totals, refunds


@router.get("/cash-desk/day")
def day_summary(day: Optional[str] = None, db: Session = Depends(get_db)):
    d = (day or date.today().isoformat())[:10]
    rows, totals, refunds = _day(db, d)
    closed = _close_for(db, d)
    return {
        "dayIso": d, "totals": totals, "takings": sum(totals.values()), "refunds": refunds,
        "expectedCash": totals.get("cash", 0), "count": len(rows),
        "payments": [PaymentOut.model_validate(p).model_dump(by_alias=True) for p in rows],
        "closed": DayCloseOut.model_validate(closed).model_dump(by_alias=True) if closed else None,
    }


@router.get("/day-closes", response_model=List[DayCloseOut])
def list_closes(limit: int = 60, db: Session = Depends(get_db)):
    return _branch_filter(db.query(DayClose), DayClose.branch_id).order_by(DayClose.day_iso.desc()).limit(min(limit, 400)).all()


@router.post("/day-closes", response_model=DayCloseOut, status_code=201)
def close_day(body: DayCloseIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    d = body.day_iso[:10]
    if _close_for(db, d):
        raise HTTPException(status_code=400, detail="This day is already closed")
    if d > date.today().isoformat():
        raise HTTPException(status_code=400, detail="Can't close a future day")
    _, totals, _ = _day(db, d)
    expected = totals.get("cash", 0)
    row = DayClose(day_iso=d, branch_id=current_branch.get(), totals=totals, expected_cash=expected, counted_cash=body.counted_cash,
                   difference=body.counted_cash - expected, notes=body.notes, closed_by=_who(user))
    db.add(row)
    db.add(ActivityLog(action="cashdesk.close", message=f"Day {d} closed — cash difference {row.difference:,}", ref_type="day_close"))
    db.commit(); db.refresh(row)
    return row


@router.delete("/day-closes/{day_iso}", status_code=204)
def reopen_day(day_iso: str, _: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    row = _close_for(db, day_iso[:10])
    if not row:
        raise HTTPException(status_code=404, detail="Day is not closed")
    db.delete(row)
    db.add(ActivityLog(action="cashdesk.reopen", message=f"Day {day_iso[:10]} reopened", ref_type="day_close"))
    db.commit()
