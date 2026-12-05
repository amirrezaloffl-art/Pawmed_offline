from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime, timezone
from database import get_db
from models import Pet
from schemas import PetIn, PetOut
from auth import require_auth

router = APIRouter(prefix="/api/pets", tags=["pets"], dependencies=[Depends(require_auth)])


@router.get("", response_model=List[PetOut])
def list_pets(archived: Optional[bool] = None, db: Session = Depends(get_db)):
    q = db.query(Pet)
    if archived is None:
        q = q.filter(Pet.archived == False)
    elif archived:
        q = q.filter(Pet.archived == True)
    return q.order_by(Pet.name).all()


@router.get("/{pet_id}", response_model=PetOut)
def get_pet(pet_id: int, db: Session = Depends(get_db)):
    row = db.get(Pet, pet_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pet not found")
    return row


@router.post("", response_model=PetOut, status_code=status.HTTP_201_CREATED)
def create_pet(body: PetIn, db: Session = Depends(get_db)):
    data = body.model_dump(by_alias=False)
    row = Pet(**data)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/{pet_id}", response_model=PetOut)
def update_pet(pet_id: int, body: PetIn, db: Session = Depends(get_db)):
    row = db.get(Pet, pet_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pet not found")
    for field, value in body.model_dump(exclude_unset=True, by_alias=False).items():
        setattr(row, field, value)
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{pet_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_pet(pet_id: int, db: Session = Depends(get_db)):
    row = db.get(Pet, pet_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pet not found")
    row.archived = True
    row.archived_at_iso = datetime.now(timezone.utc).isoformat()
    db.commit()


@router.post("/{pet_id}/restore", response_model=PetOut)
def restore_pet(pet_id: int, db: Session = Depends(get_db)):
    row = db.get(Pet, pet_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pet not found")
    row.archived = False
    row.archived_at_iso = None
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{pet_id}/permanent", status_code=status.HTTP_204_NO_CONTENT)
def delete_pet_permanent(pet_id: int, db: Session = Depends(get_db)):
    row = db.get(Pet, pet_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pet not found")
    # A patient with history stays archived: deleting would orphan (or break) its
    # appointments, records and invoices, and SQLite may reuse the id for a new pet.
    from sqlalchemy import text
    from models import Base
    for t in Base.metadata.sorted_tables:
        if t.name != "pets" and "pet_id" in t.c:
            if db.execute(text(f"SELECT 1 FROM {t.name} WHERE pet_id = :p LIMIT 1"), {"p": pet_id}).first():
                raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                                    detail="This patient has history (visits, invoices or records) — it can stay archived but can't be deleted")
    db.delete(row)
    db.commit()
