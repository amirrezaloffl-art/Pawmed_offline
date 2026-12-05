from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import ConfigDict
from sqlalchemy.orm import Session

from auth import require_auth, require_role
from database import get_db
from models import AuditEntry, User
from schemas import CamelBase

router = APIRouter(prefix="/api/audit", tags=["audit"], dependencies=[Depends(require_auth)])


class AuditOut(CamelBase):
    id: int
    at_iso: str
    actor: Optional[str] = None
    table_name: str
    row_id: Optional[int] = None
    action: str
    label: Optional[str] = None
    changes: dict = {}


@router.get("", response_model=List[AuditOut])
def list_audit(table: Optional[str] = None, row_id: Optional[int] = None, actor: Optional[str] = None,
               action: Optional[str] = None, from_: Optional[str] = Query(None, alias="from"), to: Optional[str] = None,
               q: Optional[str] = None, limit: int = 300, before_id: Optional[int] = None,
               _: User = Depends(require_role("vet")), db: Session = Depends(get_db)):
    """Who changed what, newest first. Vets and admins only."""
    qry = db.query(AuditEntry)
    if table:
        qry = qry.filter(AuditEntry.table_name.in_(table.split(",")))
    if row_id is not None:
        qry = qry.filter(AuditEntry.row_id == row_id)
    if actor:
        qry = qry.filter(AuditEntry.actor == actor)
    if action:
        qry = qry.filter(AuditEntry.action == action)
    if from_:
        qry = qry.filter(AuditEntry.at_iso >= from_[:10])
    if to:
        qry = qry.filter(AuditEntry.at_iso < to[:10] + "T99")
    if q:
        qry = qry.filter(AuditEntry.label.ilike(f"%{q}%"))
    if before_id:
        qry = qry.filter(AuditEntry.id < before_id)
    return qry.order_by(AuditEntry.id.desc()).limit(min(limit, 1000)).all()


@router.get("/actors", response_model=List[str])
def actors(_: User = Depends(require_role("vet")), db: Session = Depends(get_db)):
    return [a for (a,) in db.query(AuditEntry.actor).distinct() if a]
