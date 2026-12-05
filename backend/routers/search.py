"""Quick search for the front desk: patients, owners and invoices in one call."""
import re
from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from auth import require_auth
from database import get_db
from models import Invoice, Owner, Pet

router = APIRouter(prefix="/api/search", tags=["search"], dependencies=[Depends(require_auth)])

_FA = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


@router.get("")
def search(q: str = "", limit: int = 8, db: Session = Depends(get_db)):
    q = (q or "").translate(_FA).strip()
    if len(q) < 1:
        return {"pets": [], "owners": [], "invoices": []}
    like = f"%{q}%"
    digits = re.sub(r"\D", "", q)
    # Phones are stored in many formats (+98 912 661 5524, 0912-661…): compare digits only,
    # without the country (98 / 0098) or trunk (0) prefix.
    core = re.sub(r"^(0098|98|0)", "", digits)

    def bare(col):
        for ch in (" ", "-", "+", "(", ")", "."):
            col = func.replace(col, ch, "")
        return col

    owner_conds = [Owner.name.ilike(like), Owner.file_number.ilike(like), Owner.national_code.ilike(like), Owner.email.ilike(like)]
    if len(core) >= 3:
        owner_conds += [bare(Owner.phone).like(f"%{core}%"), bare(Owner.second_phone).like(f"%{core}%")]
    owners = db.query(Owner).filter(Owner.archived == False, or_(*owner_conds)).limit(limit).all()
    owner_ids = [o.id for o in owners]

    pets = (db.query(Pet).filter(Pet.archived == False,
                                 or_(Pet.name.ilike(like), Pet.microchip_id.ilike(like), Pet.breed.ilike(like),
                                     Pet.owner_id.in_(owner_ids) if owner_ids else False))
            .limit(limit * 2).all())
    owner_by_id = {o.id: o for o in db.query(Owner).filter(Owner.id.in_({p.owner_id for p in pets} | set(owner_ids))).all()}

    invoices = []
    if re.search(r"\d", q) or q.upper().startswith("INV"):
        invoices = (db.query(Invoice).filter(Invoice.archived == False, Invoice.invoice_number.ilike(like))
                    .order_by(Invoice.id.desc()).limit(limit).all())

    def owner_out(o):
        return {"id": o.id, "name": o.name, "phone": o.phone, "fileNumber": o.file_number,
                "petIds": [p.id for p in o.pets if not p.archived]}

    # Rank: name starts with the query first, then the rest.
    ql = q.lower()
    pets.sort(key=lambda p: (not (p.name or "").lower().startswith(ql), (p.name or "").lower()))
    return {
        "pets": [{"id": p.id, "name": p.name, "species": p.species, "breed": p.breed, "ownerId": p.owner_id,
                  "ownerName": owner_by_id.get(p.owner_id).name if owner_by_id.get(p.owner_id) else None,
                  "ownerPhone": owner_by_id.get(p.owner_id).phone if owner_by_id.get(p.owner_id) else None,
                  "microchipId": p.microchip_id} for p in pets[:limit]],
        "owners": [owner_out(o) for o in owners],
        "invoices": [{"id": i.id, "invoiceNumber": i.invoice_number, "petId": i.pet_id, "grandTotal": i.grand_total,
                      "balance": i.balance, "dateIso": i.date_iso} for i in invoices],
    }
