from datetime import datetime
from sqlalchemy import (
    Column, Integer, BigInteger, String, Boolean,
    Text, ForeignKey, DateTime, JSON, Table, UniqueConstraint
)
from sqlalchemy.orm import relationship, DeclarativeBase


class Base(DeclarativeBase):
    pass


# ── Users ─────────────────────────────────────────────────────────────────────

class User(Base):
    __tablename__ = "users"

    id            = Column(Integer, primary_key=True, autoincrement=True)
    username      = Column(String(100), nullable=False, unique=True)
    password_hash = Column(String(200), nullable=False)
    is_active     = Column(Boolean, nullable=False, default=True)
    role          = Column(String(30), nullable=False, default="admin")  # admin | vet | nurse | receptionist
    display_name  = Column(String(120))
    branch_id     = Column(Integer)   # home branch (multi-branch clinics)


# ── Settings (single row, id always = 1) ─────────────────────────────────────

class Settings(Base):
    __tablename__ = "settings"

    id                      = Column(Integer, primary_key=True, default=1)
    clinic_name             = Column(String(200), nullable=False, default="PawMed Veterinary Clinic")
    clinic_address          = Column(Text)
    clinic_phone            = Column(String(50))
    clinic_logo             = Column(Text)            # base64 data URL
    currency                = Column(String(20),  nullable=False, default="Toman")
    low_stock_threshold     = Column(Integer,     nullable=False, default=10)
    expiry_alert_days       = Column(Integer,     nullable=False, default=30)
    default_followup_value  = Column(Integer,     nullable=False, default=1)
    default_followup_unit   = Column(String(20),  nullable=False, default="week")
    calendar_default_locale = Column(String(10),  nullable=False, default="jalali")
    invoice_counter         = Column(Integer,     nullable=False, default=1054)
    last_backup_at          = Column(DateTime(timezone=True))
    sync_stale_days         = Column(Integer,     nullable=False, default=3)   # warn when a desktop hasn't synced this long


# ── Owners ────────────────────────────────────────────────────────────────────

class Owner(Base):
    __tablename__ = "owners"

    id              = Column(Integer, primary_key=True, autoincrement=True)
    file_number     = Column(String(20), unique=True, index=True)
    first_name      = Column(String(100))
    last_name       = Column(String(100))
    name            = Column(String(200), nullable=False)   # computed: first + last
    phone           = Column(String(50))
    second_phone    = Column(String(50))
    email           = Column(String(200))
    address         = Column(Text)
    birth_date_iso  = Column(String(30))    # stored as Jalali "1370/05/15"
    referral_source = Column(String(100))
    national_code   = Column(String(20))
    occupation      = Column(String(100))
    education       = Column(String(100))
    marital_status  = Column(String(50))
    gender          = Column(String(20))
    is_vip          = Column(Boolean, nullable=False, default=False)
    vip_note        = Column(String(200))
    notes           = Column(Text)
    archived        = Column(Boolean, nullable=False, default=False)
    archived_at_iso = Column(String(50))
    created_at      = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

    pets     = relationship("Pet", back_populates="owner")
    invoices = relationship("Invoice", back_populates="owner")


# ── Pets ──────────────────────────────────────────────────────────────────────

