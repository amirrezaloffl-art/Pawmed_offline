from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from database import get_db
from models import Settings, User
from schemas import SettingsOut, SettingsUpdate
from auth import require_auth, require_role
from datetime import datetime, timezone

router = APIRouter(prefix="/api/settings", tags=["settings"], dependencies=[Depends(require_auth)])


def _get_or_create(db: Session) -> Settings:
    row = db.get(Settings, 1)
    if not row:
        row = Settings(id=1)
        db.add(row)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            row = db.get(Settings, 1)
            if row is None:
                raise
        db.refresh(row)
    return row


@router.get("", response_model=SettingsOut)
def get_settings(db: Session = Depends(get_db)):
    return _get_or_create(db)


@router.put("", response_model=SettingsOut)
def update_settings(body: SettingsUpdate, _: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    row = _get_or_create(db)
    for field, value in body.model_dump(exclude_unset=True, by_alias=False).items():
        setattr(row, field, value)
    db.commit()
    db.refresh(row)
    return row


@router.post("/backup-timestamp", response_model=SettingsOut)
def stamp_backup(_: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    row = _get_or_create(db)
    row.last_backup_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    return row
