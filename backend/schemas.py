from __future__ import annotations
from typing import Optional, List, Any, Dict
from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel
from datetime import datetime, timezone


class CamelBase(BaseModel):
    """All API schemas inherit from this.
    Reads and writes JSON in camelCase so the existing frontend JS needs no changes."""
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,   # also accept snake_case input
        from_attributes=True,    # read from SQLAlchemy ORM objects
    )


# ── Auth ──────────────────────────────────────────────────────────────────────

TOKEN_EXPIRE_HOURS = 12


class LoginRequest(BaseModel):
    username: str
    password: str

class UserOut(CamelBase):
    id: int
    username: str
    display_name: Optional[str] = None
    role: str
    is_active: bool = True
    branch_id: Optional[int] = None

class UserCreate(CamelBase):
    username: str
    password: str
    display_name: Optional[str] = None
    role: str = "receptionist"
    branch_id: Optional[int] = None

class UserUpdate(CamelBase):
    display_name: Optional[str] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None
    password: Optional[str] = None
    branch_id: Optional[int] = None

class TokenResponse(BaseModel):
    token: str
    expiresIn: int = TOKEN_EXPIRE_HOURS * 3600
    user: Optional[UserOut] = None


# ── Settings ──────────────────────────────────────────────────────────────────

class SettingsOut(CamelBase):
    clinic_name: str
    clinic_address: Optional[str] = None
    clinic_phone: Optional[str] = None
    clinic_logo: Optional[str] = None
    currency: str
    low_stock_threshold: int
    expiry_alert_days: int
    default_followup_value: int
    default_followup_unit: str
    calendar_default_locale: str
    invoice_counter: int
    last_backup_at: Optional[datetime] = None
    sync_stale_days: int = 3

class SettingsUpdate(CamelBase):
    clinic_name: Optional[str] = None
    clinic_address: Optional[str] = None
    clinic_phone: Optional[str] = None
    clinic_logo: Optional[str] = None
    currency: Optional[str] = None
    low_stock_threshold: Optional[int] = None
    expiry_alert_days: Optional[int] = None
    default_followup_value: Optional[int] = None
    default_followup_unit: Optional[str] = None
    calendar_default_locale: Optional[str] = None
    invoice_counter: Optional[int] = None
    last_backup_at: Optional[datetime] = None
    sync_stale_days: Optional[int] = Field(None, ge=1, le=60)


# ── Owners ────────────────────────────────────────────────────────────────────

class OwnerIn(CamelBase):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    name: Optional[str] = None          # legacy / fallback; computed from first+last in router
    phone: Optional[str] = None
    second_phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    birth_date_iso: Optional[str] = None   # Jalali string "1370/05/15"
    referral_source: Optional[str] = None
    national_code: Optional[str] = None
    occupation: Optional[str] = None
    education: Optional[str] = None
    marital_status: Optional[str] = None
    gender: Optional[str] = None
    is_vip: bool = False
    vip_note: Optional[str] = None
    notes: Optional[str] = None

class OwnerOut(CamelBase):
    id: int
    file_number: Optional[str] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    name: str
    phone: Optional[str] = None
    second_phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    birth_date_iso: Optional[str] = None
    referral_source: Optional[str] = None
    national_code: Optional[str] = None
    occupation: Optional[str] = None
    education: Optional[str] = None
    marital_status: Optional[str] = None
    gender: Optional[str] = None
    is_vip: bool
    vip_note: Optional[str] = None
    notes: Optional[str] = None
    archived: bool
    archived_at_iso: Optional[str] = None
    created_at: datetime


# ── Pets ──────────────────────────────────────────────────────────────────────

class PetIn(CamelBase):
    name: str
    species: str
    breed: Optional[str] = None
    sex: Optional[str] = None
    birth_date_iso: Optional[str] = None
    age_years: Optional[int] = None
    age_months: Optional[int] = None
    weight_kg: Optional[str] = None
    neutered: bool = False
    surgery_history: bool = False
    microchip_id: Optional[str] = None
    microchip_date_iso: Optional[str] = None
    body_colors: List[str] = []
    eye_color: Optional[str] = None
    body_shape: Optional[str] = None
    behavior: Optional[str] = None
    how_acquired: Optional[str] = None
    residence_type: Optional[str] = None
    allergies: List[str] = []
    pre_existing_conditions: List[str] = []
    photo: Optional[str] = None
    owner_id: int