class Pet(Base):
    __tablename__ = "pets"

    id                      = Column(Integer, primary_key=True, autoincrement=True)
    name                    = Column(String(200), nullable=False)
    species                 = Column(String(50),  nullable=False)
    breed                   = Column(String(100))
    sex                     = Column(String(20))
    birth_date_iso          = Column(String(30))    # ISO "2019-06-15"
    age_years               = Column(Integer)
    age_months              = Column(Integer)
    weight_kg               = Column(String(20))    # stored as string to avoid float rounding
    neutered                = Column(Boolean, nullable=False, default=False)
    surgery_history         = Column(Boolean, nullable=False, default=False)
    microchip_id            = Column(String(50))
    microchip_date_iso      = Column(String(30))
    body_colors             = Column(JSON, nullable=False, default=list)
    eye_color               = Column(String(50))
    body_shape              = Column(String(50))
    behavior                = Column(String(50))
    how_acquired            = Column(String(50))
    residence_type          = Column(String(50))
    allergies               = Column(JSON, nullable=False, default=list)
    pre_existing_conditions = Column(JSON, nullable=False, default=list)
    photo                   = Column(Text)           # base64 data URL
    owner_id                = Column(Integer, ForeignKey("owners.id"), nullable=False)
    archived                = Column(Boolean, nullable=False, default=False)
    archived_at_iso         = Column(String(50))
    created_at_iso          = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())

    owner           = relationship("Owner", back_populates="pets")
    appointments    = relationship("Appointment", back_populates="pet")
    medical_records = relationship("MedicalRecord", back_populates="pet")
    invoices        = relationship("Invoice", back_populates="pet")
    vaccines        = relationship("Vaccine", back_populates="pet")


# ── Managed lists ─────────────────────────────────────────────────────────────

class Service(Base):
    __tablename__ = "services"

    id            = Column(Integer, primary_key=True, autoincrement=True)
    name          = Column(String(200), nullable=False)
    category      = Column(String(100))
    default_price = Column(BigInteger, nullable=False, default=0)
    archived      = Column(Boolean, nullable=False, default=False)
    archived_at   = Column(DateTime(timezone=True))


class Symptom(Base):
    __tablename__ = "symptoms"

    id          = Column(Integer, primary_key=True, autoincrement=True)
    name        = Column(String(200), nullable=False)
    archived    = Column(Boolean, nullable=False, default=False)
    archived_at = Column(DateTime(timezone=True))


class Drug(Base):
    __tablename__ = "drugs"

    id            = Column(Integer, primary_key=True, autoincrement=True)
    name          = Column(String(200), nullable=False)
    unit          = Column(String(50))
    default_price = Column(BigInteger, nullable=False, default=0)
    archived      = Column(Boolean, nullable=False, default=False)
    archived_at   = Column(DateTime(timezone=True))


# ── Inventory ─────────────────────────────────────────────────────────────────

class InventoryCategory(Base):
    __tablename__ = "inventory_categories"

    id    = Column(Integer, primary_key=True, autoincrement=True)
    name  = Column(String(200), nullable=False)
    items = relationship("InventoryItem", back_populates="category")


class InventoryItem(Base):
    __tablename__ = "inventory_items"

    id           = Column(Integer, primary_key=True, autoincrement=True)
    name         = Column(String(200), nullable=False)
    category_id  = Column(Integer, ForeignKey("inventory_categories.id"))
    drug_id      = Column(Integer, ForeignKey("drugs.id"))
    quantity     = Column(Integer,     nullable=False, default=0)
    unit_price   = Column(BigInteger,  nullable=False, default=0)
    supplier     = Column(String(200))
    expiry_iso   = Column(String(30))   # "2026-12-31"
    unit_cost     = Column(BigInteger)   # last purchase cost
    reorder_level = Column(Integer)      # reorder when quantity <= this (None → clinic threshold)
    reorder_qty   = Column(Integer)      # suggested order quantity
    archived     = Column(Boolean, nullable=False, default=False)
    archived_at  = Column(DateTime(timezone=True))

    category = relationship("InventoryCategory", back_populates="items")
    drug     = relationship("Drug")


# ── Appointments ──────────────────────────────────────────────────────────────

