"""
Shared bookkeeping for stock and money, so every router changes them the same way.

- Stock: every quantity change goes through `move_stock`, which writes a
  StockMovement row (the stock audit trail) and, once branches exist, keeps the
  per-branch quantity (BranchStock) in step with the item total.
- Money: an invoice's amount_paid / balance / payment_status are always derived
  from its non-voided Payment rows via `recalc_invoice`.
"""
from datetime import datetime
from typing import Optional

from sqlalchemy import func, text
from sqlalchemy.orm import Session

from audit import current_branch
from models import Branch, BranchStock, InventoryItem, Invoice, Payment, Settings, StockMovement


def now_local() -> str:
    return datetime.now().isoformat(timespec="minutes")


def stock_branch(db: Session, branch_id: Optional[int] = None) -> Optional[int]:
    """The branch a stock change belongs to: None while the clinic has no branches,
    else the given branch (or the request's), falling back to the main (first) branch,
    so per-branch quantities always add up to the item total."""
    ids = [r[0] for r in db.query(Branch.id).order_by(Branch.id).all()]
    if not ids:
        return None
    b = branch_id if branch_id is not None else current_branch.get()
    return b if b in ids else ids[0]


def _find_row(db: Session, item_id: int, branch_id: int) -> Optional[BranchStock]:
    # The session doesn't autoflush, so look at rows added earlier in this request too.
    for obj in db.new:
        if isinstance(obj, BranchStock) and obj.item_id == item_id and obj.branch_id == branch_id:
            return obj
    return db.query(BranchStock).filter(BranchStock.item_id == item_id, BranchStock.branch_id == branch_id).first()


def _branch_row(db: Session, item_id: int, branch_id: int) -> BranchStock:
    row = _find_row(db, item_id, branch_id)
    if row is None:
        row = BranchStock(item_id=item_id, branch_id=branch_id, quantity=0)
        db.add(row)
    return row


def qty_at(db: Session, item: InventoryItem, branch_id: Optional[int]) -> int:
    """Quantity at a branch (the item total when branches aren't in use)."""
    if branch_id is None:
        return item.quantity or 0
    row = _find_row(db, item.id, branch_id)
    return (row.quantity or 0) if row else 0


def move_stock(db: Session, item: InventoryItem, delta: int, reason: str, *,
               ref_type: str = None, ref_id: int = None, note: str = None, by: str = None,
               branch_id: Optional[int] = None):
    if not delta:
        return
    b = stock_branch(db, branch_id)
    item.quantity = (item.quantity or 0) + delta
    if b is not None:
        row = _branch_row(db, item.id, b)
        row.quantity = (row.quantity or 0) + delta
    db.add(StockMovement(item_id=item.id, delta=delta, reason=reason, ref_type=ref_type, ref_id=ref_id,
                         note=note, by=by, at_iso=now_local(), branch_id=b))


def present_items(db: Session, items):
    """InventoryItemOut for the requesting branch: `quantity` is what this branch holds,
    `totalQuantity` the clinic total and `byBranch` the split."""
    from schemas import InventoryItemOut
    b = stock_branch(db)
    split = {}
    if b is not None and items:
        for r in db.query(BranchStock).filter(BranchStock.item_id.in_([i.id for i in items])).all():
            split.setdefault(r.item_id, []).append({"branchId": r.branch_id, "quantity": r.quantity or 0})
    out = []
    for it in items:
        o = InventoryItemOut.model_validate(it)
        o.total_quantity = it.quantity or 0
        o.by_branch = sorted(split.get(it.id, []), key=lambda x: x["branchId"])
        if b is not None:
            o.quantity = next((x["quantity"] for x in o.by_branch if x["branchId"] == b), 0)
        out.append(o)
    return out


# ── Invoice numbers ───────────────────────────────────────────────────────────

def next_invoice_number(db: Session) -> str:
    """Take the next INV-n atomically: the UPDATE holds SQLite's write lock until
    this request commits, so two devices saving at once can't mint the same number.
    Numbers already in use (e.g. brought in by a restore) are skipped."""
    import syncdb
    code = syncdb.series()
    if code:   # the website / a second desktop: its own series, e.g. INV-W-12
        return syncdb.next_number(db.connection(), "invoices", "invoice_number", f"INV-{code}-")
    if db.get(Settings, 1) is None:
        db.add(Settings(id=1))
    db.flush()
    while True:
        n = db.execute(text("UPDATE settings SET invoice_counter = invoice_counter + 1 WHERE id = 1 RETURNING invoice_counter")).scalar()
        number = f"INV-{n}"
        if not db.query(Invoice.id).filter(Invoice.invoice_number == number).first():
            return number


# ── Money ─────────────────────────────────────────────────────────────────────

def paid_total(db: Session, invoice_id: int) -> int:
    return int(db.query(func.coalesce(func.sum(Payment.amount), 0))
               .filter(Payment.invoice_id == invoice_id, Payment.voided == False).scalar() or 0)


def recalc_invoice(db: Session, inv: Invoice):
    db.flush()
    paid = paid_total(db, inv.id)
    total = inv.grand_total or 0
    inv.amount_paid = paid
    inv.balance = total - paid
    inv.payment_status = "Paid" if paid >= total else ("Unpaid" if paid <= 0 else "Partial")


def sync_invoice_paid(db: Session, inv: Invoice, target_paid: int, method: Optional[str], by: Optional[str]):
    """The invoice editor sets a total 'amount paid'. Record the difference as a
    payment (or refund) so the ledger and the invoice always agree."""
    db.flush()
    diff = int(target_paid or 0) - paid_total(db, inv.id)
    if diff:
        db.add(Payment(invoice_id=inv.id, owner_id=inv.owner_id, kind="payment" if diff > 0 else "refund",
                       method=method or "cash", amount=diff, note="Entered on the invoice", by=by, at_iso=now_local()))
    recalc_invoice(db, inv)


def owner_credit(db: Session, owner_id: int) -> int:
    """Deposit balance an owner can still spend: deposits − credit used (− deposit refunds)."""
    rows = db.query(Payment).filter(Payment.owner_id == owner_id, Payment.voided == False,
                                    Payment.kind.in_(("deposit", "credit"))).all()
    bal = 0
    for p in rows:
        if p.kind == "deposit":
            bal += p.amount            # negative deposit = deposit refunded
        else:
            bal -= p.amount            # credit spent on an invoice
    return bal
