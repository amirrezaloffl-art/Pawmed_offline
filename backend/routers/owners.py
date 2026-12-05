from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime, timezone
from database import get_db
from models import Owner
from schemas import OwnerIn, OwnerOut
from auth import require_auth

router = APIRouter(prefix="/api/owners", tags=["owners"], dependencies=[Depends(require_auth)])


def _next_file_number(db: Session) -> str:
    import syncdb
    code = syncdb.series()   # the website / a second desktop number their own files: PM-2026-W-0003
    prefix = f"PM-{datetime.now().year}-" + (f"{code}-" if code else "")
    return syncdb.next_number(db.connection(), "owners", "file_number", prefix, width=4)


def _apply_name(data: dict) -> dict:
    """Compute display name from first_name + last_name if provided."""
    fn = (data.get("first_name") or "").strip()
    ln = (data.get("last_name") or "").strip()
    if fn or ln:
        data["name"] = f"{fn} {ln}".strip()
    if not data.get("name"):
        data["name"] = "Unknown"
    return data


@router.get("", response_model=List[OwnerOut])
def list_owners(archived: bool = False, db: Session = Depends(get_db)):
    return (
        db.query(Owner)
        .filter(Owner.archived == archived)
        .order_by(Owner.last_name, Owner.first_name, Owner.name)
        .all()
    )


@router.get("/{owner_id}", response_model=OwnerOut)
def get_owner(owner_id: int, db: Session = Depends(get_db)):
    row = db.get(Owner, owner_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Owner not found")
    return row


@router.post("", response_model=OwnerOut, status_code=status.HTTP_201_CREATED)
def create_owner(body: OwnerIn, db: Session = Depends(get_db)):
    data = body.model_dump(by_alias=False, exclude_none=True)
    data = _apply_name(data)
    data["file_number"] = _next_file_number(db)
    row = Owner(**data)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/{owner_id}", response_model=OwnerOut)
def update_owner(owner_id: int, body: OwnerIn, db: Session = Depends(get_db)):
    row = db.get(Owner, owner_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Owner not found")
    data = body.model_dump(exclude_unset=True, by_alias=False)
    if "first_name" in data or "last_name" in data:
        fn = data.get("first_name", row.first_name) or ""
        ln = data.get("last_name", row.last_name) or ""
        if f"{fn} {ln}".strip():
            data["name"] = f"{fn.strip()} {ln.strip()}".strip()
    if "name" in data and not (data["name"] or "").strip():
        data.pop("name")
    for field, value in data.items():
        setattr(row, field, value)
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{owner_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_owner(owner_id: int, db: Session = Depends(get_db)):
    row = db.get(Owner, owner_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Owner not found")
    row.archived = True
    row.archived_at_iso = datetime.now(timezone.utc).isoformat()
    db.commit()


@router.post("/{owner_id}/restore", response_model=OwnerOut)
def restore_owner(owner_id: int, db: Session = Depends(get_db)):
    row = db.get(Owner, owner_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Owner not found")
    row.archived = False
    row.archived_at_iso = None
    db.commit()
    db.refresh(row)
    return row