class Appointment(Base):
    __tablename__ = "appointments"

    id                 = Column(Integer, primary_key=True, autoincrement=True)
    pet_id             = Column(Integer, ForeignKey("pets.id"), nullable=False)
    date_iso           = Column(String(30), nullable=False)  # "2026-05-07T09:00:00"
    duration_minutes   = Column(Integer, nullable=False, default=30)
    type               = Column(String(100))
    status             = Column(String(50), nullable=False, default="Upcoming")
    reason             = Column(Text)
    recurring          = Column(Boolean, nullable=False, default=False)
    recurring_interval = Column(String(50))
    branch_id          = Column(Integer)
    archived           = Column(Boolean, nullable=False, default=False)
    archived_at_iso    = Column(String(50))

    pet            = relationship("Pet", back_populates="appointments")
    medical_record = relationship("MedicalRecord", back_populates="appointment", uselist=False)


# ── Medical Records ───────────────────────────────────────────────────────────

# Many-to-many: record ↔ symptom
record_symptoms = Table(
    "record_symptoms",
    Base.metadata,
    Column("record_id",  Integer, ForeignKey("medical_records.id", ondelete="CASCADE"), primary_key=True),
    Column("symptom_id", Integer, ForeignKey("symptoms.id"),                            primary_key=True),
)


class MedicalRecord(Base):
    __tablename__ = "medical_records"

    id                = Column(Integer, primary_key=True, autoincrement=True)
    pet_id            = Column(Integer, ForeignKey("pets.id"), nullable=False)
    appointment_id    = Column(Integer, ForeignKey("appointments.id"))
    date_iso          = Column(String(30), nullable=False)  # "2026-05-07"
    diagnosis         = Column(Text)
    followup_value    = Column(Integer)
    followup_unit     = Column(String(20))
    followup_date_iso = Column(String(30))
    line_items        = Column(JSON, nullable=False, default=dict)  # { services:[…], consumables:[…] }
    archived          = Column(Boolean, nullable=False, default=False)
    archived_at_iso   = Column(String(50))

    pet           = relationship("Pet", back_populates="medical_records")
    appointment   = relationship("Appointment", back_populates="medical_record")
    symptoms      = relationship("Symptom", secondary=record_symptoms)
    prescriptions = relationship("Prescription", back_populates="record", cascade="all, delete-orphan")


class Prescription(Base):
    __tablename__ = "prescriptions"

    id        = Column(Integer, primary_key=True, autoincrement=True)
    record_id = Column(Integer, ForeignKey("medical_records.id", ondelete="CASCADE"), nullable=False)
    drug_id   = Column(Integer, ForeignKey("drugs.id"), nullable=False)
    dosage    = Column(String(200))
    frequency = Column(String(100))
    duration  = Column(String(100))
    note      = Column(Text)

    record = relationship("MedicalRecord", back_populates="prescriptions")
    drug   = relationship("Drug")


# ── Invoices ──────────────────────────────────────────────────────────────────

class Invoice(Base):
    __tablename__ = "invoices"

    id             = Column(Integer, primary_key=True, autoincrement=True)
    invoice_number = Column(String(50), nullable=False, unique=True)  # "INV-1055"
    pet_id         = Column(Integer, ForeignKey("pets.id"),             nullable=False)
    owner_id       = Column(Integer, ForeignKey("owners.id"),           nullable=False)
    appointment_id = Column(Integer, ForeignKey("appointments.id"))
    record_id      = Column(Integer, ForeignKey("medical_records.id"))
    date_iso       = Column(String(30), nullable=False)
    discount_type  = Column(String(20))                        # "fixed" | "percent"
    discount_value = Column(BigInteger, nullable=False, default=0)
    grand_total    = Column(BigInteger, nullable=False, default=0)
    payment_status = Column(String(20), nullable=False, default="Unpaid")
    amount_paid    = Column(BigInteger, nullable=False, default=0)
    balance        = Column(BigInteger, nullable=False, default=0)
    vet            = Column(String(120))   # attending vet (revenue-by-vet reports)
    branch_id      = Column(Integer)
    archived       = Column(Boolean, nullable=False, default=False)
    archived_at_iso = Column(String(50))

    pet        = relationship("Pet",   back_populates="invoices")
    owner      = relationship("Owner", back_populates="invoices")
    line_items = relationship("InvoiceLineItem", back_populates="invoice", cascade="all, delete-orphan")