class PetOut(CamelBase):
    id: int
    name: str
    species: str
    breed: Optional[str] = None
    sex: Optional[str] = None
    birth_date_iso: Optional[str] = None
    age_years: Optional[int] = None
    age_months: Optional[int] = None
    weight_kg: Optional[str] = None
    neutered: bool
    surgery_history: bool
    microchip_id: Optional[str] = None
    microchip_date_iso: Optional[str] = None
    body_colors: List[str]
    eye_color: Optional[str] = None
    body_shape: Optional[str] = None
    behavior: Optional[str] = None
    how_acquired: Optional[str] = None
    residence_type: Optional[str] = None
    allergies: List[str]
    pre_existing_conditions: List[str]
    photo: Optional[str] = None
    owner_id: int
    archived: bool
    archived_at_iso: Optional[str] = None
    created_at_iso: str


# ── Services ──────────────────────────────────────────────────────────────────

class ServiceIn(CamelBase):
    name: str
    category: Optional[str] = None
    default_price: int = 0

class ServiceOut(CamelBase):
    id: int
    name: str
    category: Optional[str] = None
    default_price: int
    archived: bool
    archived_at: Optional[datetime] = None


# ── Symptoms ──────────────────────────────────────────────────────────────────

class SymptomIn(CamelBase):
    name: str

class SymptomOut(CamelBase):
    id: int
    name: str
    archived: bool
    archived_at: Optional[datetime] = None


# ── Drugs ─────────────────────────────────────────────────────────────────────

class DrugIn(CamelBase):
    name: str
    unit: Optional[str] = None
    default_price: int = 0

class DrugOut(CamelBase):
    id: int
    name: str
    unit: Optional[str] = None
    default_price: int
    archived: bool
    archived_at: Optional[datetime] = None


# ── Inventory ─────────────────────────────────────────────────────────────────

class InventoryCategoryIn(CamelBase):
    name: str

class InventoryCategoryOut(CamelBase):
    id: int
    name: str

class InventoryItemIn(CamelBase):
    name: str
    category_id: Optional[int] = None
    drug_id: Optional[int] = None
    quantity: int = Field(0, ge=0)
    unit_price: int = Field(0, ge=0)
    supplier: Optional[str] = None
    expiry_iso: Optional[str] = None
    unit_cost: Optional[int] = None
    reorder_level: Optional[int] = None
    reorder_qty: Optional[int] = None

class InventoryItemOut(CamelBase):
    id: int
    name: str
    category_id: Optional[int] = None
    drug_id: Optional[int] = None
    quantity: int
    unit_price: int
    supplier: Optional[str] = None
    expiry_iso: Optional[str] = None
    unit_cost: Optional[int] = None
    reorder_level: Optional[int] = None
    reorder_qty: Optional[int] = None
    archived: bool
    archived_at: Optional[datetime] = None
    total_quantity: Optional[int] = None          # clinic-wide; `quantity` is the requesting branch's
    by_branch: List[Dict[str, Any]] = []          # [{branchId, quantity}] once branches exist

class InventoryOut(BaseModel):
    categories: List[InventoryCategoryOut]
    items: List[InventoryItemOut]


# ── Appointments ──────────────────────────────────────────────────────────────

class AppointmentIn(CamelBase):
    pet_id: int
    date_iso: str
    duration_minutes: int = 30
    type: Optional[str] = None
    status: str = "Upcoming"
    reason: Optional[str] = None
    recurring: bool = False
    recurring_interval: Optional[str] = None

class AppointmentOut(CamelBase):
    id: int
    pet_id: int
    date_iso: str
    duration_minutes: int
    type: Optional[str] = None
    status: str
    reason: Optional[str] = None
    recurring: bool
    recurring_interval: Optional[str] = None
    branch_id: Optional[int] = None
    archived: bool
    archived_at_iso: Optional[str] = None


# ── Medical Records ───────────────────────────────────────────────────────────

class PrescriptionIn(CamelBase):
    drug_id: int
    dosage: Optional[str] = None
    frequency: Optional[str] = None
    duration: Optional[str] = None
    note: Optional[str] = None

class PrescriptionOut(CamelBase):
    id: int
    drug_id: int
    dosage: Optional[str] = None
    frequency: Optional[str] = None
    duration: Optional[str] = None
    note: Optional[str] = None

class MedicalRecordIn(CamelBase):
    pet_id: int
    appointment_id: Optional[int] = None
    date_iso: str
    symptoms: List[int] = []          # list of symptom IDs
    diagnosis: Optional[str] = None
    prescriptions: List[PrescriptionIn] = []
    followup_value: Optional[int] = None
    followup_unit: Optional[str] = None
    followup_date_iso: Optional[str] = None
    line_items: Dict[str, Any] = {}

