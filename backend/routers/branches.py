"""
Branches. A clinic with one location never sees any of this: everything stays
unbranched until a first branch is created, and the UI hides branch controls
while there is at most one branch.

Records are stamped with the device's working branch (X-Branch header) when
they are created — see `install_stamping`.
"""
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import event, text
from sqlalchemy.orm import Session

from audit import current_branch
from auth import require_auth, require_role
from database import get_db
from models import BRANCHED_TABLES, ActivityLog, Branch, BranchStock, User
from schemas import CamelBase

router = APIRouter(prefix="/api/branches", tags=["branches"], dependencies=[Depends(require_auth)])


class BranchIn(CamelBase):
    name: str
    address: Optional[str] = None
    phone: Optional[str] = None
    active: bool = True


class BranchOut(BranchIn):
    id: int
    created_at_iso: str


@router.get("", response_model=List[BranchOut])
def list_branches(db: Session = Depends(get_db)):
    return db.query(Branch).order_by(Branch.id).all()


@router.post("", response_model=BranchOut, status_code=201)
def create_branch(body: BranchIn, _: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    if not body.name.strip():
        raise HTTPException(status_code=400, detail="Name is required")
    first = db.query(Branch).count() == 0
    row = Branch(**body.model_dump(by_alias=False))
    db.add(row)
    db.flush()
    if first:
        # Everything recorded before branches existed belongs to the first (main) branch.
        for table in (*BRANCHED_TABLES, "users"):
            db.execute(text(f"UPDATE {table} SET branch_id = :b WHERE branch_id IS NULL"), {"b": row.id})
        # Existing stock is on the main branch's shelves.
        db.execute(text("INSERT INTO branch_stock (item_id, branch_id, quantity) "
                        "SELECT id, :b, quantity FROM inventory_items WHERE quantity != 0"), {"b": row.id})
    db.add(ActivityLog(action="branch.create", message=f"Branch “{row.name}” created", ref_type="branch", ref_id=row.id))
    db.commit(); db.refresh(row)
    return row


@router.put("/{bid}", response_model=BranchOut)
def update_branch(bid: int, body: BranchIn, _: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    row = db.get(Branch, bid)
    if not row:
        raise HTTPException(status_code=404, detail="Branch not found")
    if not body.active and db.query(Branch).filter(Branch.active == True, Branch.id != bid).count() == 0:
        raise HTTPException(status_code=400, detail="Keep at least one active branch")
    if not body.active and row.active and db.query(BranchStock).filter(BranchStock.branch_id == bid, BranchStock.quantity != 0).count():
        raise HTTPException(status_code=400, detail="Transfer this branch's stock to another branch first")
    for k, v in body.model_dump(by_alias=False).items():
        setattr(row, k, v)
    db.commit(); db.refresh(row)
    return row


def install_stamping():
    """New branched records (appointments, invoices, payments, stays, day closes, stock records) get the request's branch."""
    from sqlalchemy.orm import Session as _S

    @event.listens_for(_S, "before_flush")
    def _stamp(session, _ctx, _inst):
        b = current_branch.get()
        if not b:
            return
        for obj in session.new:
            if getattr(obj, "__tablename__", None) in BRANCHED_TABLES and getattr(obj, "branch_id", None) is None:
                obj.branch_id = b