class InvoiceLineItem(Base):
    __tablename__ = "invoice_line_items"

    id         = Column(Integer, primary_key=True, autoincrement=True)
    invoice_id = Column(Integer, ForeignKey("invoices.id", ondelete="CASCADE"), nullable=False)
    type       = Column(String(20), nullable=False)   # "service" | "drug"
    ref_id     = Column(Integer)
    name       = Column(String(200), nullable=False)
    qty        = Column(Integer,    nullable=False, default=1)
    unit_price = Column(BigInteger, nullable=False, default=0)

    invoice = relationship("Invoice", back_populates="line_items")


class Estimate(Base):
    __tablename__ = "estimates"

    id              = Column(Integer, primary_key=True, autoincrement=True)
    number          = Column(String(50))                       # "EST-12"
    pet_id          = Column(Integer, ForeignKey("pets.id"),   nullable=False)
    owner_id        = Column(Integer, ForeignKey("owners.id"))
    date_iso        = Column(String(30), nullable=False)
    line_items      = Column(JSON, nullable=False, default=list)  # [{type,refId,name,qty,unitPrice}]
    discount_type   = Column(String(20))
    discount_value  = Column(BigInteger, nullable=False, default=0)
    grand_total     = Column(BigInteger, nullable=False, default=0)
    notes           = Column(Text)
    status          = Column(String(20), nullable=False, default="draft")  # draft|approved|declined|converted
    converted_invoice_id = Column(Integer)
    archived        = Column(Boolean, nullable=False, default=False)
    archived_at_iso = Column(String(50))
    created_at_iso  = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())


# ── Vaccines ──────────────────────────────────────────────────────────────────

class Vaccine(Base):
    __tablename__ = "vaccines"

    id               = Column(Integer, primary_key=True, autoincrement=True)
    pet_id           = Column(Integer, ForeignKey("pets.id"), nullable=False)
    name             = Column(String(200), nullable=False)
    batch_number     = Column(String(100))
    date_given_iso   = Column(String(30), nullable=False)
    next_due_iso     = Column(String(30))
    administered_by  = Column(String(200))
    notes            = Column(Text)
    archived         = Column(Boolean, nullable=False, default=False)
    archived_at_iso  = Column(String(50))
    created_at_iso   = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())

    pet = relationship("Pet", back_populates="vaccines")


# ── Laboratory ────────────────────────────────────────────────────────────────
# Generic, schema-driven store: one row per (pet, test_type, dated result).
# All test-specific fields live in the `data` JSON blob so a single table
# serves every lab tab (blood, urinalysis, other, fluid, culture, hormone,
# biopsy, pcr, patient).

class LabResult(Base):
    __tablename__ = "lab_results"

    id               = Column(Integer, primary_key=True, autoincrement=True)
    pet_id           = Column(Integer, ForeignKey("pets.id"), nullable=False)
    test_type        = Column(String(40), nullable=False)   # blood | urinalysis | ...
    result_date_iso  = Column(String(30), nullable=False)   # Jalali string, e.g. 1405/05/31
    time             = Column(String(10))                   # HH:MM
    data             = Column(JSON, nullable=False, default=dict)
    created_at_iso   = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())
    updated_at_iso   = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())


# ── Department records ────────────────────────────────────────────────────────
# Generic, schema-driven store for the single-form departments (surgery,
# internal, radiology, dental, …). One row per (pet, department, dated record);
# all department-specific fields live in the `data` JSON blob. Laboratory keeps
# its own table because it has per-tab sub-types.