class MedicalRecordOut(CamelBase):
    id: int
    pet_id: int
    appointment_id: Optional[int] = None
    date_iso: str
    symptoms: List[int]               # list of symptom IDs
    diagnosis: Optional[str] = None
    prescriptions: List[PrescriptionOut]
    followup_value: Optional[int] = None
    followup_unit: Optional[str] = None
    followup_date_iso: Optional[str] = None
    line_items: Dict[str, Any] = {}
    archived: bool
    archived_at_iso: Optional[str] = None


# ── Invoices ──────────────────────────────────────────────────────────────────

class LineItemIn(CamelBase):
    type: str                          # "service" | "drug"
    ref_id: Optional[int] = None
    name: str
    qty: int = Field(1, ge=1)
    unit_price: int = Field(0, ge=0)

class LineItemOut(CamelBase):
    id: int
    type: str
    ref_id: Optional[int] = None
    name: str
    qty: int
    unit_price: int

class DiscountIn(CamelBase):
    type: Optional[str] = None         # "fixed" | "percent"
    value: int = 0


class EstimateIn(CamelBase):
    pet_id: int
    owner_id: Optional[int] = None
    date_iso: str
    line_items: List[Dict[str, Any]] = []
    discount: DiscountIn = DiscountIn()
    grand_total: int = 0
    notes: Optional[str] = None
    status: str = "draft"

class EstimateOut(CamelBase):
    id: int
    number: Optional[str] = None
    pet_id: int
    owner_id: Optional[int] = None
    date_iso: str
    line_items: List[Dict[str, Any]] = []
    discount_type: Optional[str] = None
    discount_value: int = 0
    grand_total: int = 0
    notes: Optional[str] = None
    status: str = "draft"
    converted_invoice_id: Optional[int] = None
    archived: bool = False
    archived_at_iso: Optional[str] = None

class InvoiceIn(CamelBase):
    pet_id: int
    owner_id: int
    appointment_id: Optional[int] = None
    record_id: Optional[int] = None
    date_iso: str
    line_items: List[LineItemIn] = []
    discount: DiscountIn = DiscountIn()
    grand_total: int = 0
    payment_status: str = "Unpaid"
    amount_paid: int = 0
    balance: int = 0
    vet: Optional[str] = None
    payment_method: Optional[str] = None   # method for any payment change made in the editor

class InvoiceOut(CamelBase):
    id: int
    invoice_number: str
    pet_id: int
    owner_id: int
    appointment_id: Optional[int] = None
    record_id: Optional[int] = None
    date_iso: str
    line_items: List[LineItemOut]
    discount_type: Optional[str] = None
    discount_value: int
    grand_total: int
    payment_status: str
    amount_paid: int
    balance: int
    vet: Optional[str] = None
    branch_id: Optional[int] = None
    archived: bool
    archived_at_iso: Optional[str] = None


# ── Vaccines ──────────────────────────────────────────────────────────────────

class VaccineIn(CamelBase):
    pet_id: int
    name: str
    batch_number: Optional[str] = None
    date_given_iso: str
    next_due_iso: Optional[str] = None
    administered_by: Optional[str] = None
    notes: Optional[str] = None

class VaccineOut(CamelBase):
    id: int
    pet_id: int
    name: str
    batch_number: Optional[str] = None
    date_given_iso: str
    next_due_iso: Optional[str] = None
    administered_by: Optional[str] = None
    notes: Optional[str] = None
    archived: bool
    archived_at_iso: Optional[str] = None
    created_at_iso: str


# ── Laboratory ────────────────────────────────────────────────────────────────

class LabResultIn(CamelBase):
    pet_id: int
    test_type: str
    result_date_iso: str
    time: Optional[str] = None
    data: Dict[str, Any] = {}

class LabResultOut(CamelBase):
    id: int
    pet_id: int
    test_type: str
    result_date_iso: str
    time: Optional[str] = None
    data: Dict[str, Any] = {}
    created_at_iso: str
    updated_at_iso: str


# ── Department records ────────────────────────────────────────────────────────

class DeptRecordIn(CamelBase):
    pet_id: int
    department: str
    record_date_iso: str
    time: Optional[str] = None
    data: Dict[str, Any] = {}

class DeptRecordOut(CamelBase):
    id: int
    pet_id: int
    department: str
    record_date_iso: str
    time: Optional[str] = None
    data: Dict[str, Any] = {}
    created_at_iso: str
    updated_at_iso: str


# ── Pet Shop orders ───────────────────────────────────────────────────────────

