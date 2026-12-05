from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from database import get_db
from auth import require_role, current_user, hash_password
from models import User
from schemas import UserOut, UserCreate, UserUpdate

router = APIRouter(prefix="/api/users", tags=["users"])

ROLES = {"admin", "vet", "nurse", "receptionist"}


def _valid_role(role: str):
    if role not in ROLES:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Unknown role")


@router.get("", response_model=List[UserOut])
def list_users(_: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    return db.query(User).order_by(User.id).all()


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(body: UserCreate, _: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    uname = (body.username or "").strip()
    if not uname:
        raise HTTPException(status_code=422, detail="Username is required")
    if not body.password or len(body.password) < 4:
        raise HTTPException(status_code=422, detail="Password must be at least 4 characters")
    _valid_role(body.role)
    if db.query(User).filter(User.username == uname).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="That username is taken")
    row = User(
        username=uname,
        password_hash=hash_password(body.password),
        display_name=(body.display_name or None),
        role=body.role,
        branch_id=body.branch_id,
        is_active=True,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/{user_id}", response_model=UserOut)
def update_user(user_id: int, body: UserUpdate, actor: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    row = db.get(User, user_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if "branch_id" in body.model_fields_set:
        row.branch_id = body.branch_id
    if body.role is not None:
        _valid_role(body.role)
        # Don't let the last active admin be demoted.
        if row.role == "admin" and body.role != "admin" and _active_admins(db) <= 1:
            raise HTTPException(status_code=400, detail="There must be at least one admin")
        row.role = body.role
    if body.display_name is not None:
        row.display_name = body.display_name or None
    if body.is_active is not None:
        if not body.is_active and row.id == actor.id:
            raise HTTPException(status_code=400, detail="You can't deactivate yourself")
        if not body.is_active and row.role == "admin" and _active_admins(db) <= 1:
            raise HTTPException(status_code=400, detail="There must be at least one admin")
        row.is_active = body.is_active
    if body.password:
        if len(body.password) < 4:
            raise HTTPException(status_code=422, detail="Password must be at least 4 characters")
        row.password_hash = hash_password(body.password)

    db.commit()
    db.refresh(row)
    return row


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def deactivate_user(user_id: int, actor: User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    row = db.get(User, user_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if row.id == actor.id:
        raise HTTPException(status_code=400, detail="You can't deactivate yourself")
    if row.role == "admin" and _active_admins(db) <= 1:
        raise HTTPException(status_code=400, detail="There must be at least one admin")
    row.is_active = False
    db.commit()


def _active_admins(db: Session) -> int:
    return db.query(User).filter(User.role == "admin", User.is_active == True).count()