class DeptRecord(Base):
    __tablename__ = "dept_records"

    id               = Column(Integer, primary_key=True, autoincrement=True)
    pet_id           = Column(Integer, ForeignKey("pets.id"), nullable=False)
    department       = Column(String(40), nullable=False)   # surgery | internal | ...
    record_date_iso  = Column(String(30), nullable=False)   # Jalali string
    time             = Column(String(10))                   # HH:MM
    data             = Column(JSON, nullable=False, default=dict)
    created_at_iso   = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())
    updated_at_iso   = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())


# ── Pet Shop orders ───────────────────────────────────────────────────────────
# Retail order management + profit tracking (modelled on the Appavet petshop).
# Profit = Σ (sellPrice − costPrice)·qty − discount − loss  (shipping is separate).

class PetshopOrder(Base):
    __tablename__ = "petshop_orders"

    id              = Column(Integer, primary_key=True, autoincrement=True)
    date_iso        = Column(String(30), nullable=False)   # ISO "YYYY-MM-DD"
    time            = Column(String(10))
    customer_name   = Column(String(200))
    phone           = Column(String(50))
    email           = Column(String(200))
    address         = Column(Text)
    pet             = Column(String(50))                   # dog | cat | other
    products        = Column(JSON, nullable=False, default=list)  # [{name, qty, sellPrice, costPrice}]
    shipping        = Column(BigInteger, nullable=False, default=0)
    discount        = Column(BigInteger, nullable=False, default=0)
    loss            = Column(BigInteger, nullable=False, default=0)
    wholesale       = Column(Boolean, nullable=False, default=False)  # wholesaler / other petshop
    paid            = Column(Boolean, nullable=False, default=False)
    shipped         = Column(Boolean, nullable=False, default=False)
    notes           = Column(Text)
    archived        = Column(Boolean, nullable=False, default=False)
    archived_at_iso = Column(String(50))
    created_at_iso  = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())


# ── Activity Log ──────────────────────────────────────────────────────────────

class ActivityLog(Base):
    __tablename__ = "activity_log"

    id           = Column(Integer, primary_key=True, autoincrement=True)
    timestamp    = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    action       = Column(String(100), nullable=False)
    message      = Column(Text, nullable=False)
    ref_type     = Column(String(50))
    ref_id       = Column(Integer)


# ── Reminders (SMS / WhatsApp) ────────────────────────────────────────────────
# Single-row config + an outbox of rendered messages. Sending goes through a
# provider adapter (reminders_providers.py); no gateway is connected yet, so
# messages are only queued/recorded until `enabled` + a real provider are set.

class ReminderSettings(Base):
    __tablename__ = "reminder_settings"

    id                   = Column(Integer, primary_key=True, default=1)
    enabled              = Column(Boolean, nullable=False, default=False)   # master switch — off
    provider             = Column(String(30), nullable=False, default="disabled")
    default_channel      = Column(String(20), nullable=False, default="sms")  # sms | whatsapp
    sender_line          = Column(String(50))
    vaccine_days_before  = Column(Integer, nullable=False, default=3)
    followup_days_before = Column(Integer, nullable=False, default=1)
    appointment_hours_before = Column(Integer, nullable=False, default=24)
    templates            = Column(JSON, nullable=False, default=dict)   # {kind: text}


class ReminderMessage(Base):
    __tablename__ = "reminder_messages"

    id             = Column(Integer, primary_key=True, autoincrement=True)
    kind           = Column(String(30), nullable=False)    # vaccine | followup | appointment | custom
    channel        = Column(String(20), nullable=False, default="sms")
    pet_id         = Column(Integer, ForeignKey("pets.id"))
    owner_id       = Column(Integer, ForeignKey("owners.id"))
    to_phone       = Column(String(50))
    ref_type       = Column(String(40))                    # vaccine | medical_record | dept_record | appointment
    ref_id         = Column(Integer)
    due_iso        = Column(String(30))
    body           = Column(Text, nullable=False)
    status         = Column(String(20), nullable=False, default="queued")  # queued | sent | failed | skipped
    error          = Column(Text)
    provider_ref   = Column(String(100))
    created_by     = Column(String(120))
    created_at_iso = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())
    sent_at_iso    = Column(String(50))