class PetshopOrderIn(CamelBase):
    date_iso: str
    time: Optional[str] = None
    customer_name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    pet: Optional[str] = None
    products: List[Dict[str, Any]] = []
    shipping: int = 0
    discount: int = 0
    loss: int = 0
    wholesale: bool = False
    paid: bool = False
    shipped: bool = False
    notes: Optional[str] = None

class PetshopOrderOut(CamelBase):
    id: int
    date_iso: str
    time: Optional[str] = None
    customer_name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    pet: Optional[str] = None
    products: List[Dict[str, Any]] = []
    shipping: int = 0
    discount: int = 0
    loss: int = 0
    wholesale: bool = False
    paid: bool = False
    shipped: bool = False
    notes: Optional[str] = None
    archived: bool = False
    archived_at_iso: Optional[str] = None
    created_at_iso: str


# ── Activity Log ──────────────────────────────────────────────────────────────

class ActivityLogIn(CamelBase):
    action: str
    message: str = ""
    ref_type: Optional[str] = None
    ref_id: Optional[int] = None

class ActivityLogOut(CamelBase):
    id: int
    timestamp: datetime

    @field_validator("timestamp")
    @classmethod
    def _utc(cls, v: datetime) -> datetime:
        # Stored as naive UTC; mark it so the browser shows local (Tehran) time.
        return v.replace(tzinfo=timezone.utc) if v.tzinfo is None else v
    action: str
    message: str
    ref_type: Optional[str] = None
    ref_id: Optional[int] = None


# ── Reminders ─────────────────────────────────────────────────────────────────

class ReminderSettingsIO(CamelBase):
    enabled: bool = False
    provider: str = "disabled"
    default_channel: str = "sms"
    sender_line: Optional[str] = None
    vaccine_days_before: int = 3
    followup_days_before: int = 1
    appointment_hours_before: int = 24
    templates: Dict[str, str] = {}

class ReminderSettingsOut(ReminderSettingsIO):
    provider_ready: bool = False          # True only when a real gateway adapter is configured
    providers: List[Dict[str, Any]] = []  # [{key, label, implemented}]

class ReminderMessageIn(CamelBase):
    kind: str = "custom"
    channel: Optional[str] = None
    pet_id: Optional[int] = None
    owner_id: Optional[int] = None
    to_phone: Optional[str] = None
    ref_type: Optional[str] = None
    ref_id: Optional[int] = None
    due_iso: Optional[str] = None
    body: Optional[str] = None            # omitted → rendered from the kind's template

class ReminderMessageOut(CamelBase):
    id: int
    kind: str
    channel: str
    pet_id: Optional[int] = None
    owner_id: Optional[int] = None
    to_phone: Optional[str] = None
    ref_type: Optional[str] = None
    ref_id: Optional[int] = None
    due_iso: Optional[str] = None
    body: str
    status: str
    error: Optional[str] = None
    provider_ref: Optional[str] = None
    created_by: Optional[str] = None
    created_at_iso: str
    sent_at_iso: Optional[str] = None

class ReminderQueueIn(CamelBase):
    items: List[ReminderMessageIn]


# ── Hospitalization ───────────────────────────────────────────────────────────

class AdmissionIn(CamelBase):
    pet_id: int
    kind: str = "hospital"
    kennel: Optional[str] = None
    reason: Optional[str] = None
    attending: Optional[str] = None
    status: str = "admitted"
    admitted_at_iso: Optional[str] = None
    discharged_at_iso: Optional[str] = None
    discharge_notes: Optional[str] = None
    diet: Optional[str] = None
    critical: bool = False
    treatments: List[Dict[str, Any]] = []
    administrations: List[Dict[str, Any]] = []
    vitals: List[Dict[str, Any]] = []

class AdmissionOut(AdmissionIn):
    id: int
    branch_id: Optional[int] = None
    admitted_at_iso: str
    created_at_iso: str


# ── Attachments ───────────────────────────────────────────────────────────────

class AttachmentOut(CamelBase):
    id: int
    pet_id: int
    ref_type: Optional[str] = None
    ref_id: Optional[int] = None
    category: Optional[str] = None
    title: Optional[str] = None
    filename: str
    mime: Optional[str] = None
    size_bytes: Optional[int] = None
    uploaded_by: Optional[str] = None
    created_at_iso: str

class AttachmentUpdate(CamelBase):
    category: Optional[str] = None
    title: Optional[str] = None


# ── Templates ─────────────────────────────────────────────────────────────────

class RecordTemplateIn(CamelBase):
    scope: str = "snippet"
    name: str
    shortcut: Optional[str] = None
    body: Optional[str] = None
    fields: Dict[str, Any] = {}

