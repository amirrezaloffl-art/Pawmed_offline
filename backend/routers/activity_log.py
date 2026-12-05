from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime, timezone
from database import get_db
from models import ActivityLog
from schemas import ActivityLogIn, ActivityLogOut
from auth import require_auth

router = APIRouter(prefix="/api/activity-log", tags=["activity-log"], dependencies=[Depends(require_auth)])


@router.get("", response_model=List[ActivityLogOut])
def list_activity(limit: int = 50, db: Session = Depends(get_db)):
    return (
        db.query(ActivityLog)
        .order_by(ActivityLog.timestamp.desc())
        .limit(limit)
        .all()
    )


@router.post("", response_model=ActivityLogOut, status_code=status.HTTP_201_CREATED)
def create_activity(body: ActivityLogIn, db: Session = Depends(get_db)):
    row = ActivityLog(
        timestamp=datetime.now(timezone.utc),
        action=body.action,
        message=body.message or "",
        ref_type=body.ref_type,
        ref_id=body.ref_id,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row