# ── Hospitalization ───────────────────────────────────────────────────────────

class Admission(Base):
    __tablename__ = "admissions"

    id               = Column(Integer, primary_key=True, autoincrement=True)
    pet_id           = Column(Integer, ForeignKey("pets.id"), nullable=False)
    kind             = Column(String(20), nullable=False, default="hospital")  # hospital | boarding
    kennel           = Column(String(40))
    reason           = Column(Text)
    attending        = Column(String(120))
    status           = Column(String(20), nullable=False, default="admitted")  # admitted | discharged
    admitted_at_iso  = Column(String(50), nullable=False)
    discharged_at_iso = Column(String(50))
    discharge_notes  = Column(Text)
    diet             = Column(Text)
    critical         = Column(Boolean, nullable=False, default=False)
    branch_id        = Column(Integer)
    treatments       = Column(JSON, nullable=False, default=list)  # [{id, name, dose, route, times:[HH:MM], notes}]
    administrations  = Column(JSON, nullable=False, default=list)  # [{treatmentId, scheduledIso, givenIso, by, note, skipped}]
    vitals           = Column(JSON, nullable=False, default=list)  # [{atIso, tempC, hr, rr, weightKg, pain, note, by}]
    created_at_iso   = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())


# ── Attachments ───────────────────────────────────────────────────────────────
# Files live on disk under the data folder; the row holds metadata only.

class Attachment(Base):
    __tablename__ = "attachments"

    id             = Column(Integer, primary_key=True, autoincrement=True)
    pet_id         = Column(Integer, ForeignKey("pets.id"), nullable=False)
    ref_type       = Column(String(40))          # dept_record | lab_result | medical_record | admission | None
    ref_id         = Column(Integer)
    category       = Column(String(40))          # xray | ultrasound | lab | photo | document | other
    title          = Column(String(200))
    filename       = Column(String(255), nullable=False)
    stored_name    = Column(String(255), nullable=False)
    mime           = Column(String(100))
    size_bytes     = Column(Integer)
    uploaded_by    = Column(String(120))
    created_at_iso = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())


# ── Record templates / quick text ─────────────────────────────────────────────

class RecordTemplate(Base):
    __tablename__ = "record_templates"

    id             = Column(Integer, primary_key=True, autoincrement=True)
    scope          = Column(String(40), nullable=False, default="snippet")  # snippet | internal | surgery | ...
    name           = Column(String(200), nullable=False)
    shortcut       = Column(String(40))
    body           = Column(Text)                 # snippet text
    fields         = Column(JSON, nullable=False, default=dict)  # department form prefill
    created_at_iso = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())


# ── Controlled-drug register ──────────────────────────────────────────────────

class ControlledDrugEntry(Base):
    __tablename__ = "controlled_drug_entries"

    id             = Column(Integer, primary_key=True, autoincrement=True)
    drug_name      = Column(String(200), nullable=False)
    unit           = Column(String(20), nullable=False, default="ml")
    kind           = Column(String(20), nullable=False)    # receive | dispense | waste | adjust
    quantity       = Column(String(20), nullable=False)    # string, like weights, to avoid float drift
    pet_id         = Column(Integer, ForeignKey("pets.id"))
    batch_number   = Column(String(100))
    supplier       = Column(String(200))
    witness        = Column(String(120))
    note           = Column(Text)
    recorded_by    = Column(String(120))
    at_iso         = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())


# ── Clinical alerts on a patient ──────────────────────────────────────────────