class RecordTemplateOut(RecordTemplateIn):
    id: int
    created_at_iso: str


# ── Controlled drugs ──────────────────────────────────────────────────────────

class ControlledDrugIn(CamelBase):
    drug_name: str
    unit: str = "ml"
    kind: str
    quantity: str
    pet_id: Optional[int] = None
    batch_number: Optional[str] = None
    supplier: Optional[str] = None
    witness: Optional[str] = None
    note: Optional[str] = None
    at_iso: Optional[str] = None

class ControlledDrugOut(ControlledDrugIn):
    id: int
    recorded_by: Optional[str] = None
    at_iso: str


# ── Patient alerts ────────────────────────────────────────────────────────────

class PatientAlertIn(CamelBase):
    pet_id: int
    kind: str = "other"
    text: str
    severity: str = "warn"
    active: bool = True

class PatientAlertOut(PatientAlertIn):
    id: int
    created_at_iso: str


# ── Purchasing & stock ────────────────────────────────────────────────────────

class SupplierIn(CamelBase):
    name: str
    contact: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    notes: Optional[str] = None

class SupplierOut(SupplierIn):
    id: int
    archived: bool
    created_at_iso: str

class PurchaseOrderIn(CamelBase):
    supplier_id: Optional[int] = None
    lines: List[Dict[str, Any]] = []
    expected_iso: Optional[str] = None
    notes: Optional[str] = None

class PurchaseOrderOut(PurchaseOrderIn):
    id: int
    number: str
    status: str
    ordered_at_iso: Optional[str] = None
    created_by: Optional[str] = None
    created_at_iso: str
    branch_id: Optional[int] = None

class ReceiveLine(CamelBase):
    item_id: int
    qty: int
    batch_number: Optional[str] = None
    expiry_iso: Optional[str] = None
    unit_cost: Optional[int] = None

class ReceiveIn(CamelBase):
    lines: List[ReceiveLine]

class StockLotOut(CamelBase):
    id: int
    item_id: int
    po_id: Optional[int] = None
    batch_number: Optional[str] = None
    expiry_iso: Optional[str] = None
    quantity: int
    unit_cost: int
    received_by: Optional[str] = None
    received_at_iso: str
    branch_id: Optional[int] = None

class StockMovementOut(CamelBase):
    id: int
    item_id: int
    delta: int
    reason: str
    ref_type: Optional[str] = None
    ref_id: Optional[int] = None
    note: Optional[str] = None
    by: Optional[str] = None
    at_iso: str
    branch_id: Optional[int] = None

class StockTakeOut(CamelBase):
    id: int
    status: str
    lines: List[Dict[str, Any]] = []
    notes: Optional[str] = None
    created_by: Optional[str] = None
    created_at_iso: str
    finalized_at_iso: Optional[str] = None
    branch_id: Optional[int] = None

class StockTransferLine(CamelBase):
    item_id: int
    qty: int

class StockTransferIn(CamelBase):
    from_branch_id: int
    to_branch_id: int
    lines: List[StockTransferLine]
    note: Optional[str] = None

class StockTransferOut(CamelBase):
    id: int
    number: str
    from_branch_id: int
    to_branch_id: int
    lines: List[Dict[str, Any]] = []
    note: Optional[str] = None
    by: Optional[str] = None
    at_iso: str

class StockTakeUpdate(CamelBase):
    lines: List[Dict[str, Any]]
    notes: Optional[str] = None


# ── Payments & daily close ────────────────────────────────────────────────────

class PaymentIn(CamelBase):
    invoice_id: Optional[int] = None
    owner_id: Optional[int] = None
    kind: str = "payment"
    method: str = "cash"
    amount: int
    reference: Optional[str] = None
    note: Optional[str] = None
    at_iso: Optional[str] = None

class PaymentOut(CamelBase):
    id: int
    invoice_id: Optional[int] = None
    owner_id: Optional[int] = None
    kind: str
    method: str
    amount: int
    reference: Optional[str] = None
    note: Optional[str] = None
    by: Optional[str] = None
    at_iso: str
    voided: bool
    branch_id: Optional[int] = None

class DayCloseIn(CamelBase):
    day_iso: str
    counted_cash: int
    notes: Optional[str] = None

class DayCloseOut(CamelBase):
    id: int
    day_iso: str
    branch_id: Optional[int] = None
    totals: Dict[str, Any] = {}
    expected_cash: int
    counted_cash: int
    difference: int
    notes: Optional[str] = None
    closed_by: Optional[str] = None
    closed_at_iso: str