class PatientAlert(Base):
    __tablename__ = "patient_alerts"

    id             = Column(Integer, primary_key=True, autoincrement=True)
    pet_id         = Column(Integer, ForeignKey("pets.id"), nullable=False)
    kind           = Column(String(30), nullable=False, default="other")  # allergy | behavior | chronic | medical | other
    text           = Column(String(300), nullable=False)
    severity       = Column(String(20), nullable=False, default="warn")   # info | warn | danger
    active         = Column(Boolean, nullable=False, default=True)
    created_at_iso = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())


# ── Purchasing & stock ────────────────────────────────────────────────────────

class Supplier(Base):
    __tablename__ = "suppliers"

    id             = Column(Integer, primary_key=True, autoincrement=True)
    name           = Column(String(200), nullable=False)
    contact        = Column(String(120))
    phone          = Column(String(50))
    email          = Column(String(200))
    address        = Column(Text)
    notes          = Column(Text)
    archived       = Column(Boolean, nullable=False, default=False)
    created_at_iso = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())


class PurchaseOrder(Base):
    __tablename__ = "purchase_orders"

    id             = Column(Integer, primary_key=True, autoincrement=True)
    number         = Column(String(30), nullable=False)               # "PO-1"
    supplier_id    = Column(Integer, ForeignKey("suppliers.id"))
    status         = Column(String(20), nullable=False, default="draft")  # draft|ordered|partial|received|cancelled
    lines          = Column(JSON, nullable=False, default=list)       # [{itemId, name, qty, unitCost, receivedQty}]
    expected_iso   = Column(String(30))
    ordered_at_iso = Column(String(50))
    notes          = Column(Text)
    created_by     = Column(String(120))
    created_at_iso = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())
    branch_id      = Column(Integer)   # branch the goods are delivered to


class StockLot(Base):
    """One received batch of an item (from a purchase order or a manual receipt)."""
    __tablename__ = "stock_lots"

    id              = Column(Integer, primary_key=True, autoincrement=True)
    item_id         = Column(Integer, ForeignKey("inventory_items.id"), nullable=False)
    po_id           = Column(Integer, ForeignKey("purchase_orders.id"))
    batch_number    = Column(String(100))
    expiry_iso      = Column(String(30))
    quantity        = Column(Integer, nullable=False)
    unit_cost       = Column(BigInteger, nullable=False, default=0)
    received_by     = Column(String(120))
    received_at_iso = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())
    branch_id       = Column(Integer)


class StockMovement(Base):
    """Every change to an item's quantity, with why and who — the stock audit trail."""
    __tablename__ = "stock_movements"

    id         = Column(Integer, primary_key=True, autoincrement=True)
    item_id    = Column(Integer, ForeignKey("inventory_items.id"), nullable=False)
    delta      = Column(Integer, nullable=False)
    reason     = Column(String(30), nullable=False)    # receive | invoice | void | stocktake | adjust | transfer
    ref_type   = Column(String(40))
    ref_id     = Column(Integer)
    note       = Column(String(300))
    by         = Column(String(120))
    at_iso     = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())
    branch_id  = Column(Integer)   # branch whose stock changed (None before branches existed)


class StockTake(Base):
    __tablename__ = "stock_takes"

    id               = Column(Integer, primary_key=True, autoincrement=True)
    status           = Column(String(20), nullable=False, default="open")   # open | finalized
    lines            = Column(JSON, nullable=False, default=list)  # [{itemId, name, expected, counted}]
    notes            = Column(Text)
    created_by       = Column(String(120))
    created_at_iso   = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())
    finalized_at_iso = Column(String(50))
    branch_id        = Column(Integer)   # the branch being counted


class BranchStock(Base):
    """Quantity of an item held at one branch. Exists only once branches are set up;
    InventoryItem.quantity stays the clinic-wide total (= sum over branches)."""
    __tablename__ = "branch_stock"
    __table_args__ = (UniqueConstraint("item_id", "branch_id", name="ux_branch_stock"),)

    id        = Column(Integer, primary_key=True, autoincrement=True)
    item_id   = Column(Integer, ForeignKey("inventory_items.id", ondelete="CASCADE"), nullable=False, index=True)
    branch_id = Column(Integer, nullable=False)
    quantity  = Column(Integer, nullable=False, default=0)


class StockTransfer(Base):
    """Stock moved from one branch to another (done immediately; one movement out, one in)."""
    __tablename__ = "stock_transfers"

    id             = Column(Integer, primary_key=True, autoincrement=True)
    number         = Column(String(30), nullable=False)               # "ST-1"
    from_branch_id = Column(Integer, nullable=False)
    to_branch_id   = Column(Integer, nullable=False)
    lines          = Column(JSON, nullable=False, default=list)       # [{itemId, name, qty}]
    note           = Column(Text)
    by             = Column(String(120))
    at_iso         = Column(String(50), nullable=False)


# ── Payments & daily close ────────────────────────────────────────────────────

class Payment(Base):
    """Money in or out. amount > 0 = received, < 0 = refunded.
    kind: payment (against an invoice) | deposit (owner credit, no invoice) |
          refund | credit (pays an invoice from the owner's deposit balance)."""
    __tablename__ = "payments"

    id          = Column(Integer, primary_key=True, autoincrement=True)
    invoice_id  = Column(Integer, ForeignKey("invoices.id"))
    owner_id    = Column(Integer, ForeignKey("owners.id"))
    kind        = Column(String(20), nullable=False, default="payment")
    method      = Column(String(20), nullable=False, default="cash")   # cash | card | transfer | credit | other
    amount      = Column(BigInteger, nullable=False)
    reference   = Column(String(100))       # card slip / transfer tracking number
    note        = Column(String(300))
    by          = Column(String(120))
    at_iso      = Column(String(50), nullable=False)   # local "YYYY-MM-DDTHH:MM"
    voided      = Column(Boolean, nullable=False, default=False)
    branch_id   = Column(Integer)


class DayClose(Base):
    __tablename__ = "day_closes"

    id            = Column(Integer, primary_key=True, autoincrement=True)
    day_iso       = Column(String(10), nullable=False)          # one close per day per branch
    branch_id     = Column(Integer)
    totals        = Column(JSON, nullable=False, default=dict)   # {method: amount}
    expected_cash = Column(BigInteger, nullable=False, default=0)
    counted_cash  = Column(BigInteger, nullable=False, default=0)
    difference    = Column(BigInteger, nullable=False, default=0)
    notes         = Column(Text)
    closed_by     = Column(String(120))
    closed_at_iso = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())


# ── Audit trail ───────────────────────────────────────────────────────────────
# Written automatically by audit.py for every create / update / delete.

class AuditEntry(Base):
    __tablename__ = "audit_entries"

    id         = Column(Integer, primary_key=True, autoincrement=True)
    at_iso     = Column(String(50), nullable=False, index=True)
    actor      = Column(String(120))
    table_name = Column(String(60), nullable=False, index=True)
    row_id     = Column(Integer, index=True)
    action     = Column(String(10), nullable=False)     # create | update | delete
    label      = Column(String(200))
    changes    = Column(JSON, nullable=False, default=dict)   # {field: [old, new]}


# ── Branches ──────────────────────────────────────────────────────────────────
# Patients, owners and inventory are shared; appointments, invoices, payments,
# hospital stays and day closes belong to the branch where they happened.

class Branch(Base):
    __tablename__ = "branches"

    id             = Column(Integer, primary_key=True, autoincrement=True)
    name           = Column(String(120), nullable=False)
    address        = Column(Text)
    phone          = Column(String(50))
    active         = Column(Boolean, nullable=False, default=True)
    created_at_iso = Column(String(50), nullable=False, default=lambda: datetime.utcnow().isoformat())


BRANCHED_TABLES = ("appointments", "invoices", "payments", "admissions", "day_closes",
                   "purchase_orders", "stock_lots", "stock_movements", "stock_takes")
