from typing import List, Literal
from uuid import uuid4
from pathlib import Path
from datetime import datetime, timezone
import re
import hmac
import logging
import os
import sqlite3 
from backend.bahmni_client import (
    BahmniClient,
    BahmniConnectionError,
)
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from backend.emr_routes import router as emr_router
from backend.integration_routes import router as integration_router
from backend import rbac as _rbac
from backend.privacy import compute_aadhaar_hmac
from backend.region_id import extract_originating_centre, list_centres, parse_regional_identifier
from backend.patient_matching import match_patients


# AADHAAR NUMBER VALIDATION (Verhoeff checksum, as used by UIDAI)

_VERHOEFF_D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
    [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
    [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
    [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
]
_VERHOEFF_P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
    [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
    [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
]


def verhoeff_checksum_valid(number: str) -> bool:
    """Validate a 12-digit Aadhaar number's Verhoeff check digit."""
    checksum = 0
    for i, digit in enumerate(reversed(number)):
        checksum = _VERHOEFF_D[checksum][_VERHOEFF_P[i % 8][int(digit)]]
    return checksum == 0


# KIOSKSCONNECT API

app = FastAPI(
    title="KiosksConnect API",
    description="Connecting community healthcare kiosks to digital health records.",
    version="1.0.0",
)


app.include_router(emr_router)
app.include_router(integration_router)


logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("kiosksconnect")

_raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173",
)
ALLOWED_ORIGINS = [origin.strip() for origin in _raw_origins.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# DATABASE

# Keep the existing database filename to preserve registered demo records.
DATABASE_PATH = Path(__file__).resolve().parent / "sanjeevani.db"


def get_connection():
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def _remove_mobile_unique_constraint(connection: sqlite3.Connection) -> None:
    """One-time rebuild: older databases enforce UNIQUE on mobile; mobile is no
    longer the patient identifier (Aadhaar is), so family members sharing one
    phone must be able to register. SQLite cannot drop a column constraint
    in place, so the table is rebuilt without it.
    """
    row = connection.execute(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name='patients'"
    ).fetchone()
    if not row or "mobile TEXT NOT NULL UNIQUE" not in row["sql"]:
        return

    connection.execute("DROP TRIGGER IF EXISTS queue_new_patient")
    old_cols = [
        r["name"] for r in connection.execute("PRAGMA table_info(patients)").fetchall()
    ]
    # Renaming "patients" would otherwise make SQLite rewrite `visits`'s
    # FOREIGN KEY clause to point at the renamed table (modern ALTER TABLE
    # RENAME behavior); legacy_alter_table keeps that clause reading
    # "patients", so it still names the rebuilt table once created below.
    connection.execute("PRAGMA foreign_keys = OFF")
    connection.execute("PRAGMA legacy_alter_table = ON")
    try:
        connection.execute("ALTER TABLE patients RENAME TO patients_pre_mobile_unique")
        connection.execute(
            """
            CREATE TABLE patients (
                patient_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                age INTEGER NOT NULL,
                gender TEXT NOT NULL,
                mobile TEXT NOT NULL,
                village TEXT NOT NULL
            )
            """
        )
        for col_name, col_type in _PATIENT_COLUMN_MIGRATIONS:
            if col_name not in old_cols:
                continue
            connection.execute(f"ALTER TABLE patients ADD COLUMN {col_name} {col_type}")
        col_list = ", ".join(old_cols)
        connection.execute(
            f"INSERT INTO patients ({col_list}) SELECT {col_list} FROM patients_pre_mobile_unique"
        )
        connection.execute("DROP TABLE patients_pre_mobile_unique")
    finally:
        connection.execute("PRAGMA legacy_alter_table = OFF")
        connection.execute("PRAGMA foreign_keys = ON")


# Columns added to `patients` after the original release. Kept as a module
# constant so the one-time rebuild above can recreate the same extra columns
# an older database already had before copying its rows back in.
_PATIENT_COLUMN_MIGRATIONS = [
    ("dob", "TEXT"),
    ("aadhaar_last4", "TEXT"),
    ("abha_id", "TEXT"),
    ("abha_address", "TEXT"),
    ("id_source", "TEXT NOT NULL DEFAULT 'manual'"),
    ("first_name", "TEXT"),
    ("last_name", "TEXT"),
    ("hindi_name", "TEXT"),
    ("age_months", "INTEGER"),
    ("age_days", "INTEGER"),
    ("dob_estimated", "INTEGER NOT NULL DEFAULT 0"),
    ("house_street", "TEXT"),
    ("gram_panchayat", "TEXT"),
    ("tehsil", "TEXT"),
    ("district", "TEXT"),
    ("state", "TEXT"),
    ("father_husband_name", "TEXT"),
    ("caste", "TEXT"),
    ("patient_class", "TEXT"),
    ("education", "TEXT"),
    ("occupation", "TEXT"),
    ("blood_group", "TEXT"),
    ("secondary_contact", "TEXT"),
    ("telephone", "TEXT"),
    ("email", "TEXT"),
    ("smart_card_holder", "TEXT"),
    ("ayushman_id", "TEXT"),
    ("secondary_identifier", "TEXT"),
    ("aadhaar_number", "TEXT"),
    ("emr_identifier", "TEXT"),
    ("originating_centre", "TEXT"),
    ("aadhaar_hmac", "TEXT"),
    ("verification_status", "TEXT NOT NULL DEFAULT 'staff_confirmed'"),
    ("confirmed_by", "TEXT"),
    ("confirmed_at", "TEXT"),
]


def initialize_database():
    with get_connection() as connection:

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS patients (
                patient_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                age INTEGER NOT NULL,
                gender TEXT NOT NULL,
                mobile TEXT NOT NULL,
                village TEXT NOT NULL
            )
            """
        )

        _remove_mobile_unique_constraint(connection)

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS visits (
                visit_id TEXT PRIMARY KEY,
                patient_id TEXT NOT NULL,
                symptoms TEXT NOT NULL,
                temperature REAL,
                systolic_bp INTEGER,
                diastolic_bp INTEGER,
                pulse INTEGER,
                spo2 REAL,
                weight REAL,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,
                FOREIGN KEY (patient_id)
                    REFERENCES patients(patient_id)
            )
            """
        )

        existing_cols = {
            row["name"]
            for row in connection.execute("PRAGMA table_info(patients)").fetchall()
        }
        for col_name, col_type in _PATIENT_COLUMN_MIGRATIONS:
            if col_name not in existing_cols:
                connection.execute(f"ALTER TABLE patients ADD COLUMN {col_name} {col_type}")

        # Aadhaar is the patient identifier: one number maps to one person.
        # NULL is exempt (SQLite treats each NULL as distinct), so patients
        # registered without a captured Aadhaar number can still coexist.
        connection.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_patients_aadhaar_number "
            "ON patients(aadhaar_number)"
        )
        connection.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_patients_aadhaar_hmac "
            "ON patients(aadhaar_hmac)"
        )

        # Phase 2: configurable JSS healthcare centres (GAN, SHI, SEM, BAM)
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS centres (
                centre_code TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                id_prefix TEXT NOT NULL UNIQUE,
                role TEXT NOT NULL DEFAULT 'sub_centre',
                is_active INTEGER NOT NULL DEFAULT 1,
                bahmni_location_uuid TEXT
            )
            """
        )
        for c in list_centres():
            connection.execute(
                """
                INSERT OR IGNORE INTO centres (centre_code, name, id_prefix, role, is_active, bahmni_location_uuid)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    c["centre_code"],
                    c["name"],
                    c["id_prefix"],
                    c["role"],
                    1 if c.get("is_active", True) else 0,
                    c.get("bahmni_location_uuid") or None,
                ),
            )

        # Phase 2: multi-system patient identifiers (prevents cross-centre collisions)
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS patient_identifiers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                patient_id TEXT NOT NULL,
                system TEXT NOT NULL,
                region_prefix TEXT,
                numeric_part TEXT,
                full_identifier TEXT NOT NULL,
                originating_centre TEXT,
                is_primary INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                UNIQUE (system, full_identifier),
                FOREIGN KEY (patient_id) REFERENCES patients(patient_id)
            )
            """
        )

        visit_cols = {
            row["name"]
            for row in connection.execute("PRAGMA table_info(visits)").fetchall()
        }
        if "visiting_centre" not in visit_cols:
            connection.execute("ALTER TABLE visits ADD COLUMN visiting_centre TEXT")


        # Phase 3: field-level provenance distinguishing OCR-extracted vs staff-confirmed values
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS identity_field_provenance (
                provenance_id TEXT PRIMARY KEY,
                patient_id TEXT NOT NULL,
                field_name TEXT NOT NULL,
                ocr_value TEXT,
                ocr_confidence INTEGER,
                confirmed_value TEXT,
                was_corrected INTEGER NOT NULL DEFAULT 0,
                reviewed_by TEXT,
                reviewed_at TEXT NOT NULL,
                FOREIGN KEY (patient_id) REFERENCES patients(patient_id)
            )
            """
        )

        # Privacy migration: convert any legacy plaintext aadhaar_number rows to
        # keyed HMAC-SHA256 (`aadhaar_hmac`) + `aadhaar_last4`, then wipe plaintext.
        legacy_rows = connection.execute(
            "SELECT patient_id, aadhaar_number, aadhaar_last4 FROM patients "
            "WHERE aadhaar_number IS NOT NULL AND aadhaar_number != ''"
        ).fetchall()
        for lr in legacy_rows:
            raw_num = str(lr["aadhaar_number"]).strip()
            if re.fullmatch(r"\d{12}", raw_num):
                digest = compute_aadhaar_hmac(raw_num)
                last4 = lr["aadhaar_last4"] or raw_num[-4:]
                connection.execute(
                    "UPDATE patients SET aadhaar_hmac = ?, aadhaar_last4 = ?, aadhaar_number = NULL WHERE patient_id = ?",
                    (digest, last4, lr["patient_id"]),
                )

        # Recreate the EMR auto-enqueue trigger against the final table shape.
        # Needed here (not just in emr_sync's own init) because importing
        # backend.emr_routes above already ran emr_sync's module-level
        # initializer once, possibly before this table existed/was rebuilt.
        pass

        # Results pushed by diagnostic-machine adapters (serial/HL7 listeners,
        # file watchers, etc.). `visit_id` doubles as the lab sample ID: it is
        # generated when the visit is recorded, before the sample is sent to
        # the lab, so the same value can be printed/written as the sample's
        # barcode and later scanned by the analyzer to route results back here
        # with no manual matching.
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS lab_results (
                result_id TEXT PRIMARY KEY,
                visit_id TEXT NOT NULL,
                source_machine TEXT NOT NULL,
                test_code TEXT NOT NULL,
                test_name TEXT NOT NULL,
                value TEXT NOT NULL,
                unit TEXT,
                flag TEXT,
                reference_range TEXT,
                observed_at TEXT NOT NULL,
                received_at TEXT NOT NULL,
                raw_payload TEXT,
                FOREIGN KEY (visit_id) REFERENCES visits(visit_id)
            )
            """
        )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_lab_results_visit_id ON lab_results(visit_id)"
        )


    _rbac.DATABASE_PATH = DATABASE_PATH
    _rbac.initialize_security_tables(DATABASE_PATH)

initialize_database()
from backend.emr_sync import initialize_sync_queue as _reinit_sync_queue
_reinit_sync_queue()
_rbac.DATABASE_PATH = DATABASE_PATH
_rbac.initialize_security_tables(DATABASE_PATH)


# MODELS

class AttachmentItem(BaseModel):
    id: str
    name: str
    previewUrl: str | None = None


class ChatMessage(BaseModel):
    id: str
    role: Literal["assistant", "user"]
    content: str
    timestamp: str
    attachments: List[AttachmentItem] = Field(default_factory=list)


class ChatRequest(BaseModel):
    messages: List[ChatMessage]
    language: Literal["en", "hi"] = "en"


class ChatResponse(BaseModel):
    reply: str


class PatientCreate(BaseModel):
    name: str = Field(min_length=1)
    age: int = Field(ge=1, le=120)
    gender: Literal["male", "female", "other"]
    mobile: str = Field(pattern=r"^[6-9]\d{9}$")
    village: str = Field(min_length=1)
    dob: str | None = Field(default=None, max_length=20)
    aadhaar_last4: str | None = Field(default=None, pattern=r"^\d{4}$")
    abha_id: str | None = Field(default=None, pattern=r"^\d{2}-\d{4}-\d{4}-\d{4}$")
    abha_address: str | None = Field(default=None, max_length=100)
    id_source: Literal["manual", "ocr_aadhaar", "ocr_abha", "qr_scan"] = "manual"
    first_name: str | None = Field(default=None, max_length=100)
    last_name: str | None = Field(default=None, max_length=100)
    hindi_name: str | None = Field(default=None, max_length=100)
    age_months: int | None = Field(default=None, ge=0, le=11)
    age_days: int | None = Field(default=None, ge=0, le=30)
    dob_estimated: bool = False
    house_street: str | None = Field(default=None, max_length=200)
    gram_panchayat: str | None = Field(default=None, max_length=120)
    tehsil: str | None = Field(default=None, max_length=120)
    district: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=120)
    father_husband_name: str | None = Field(default=None, max_length=120)
    caste: str | None = Field(default=None, max_length=80)
    patient_class: str | None = Field(default=None, max_length=80)
    education: str | None = Field(default=None, max_length=100)
    occupation: str | None = Field(default=None, max_length=100)
    blood_group: str | None = Field(default=None, max_length=10)
    secondary_contact: str | None = Field(default=None, max_length=20)
    telephone: str | None = Field(default=None, max_length=20)
    email: str | None = Field(default=None, max_length=120)
    smart_card_holder: str | None = Field(default=None, max_length=20)
    ayushman_id: str | None = Field(default=None, max_length=60)
    secondary_identifier: str | None = Field(default=None, max_length=80)
    aadhaar_number: str | None = Field(default=None, pattern=r"^\d{12}$")
    staff_confirmed: bool = True
    reviewed_by: str | None = Field(default=None, max_length=100)
    ocr_snapshot: dict | None = None
    ocr_confidence: dict | None = None

    @field_validator("aadhaar_number")
    @classmethod
    def _validate_aadhaar_number(cls, value: str | None) -> str | None:
        if value is not None and not verhoeff_checksum_valid(value):
            raise ValueError("Aadhaar number failed checksum validation.")
        return value


class PatientResponse(PatientCreate):
    patient_id: str
    emr_identifier: str | None = None
    originating_centre: str | None = None
    verification_status: str | None = None
    confirmed_by: str | None = None
    confirmed_at: str | None = None


class IdentifierParseRequest(BaseModel):
    identifier: str = Field(min_length=1, max_length=64)


class PatientMatchRequest(BaseModel):
    regional_id: str | None = None
    patient_id: str | None = None
    name: str | None = None
    dob: str | None = None
    gender: str | None = None
    village: str | None = None
    mobile: str | None = None
    aadhaar_number: str | None = None
    threshold: float = Field(default=0.45, ge=0.1, le=1.0)
    limit: int = Field(default=10, ge=1, le=50)


class DuplicatePatientError(BaseModel):
    error: Literal["duplicate_aadhaar"] = "duplicate_aadhaar"
    message: str
    patient: PatientResponse


class VisitCreate(BaseModel):
    patient_id: str
    symptoms: str = Field(min_length=1)

    temperature: float | None = Field(default=None, ge=25, le=45)
    systolic_bp: int | None = Field(default=None, ge=40, le=300)
    diastolic_bp: int | None = Field(default=None, ge=20, le=200)
    pulse: int | None = Field(default=None, ge=20, le=250)
    spo2: float | None = Field(default=None, ge=50, le=100)
    weight: float | None = Field(default=None, gt=0, le=500)


class LabResultItem(BaseModel):
    test_code: str = Field(min_length=1)
    test_name: str = Field(min_length=1)
    value: str = Field(min_length=1)
    unit: str | None = None
    flag: str | None = None
    reference_range: str | None = None


class LabResultIngest(BaseModel):
    sample_id: str = Field(
        min_length=1,
        description="The visit ID, scanned from the barcode printed on the sample tube.",
    )
    source_machine: str = Field(min_length=1)
    observed_at: str | None = None
    raw_payload: str | None = None
    results: List[LabResultItem] = Field(min_length=1)


class LabResultResponse(BaseModel):
    result_id: str
    visit_id: str
    source_machine: str
    test_code: str
    test_name: str
    value: str
    unit: str | None
    flag: str | None
    reference_range: str | None
    observed_at: str
    received_at: str


class VisitResponse(BaseModel):
    visit_id: str
    patient_id: str
    symptoms: str
    temperature: float | None
    systolic_bp: int | None
    diastolic_bp: int | None
    pulse: int | None
    spo2: float | None
    weight: float | None
    status: str
    created_at: str
    lab_results: List[LabResultResponse] = Field(default_factory=list)


class VisitStatusUpdate(BaseModel):
    status: Literal[
        "pending",
        "in_progress",
        "completed",
        "referred",
    ]


# HOME AND HEALTH

@app.get("/")
def home():
    return {
        "project": "KiosksConnect",
        "tagline": "Connecting Community Healthcare to Digital Health Records",
        "status": "Backend running successfully",
        "database": "SQLite",
        "version": "1.0.0",
    }


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "KiosksConnect API",
    }


# PATIENT REGISTRATION

# Local, kiosk-issued ID shown immediately at registration (the kiosk works
# offline-first and cannot ask Bahmni for a real GAN number at this point).
# "K-GAN" marks it as ours, never to be confused with a real Bahmni-issued
# GAN identifier, which is requested from Bahmni itself at sync time
# (see emr_routes.sync_queue_record_to_bahmni) and stored in emr_identifier.
_LOCAL_ID_PREFIX = "K-GAN"


def _generate_local_patient_id(connection: sqlite3.Connection) -> str:
    today = datetime.now(timezone.utc).strftime("%Y%m%d")
    prefix = f"{_LOCAL_ID_PREFIX}-{today}-"
    row = connection.execute(
        """
        SELECT patient_id FROM patients
        WHERE patient_id LIKE ? ORDER BY patient_id DESC LIMIT 1
        """,
        (prefix + "%",),
    ).fetchone()
    seq = 1
    if row is not None:
        tail = row["patient_id"][len(prefix):]
        if tail.isdigit():
            seq = int(tail) + 1
    return f"{prefix}{seq:04d}"


def _row_to_patient_response(row: sqlite3.Row) -> PatientResponse:
    data = dict(row)
    # Never expose plaintext Aadhaar or HMAC digest in API responses.
    data["aadhaar_number"] = None
    data.pop("aadhaar_hmac", None)
    return PatientResponse(**data)


def _fetch_patient_by_aadhaar(connection: sqlite3.Connection, aadhaar_number: str):
    digest = compute_aadhaar_hmac(aadhaar_number)
    return connection.execute(
        "SELECT * FROM patients WHERE aadhaar_hmac = ?",
        (digest,),
    ).fetchone()


def _duplicate_aadhaar_detail(existing_row: sqlite3.Row | None) -> dict:
    patient = _row_to_patient_response(existing_row) if existing_row is not None else None
    return DuplicatePatientError(
        message="A patient with this Aadhaar number is already registered.",
        patient=patient,
    ).model_dump() if patient is not None else {
        "error": "duplicate_aadhaar",
        "message": "A patient with this Aadhaar number is already registered.",
        "patient": None,
    }


@app.post("/api/patients", response_model=PatientResponse)
def register_patient(patient: PatientCreate):

    aadhaar_number = (patient.aadhaar_number or "").strip() or None
    aadhaar_hmac = compute_aadhaar_hmac(aadhaar_number) if aadhaar_number else None
    aadhaar_last4 = aadhaar_number[-4:] if aadhaar_number else (patient.aadhaar_last4 or "").strip() or None
    verification_status = "staff_confirmed" if (patient.staff_confirmed or patient.id_source == "manual") else "unverified_ocr"
    confirmed_at = datetime.now(timezone.utc).isoformat() if verification_status == "staff_confirmed" else None
    confirmed_by = (patient.reviewed_by or "registration_staff").strip() if verification_status == "staff_confirmed" else None

    last_error: sqlite3.IntegrityError | None = None

    for _attempt in range(5):
        connection = get_connection()
        try:
            connection.execute("BEGIN IMMEDIATE")

            if aadhaar_number is not None:
                existing = _fetch_patient_by_aadhaar(connection, aadhaar_number)
                if existing is not None:
                    connection.rollback()
                    raise HTTPException(status_code=409, detail=_duplicate_aadhaar_detail(existing))

            patient_id = _generate_local_patient_id(connection)
            originating_centre = extract_originating_centre(patient_id) or _LOCAL_ID_PREFIX

            connection.execute(
                """
                INSERT INTO patients (
                    patient_id, name, age, gender, mobile, village,
                    dob, aadhaar_last4, aadhaar_hmac, abha_id, abha_address, id_source,
                    first_name, last_name, hindi_name, age_months, age_days, dob_estimated,
                    house_street, gram_panchayat, tehsil, district, state,
                    father_husband_name, caste, patient_class, education, occupation,
                    blood_group, secondary_contact, telephone, email,
                    smart_card_holder, ayushman_id, secondary_identifier, originating_centre
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    patient_id,
                    patient.name.strip(),
                    patient.age,
                    patient.gender,
                    patient.mobile,
                    patient.village.strip(),
                    (patient.dob or "").strip() or None,
                    aadhaar_last4,
                    aadhaar_hmac,
                    (patient.abha_id or "").strip() or None,
                    (patient.abha_address or "").strip().lower() or None,
                    patient.id_source,
                    (patient.first_name or "").strip() or None,
                    (patient.last_name or "").strip() or None,
                    (patient.hindi_name or "").strip() or None,
                    patient.age_months,
                    patient.age_days,
                    1 if patient.dob_estimated else 0,
                    (patient.house_street or "").strip() or None,
                    (patient.gram_panchayat or "").strip() or None,
                    (patient.tehsil or "").strip() or None,
                    (patient.district or "").strip() or None,
                    (patient.state or "").strip() or None,
                    (patient.father_husband_name or "").strip() or None,
                    (patient.caste or "").strip() or None,
                    (patient.patient_class or "").strip() or None,
                    (patient.education or "").strip() or None,
                    (patient.occupation or "").strip() or None,
                    (patient.blood_group or "").strip() or None,
                    (patient.secondary_contact or "").strip() or None,
                    (patient.telephone or "").strip() or None,
                    (patient.email or "").strip() or None,
                    (patient.smart_card_holder or "").strip() or None,
                    (patient.ayushman_id or "").strip() or None,
                    (patient.secondary_identifier or "").strip() or None,
                    originating_centre,
                ),
            )
            connection.execute(
                "UPDATE patients SET verification_status = ?, confirmed_by = ?, confirmed_at = ? WHERE patient_id = ?",
                (verification_status, confirmed_by, confirmed_at, patient_id),
            )
            if isinstance(patient.ocr_snapshot, dict) and patient.ocr_snapshot:
                conf_map = patient.ocr_confidence if isinstance(patient.ocr_confidence, dict) else {}
                reviewed_ts = datetime.now(timezone.utc).isoformat()
                field_map = {
                    "name": patient.name.strip(),
                    "hindi_name": (patient.hindi_name or "").strip(),
                    "dob": (patient.dob or "").strip(),
                    "age": str(patient.age),
                    "gender": patient.gender,
                    "mobile": patient.mobile,
                    "village": patient.village.strip(),
                    "house_street": (patient.house_street or "").strip(),
                    "gram_panchayat": (patient.gram_panchayat or "").strip(),
                    "tehsil": (patient.tehsil or "").strip(),
                    "district": (patient.district or "").strip(),
                    "state": (patient.state or "").strip(),
                    "father_husband_name": (patient.father_husband_name or "").strip(),
                    "aadhaar_last4": aadhaar_last4 or "",
                    "abha_id": (patient.abha_id or "").strip(),
                    "abha_address": (patient.abha_address or "").strip().lower(),
                }
                for fname, raw_ocr in patient.ocr_snapshot.items():
                    if fname not in field_map:
                        continue
                    ocr_val = str(raw_ocr or "").strip()
                    conf_val = field_map[fname]
                    if not ocr_val and not conf_val:
                        continue
                    raw_c = conf_map.get(fname)
                    try:
                        ocr_c = int(raw_c) if raw_c is not None else None
                    except (ValueError, TypeError):
                        ocr_c = None
                    was_corrected = 1 if (ocr_val and ocr_val.lower() != conf_val.lower()) else 0
                    connection.execute(
                        """
                        INSERT INTO identity_field_provenance (
                            provenance_id, patient_id, field_name,
                            ocr_value, ocr_confidence, confirmed_value,
                            was_corrected, reviewed_by, reviewed_at
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            str(uuid4()), patient_id, fname,
                            ocr_val or None, ocr_c, conf_val or None,
                            was_corrected, confirmed_by or "registration_staff", reviewed_ts,
                        ),
                    )
            connection.commit()
            break

        except sqlite3.IntegrityError as exc:
            connection.rollback()
            last_error = exc
            if "patients.patient_id" in str(exc):
                continue
            if ("patients.aadhaar_hmac" in str(exc) or "patients.aadhaar_number" in str(exc)) and aadhaar_number is not None:
                existing = _fetch_patient_by_aadhaar(connection, aadhaar_number)
                raise HTTPException(status_code=409, detail=_duplicate_aadhaar_detail(existing)) from None
            raise HTTPException(status_code=409, detail="Could not register patient: a conflicting record exists.") from None
        finally:
            connection.close()
    else:
        raise HTTPException(status_code=500, detail="Could not generate a unique patient ID. Please retry.") from last_error

    _rbac.log_audit_event(
        action="patient_registered",
        outcome="ok",
        actor_id=confirmed_by or "registration_staff",
        entity_type="patient",
        entity_id=patient_id,
        centre_code=originating_centre,
        details={"id_source": patient.id_source, "verification_status": verification_status},
        db_path=DATABASE_PATH,
    )
    return PatientResponse(
        patient_id=patient_id,
        originating_centre=originating_centre,
        verification_status=verification_status,
        confirmed_by=confirmed_by,
        confirmed_at=confirmed_at,
        **{
            **patient.model_dump(exclude={"ocr_snapshot", "ocr_confidence"}),
            "aadhaar_number": None,
            "aadhaar_last4": aadhaar_last4,
            "ocr_snapshot": None,
            "ocr_confidence": None,
        },
    )


# PATIENT LOOKUP BY MOBILE

@app.get("/api/patients/lookup", response_model=PatientResponse)
def lookup_patient(mobile: str):

    if not re.fullmatch(r"[6-9]\d{9}", mobile):
        raise HTTPException(
            status_code=400,
            detail="Enter a valid 10-digit mobile number.",
        )

    with get_connection() as connection:
        patient = connection.execute(
            """
            SELECT *
            FROM patients
            WHERE mobile = ?
            ORDER BY rowid DESC
            LIMIT 1
            """,
            (mobile,),
        ).fetchone()

    if patient is None:
        raise HTTPException(
            status_code=404,
            detail="Patient not found.",
        )

    return _row_to_patient_response(patient)


# PATIENT LOOKUP BY AADHAAR NUMBER

@app.get("/api/patients/lookup-aadhaar", response_model=PatientResponse)
def lookup_patient_by_aadhaar(aadhaar_number: str):

    aadhaar_number = aadhaar_number.strip()
    if not re.fullmatch(r"\d{12}", aadhaar_number) or not verhoeff_checksum_valid(aadhaar_number):
        raise HTTPException(
            status_code=400,
            detail="Enter a valid 12-digit Aadhaar number.",
        )

    with get_connection() as connection:
        patient = _fetch_patient_by_aadhaar(connection, aadhaar_number)

    if patient is None:
        raise HTTPException(
            status_code=404,
            detail="No patient is registered with this Aadhaar number.",
        )

    return _row_to_patient_response(patient)




# PHASE 2: REGION IDENTIFICATION & EXPLAINABLE PATIENT MATCHING

@app.get("/api/centres")
def get_jss_centres():
    """Return configured JSS healthcare centres (GAN, SHI, SEM, BAM)."""
    return {"centres": list_centres()}


@app.post("/api/identifiers/parse")
def parse_identifier_endpoint(body: IdentifierParseRequest):
    """Parse & validate a regional JSS patient ID (rejects bare numeric IDs)."""
    result = parse_regional_identifier(body.identifier)
    if not result["valid"]:
        raise HTTPException(status_code=400, detail=result)
    return result


@app.post("/api/patients/match")
def match_patients_endpoint(body: PatientMatchRequest):
    """Explainable fuzzy + exact regional-ID patient matching. Never auto-merges."""
    query = body.model_dump(exclude={"threshold", "limit"})
    raw_aadhaar = (query.pop("aadhaar_number", None) or "").strip()
    if raw_aadhaar:
        if not re.fullmatch(r"\d{12}", raw_aadhaar) or not verhoeff_checksum_valid(raw_aadhaar):
            raise HTTPException(status_code=400, detail="Enter a valid 12-digit Aadhaar number.")
        query["aadhaar_hmac"] = compute_aadhaar_hmac(raw_aadhaar)

    with get_connection() as connection:
        rows = connection.execute("SELECT * FROM patients").fetchall()

    candidates = [dict(r) for r in rows]
    result = match_patients(query, candidates, threshold=body.threshold, limit=body.limit)
    return result


# PATIENT LOOKUP BY QR / PATIENT ID

@app.get("/api/patients/{patient_id}", response_model=PatientResponse)
def get_patient_by_id(patient_id: str):

    with get_connection() as connection:
        patient = connection.execute(
            """
            SELECT *
            FROM patients
            WHERE patient_id = ?
            """,
            (patient_id,),
        ).fetchone()

    if patient is None:
        raise HTTPException(
            status_code=404,
            detail="Patient not found.",
        )

    return _row_to_patient_response(patient)


def _fetch_lab_results_for_visit(
    connection: sqlite3.Connection, visit_id: str
) -> List[LabResultResponse]:
    rows = connection.execute(
        """
        SELECT *
        FROM lab_results
        WHERE visit_id = ?
        ORDER BY observed_at ASC
        """,
        (visit_id,),
    ).fetchall()
    return [LabResultResponse(**dict(row)) for row in rows]




@app.get("/api/patients/{patient_id}/provenance")
def get_patient_provenance(patient_id: str):
    """Inspect OCR-extracted vs staff-confirmed provenance for a patient."""
    with get_connection() as connection:
        exists = connection.execute(
            "SELECT patient_id, verification_status, confirmed_by, confirmed_at FROM patients WHERE patient_id = ?",
            (patient_id,),
        ).fetchone()
        if exists is None:
            raise HTTPException(status_code=404, detail="Patient not found.")
        rows = connection.execute(
            "SELECT * FROM identity_field_provenance WHERE patient_id = ? ORDER BY field_name ASC",
            (patient_id,),
        ).fetchall()
    return {
        "patient_id": patient_id,
        "verification_status": exists["verification_status"],
        "confirmed_by": exists["confirmed_by"],
        "confirmed_at": exists["confirmed_at"],
        "fields": [dict(r) for r in rows],
    }


# CREATE PATIENT VISIT

@app.post("/api/visits", response_model=VisitResponse)
def create_visit(visit: VisitCreate):

    with get_connection() as connection:

        patient = connection.execute(
            """
            SELECT patient_id
            FROM patients
            WHERE patient_id = ?
            """,
            (visit.patient_id,),
        ).fetchone()

        if patient is None:
            raise HTTPException(
                status_code=404,
                detail="Patient not found.",
            )

        visit_id = str(uuid4())
        created_at = datetime.now(timezone.utc).isoformat()

        connection.execute(
            """
            INSERT INTO visits (
                visit_id,
                patient_id,
                symptoms,
                temperature,
                systolic_bp,
                diastolic_bp,
                pulse,
                spo2,
                weight,
                status,
                created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                visit_id,
                visit.patient_id,
                visit.symptoms.strip(),
                visit.temperature,
                visit.systolic_bp,
                visit.diastolic_bp,
                visit.pulse,
                visit.spo2,
                visit.weight,
                "pending",
                created_at,
            ),
        )

    return VisitResponse(
        visit_id=visit_id,
        patient_id=visit.patient_id,
        symptoms=visit.symptoms,
        temperature=visit.temperature,
        systolic_bp=visit.systolic_bp,
        diastolic_bp=visit.diastolic_bp,
        pulse=visit.pulse,
        spo2=visit.spo2,
        weight=visit.weight,
        status="pending",
        created_at=created_at,
        lab_results=[],
    )


# GET PATIENT VISIT HISTORY

@app.get(
    "/api/visits/patient/{patient_id}",
    response_model=List[VisitResponse],
)
def get_patient_visits(patient_id: str):

    with get_connection() as connection:

        patient = connection.execute(
            """
            SELECT patient_id
            FROM patients
            WHERE patient_id = ?
            """,
            (patient_id,),
        ).fetchone()

        if patient is None:
            raise HTTPException(
                status_code=404,
                detail="Patient not found.",
            )

        visits = connection.execute(
            """
            SELECT *
            FROM visits
            WHERE patient_id = ?
            ORDER BY created_at DESC
            """,
            (patient_id,),
        ).fetchall()

        return [
            VisitResponse(
                **dict(visit),
                lab_results=_fetch_lab_results_for_visit(connection, visit["visit_id"]),
            )
            for visit in visits
        ]


# UPDATE VISIT STATUS

@app.patch("/api/visits/{visit_id}/status")
def update_visit_status(
    visit_id: str,
    update: VisitStatusUpdate,
):

    with get_connection() as connection:

        result = connection.execute(
            """
            UPDATE visits
            SET status = ?
            WHERE visit_id = ?
            """,
            (update.status, visit_id),
        )

        if result.rowcount == 0:
            raise HTTPException(
                status_code=404,
                detail="Visit not found.",
            )

    return {
        "message": "Visit status updated successfully.",
        "visit_id": visit_id,
        "status": update.status,
    }


# LAB RESULT INGESTION
#
# Target for every diagnostic-machine adapter (a serial/ASTM-HL7 listener next
# to an analyzer, a watcher on a machine's companion PC, etc.). An adapter
# normalizes whatever that instrument speaks into this one shape and POSTs it
# here; this endpoint only has to know one format no matter how many more
# machines/vendors are added later. It is meant to be reachable from the lab's
# own network only, not the public internet.

@app.post("/api/lab-results/ingest", response_model=List[LabResultResponse])
def ingest_lab_results(payload: LabResultIngest):

    visit_id = payload.sample_id.strip()
    observed_at = payload.observed_at or datetime.now(timezone.utc).isoformat()
    received_at = datetime.now(timezone.utc).isoformat()
    source_machine = payload.source_machine.strip()

    with get_connection() as connection:

        visit = connection.execute(
            "SELECT visit_id FROM visits WHERE visit_id = ?",
            (visit_id,),
        ).fetchone()

        if visit is None:
            raise HTTPException(
                status_code=404,
                detail=f"No visit found for sample ID '{visit_id}'.",
            )

        created: List[LabResultResponse] = []

        for item in payload.results:
            result_id = str(uuid4())
            unit = (item.unit or "").strip() or None
            flag = (item.flag or "").strip() or None
            reference_range = (item.reference_range or "").strip() or None

            connection.execute(
                """
                INSERT INTO lab_results (
                    result_id, visit_id, source_machine, test_code, test_name,
                    value, unit, flag, reference_range, observed_at, received_at,
                    raw_payload
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    result_id,
                    visit_id,
                    source_machine,
                    item.test_code.strip(),
                    item.test_name.strip(),
                    item.value.strip(),
                    unit,
                    flag,
                    reference_range,
                    observed_at,
                    received_at,
                    payload.raw_payload,
                ),
            )

            created.append(
                LabResultResponse(
                    result_id=result_id,
                    visit_id=visit_id,
                    source_machine=source_machine,
                    test_code=item.test_code.strip(),
                    test_name=item.test_name.strip(),
                    value=item.value.strip(),
                    unit=unit,
                    flag=flag,
                    reference_range=reference_range,
                    observed_at=observed_at,
                    received_at=received_at,
                )
            )

    return created


# GET LAB RESULTS FOR A VISIT

@app.get(
    "/api/lab-results/visit/{visit_id}",
    response_model=List[LabResultResponse],
)
def get_visit_lab_results(visit_id: str):

    with get_connection() as connection:

        visit = connection.execute(
            "SELECT visit_id FROM visits WHERE visit_id = ?",
            (visit_id,),
        ).fetchone()

        if visit is None:
            raise HTTPException(
                status_code=404,
                detail="Visit not found.",
            )

        return _fetch_lab_results_for_visit(connection, visit_id)


# CHAT API

@app.post("/api/chat", response_model=ChatResponse)
def chat(request: ChatRequest):

    if not request.messages:
        reply = (
            "कृपया अपना संदेश लिखें।"
            if request.language == "hi"
            else "Please enter a message."
        )
        return ChatResponse(reply=reply)

    message = request.messages[-1].content.strip()

    if not message:
        reply = (
            "कृपया अपना संदेश लिखें।"
            if request.language == "hi"
            else "Please enter a message."
        )
        return ChatResponse(reply=reply)

    if request.language == "hi":
        reply = (
            "KiosksConnect में आपका स्वागत है! "
            "आपका संदेश सफलतापूर्वक प्राप्त हुआ है। "
            "स्वास्थ्य सहायता सुविधा अभी विकास के चरण में है।"
        )
    else:
        reply = (
            "Welcome to KiosksConnect! Your message has reached the backend. "
            "The healthcare support integration is currently under development."
        )

    return ChatResponse(reply=reply)


# DATABASE HEALTH CHECK

@app.get("/api/health")
def health_check():

    try:
        with get_connection() as connection:
            connection.execute("SELECT 1")

        return {
            "status": "healthy",
            "service": "KiosksConnect API",
            "database": "connected",
        }

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Backend or database is unavailable.",
        )
    # ==========================================
# BAHMNI EMR INTEGRATION
# ==========================================

def get_bahmni_client_or_error():
    enabled = os.getenv("BAHMNI_ENABLED", "false").strip().lower() == "true"

    if not enabled:
        raise HTTPException(
            status_code=503,
            detail="Bahmni integration is currently disabled."
        )

    client = BahmniClient()

    if not client.is_configured:
        raise HTTPException(
            status_code=503,
            detail="Bahmni server details are not configured."
        )

    return client


@app.get("/api/bahmni/status")
def bahmni_status():
    enabled = os.getenv("BAHMNI_ENABLED", "false").strip().lower() == "true"

    if not enabled:
        return {
            "configured": False,
            "connected": False,
            "enabled": False,
            "service": "Bahmni OpenMRS",
            "message": "Bahmni integration is currently disabled."
        }

    client = BahmniClient()

    if not client.is_configured:
        return {
            "enabled": True,
            "configured": False,
            "connected": False,
            "service": "Bahmni OpenMRS",
            "message": "Bahmni server details are not configured."
        }

    try:
        return {
            "configured": True,
            **client.check_connection()
        }

    except BahmniConnectionError:
        raise HTTPException(status_code=503, detail="Bahmni service is temporarily unavailable. Please try again later.") from None


@app.get("/api/bahmni/patients/search")
def search_bahmni_patients(q: str):
    if not q.strip():
        raise HTTPException(
            status_code=400,
            detail="Search query cannot be empty."
        )

    client = get_bahmni_client_or_error()

    try:
        return client.search_patients(q.strip())

    except BahmniConnectionError:
        raise HTTPException(status_code=503, detail="Bahmni service is temporarily unavailable. Please try again later.") from None


@app.get("/api/bahmni/patients/{patient_uuid}")
def get_bahmni_patient(patient_uuid: str):
    client = get_bahmni_client_or_error()

    try:
        return client.get_patient(patient_uuid)

    except BahmniConnectionError:
        raise HTTPException(status_code=503, detail="Bahmni service is temporarily unavailable. Please try again later.") from None


# OPTIONAL STAFF WORKSPACE AUTH (active only when STAFF_ACCESS_PIN is set in .env)

class PinVerifyRequest(BaseModel):
    pin: str = Field(min_length=1, max_length=64)


@app.get("/api/auth/status")
def auth_status():
    required = bool(os.getenv("STAFF_ACCESS_PIN", "").strip())
    return {"pin_required": required}


@app.post("/api/auth/verify")
def verify_staff_pin(body: PinVerifyRequest):
    expected = os.getenv("STAFF_ACCESS_PIN", "").strip()
    if not expected:
        return {"verified": True, "pin_required": False}
    if not hmac.compare_digest(body.pin.strip(), expected):
        raise HTTPException(status_code=401, detail="Invalid staff access PIN.")
    return {"verified": True, "pin_required": True}


# LOCAL PRIVACY-SAFE OCR (Aadhaar & ABHA card scanning)

MAX_OCR_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_OCR_TYPES = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/bmp": ".bmp",
    "image/tiff": ".tiff",
}


@app.get("/api/ocr/status")
def ocr_status():
    from backend.ocr_parser import get_ocr_status
    return get_ocr_status()


@app.post("/api/ocr/scan")
async def scan_identity_card(
    file: UploadFile = File(...),
    doc_type: Literal["auto", "aadhaar", "abha"] = Form("auto"),
):
    from backend.ocr_parser import (
        assess_image_quality,
        get_ocr_status,
        parse_identity_text,
        run_tesseract_with_confidence,
    )

    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_OCR_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Please upload a JPG, PNG, WebP, BMP, or TIFF image.",
        )

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")
    if len(image_bytes) > MAX_OCR_BYTES:
        raise HTTPException(status_code=413, detail="Image file is too large (max 10 MB).")

    status = get_ocr_status()
    if not status["available"]:
        raise HTTPException(status_code=503, detail=status["message"])

    quality = assess_image_quality(image_bytes)
    try:
        ocr_out = run_tesseract_with_confidence(image_bytes, suffix=ALLOWED_OCR_TYPES[content_type])
    except RuntimeError as err:
        raise HTTPException(status_code=422, detail=str(err)) from None

    parsed = parse_identity_text(
        ocr_out["raw_text"],
        doc_type=doc_type,
        word_confidences=ocr_out["words"],
        overall_confidence=ocr_out["overall_confidence"],
    )
    parsed["quality"] = quality
    parsed["languages_used"] = ocr_out.get("languages_used")
    parsed["ocr_psm_used"] = ocr_out.get("ocr_psm_used")
    parsed["hindi_ocr_available"] = ocr_out.get("hindi_ocr_available")
    parsed["engine_version"] = ocr_out.get("engine_version")
    if ocr_out.get("hindi_ocr_available") is False:
        parsed["warnings"].append(
            "Hindi OCR model (hin.traineddata) is not installed locally — printed Hindi text may be skipped or misread as Latin symbols."
        )
    for issue in quality.get("issues", []):
        if issue not in parsed["warnings"]:
            parsed["warnings"].append(issue)
    logger.info(
        "OCR scan completed: doc_type=%s confidence=%s quality=%s",
        parsed["document_type"],
        parsed.get("confidence"),
        quality.get("level"),
    )
    return parsed


class QrDecodeRequest(BaseModel):
    payload: str = Field(min_length=1, max_length=20000)


@app.post("/api/ocr/decode-qr")
def decode_identity_qr(body: QrDecodeRequest):
    """Decode UIDAI Aadhaar Secure QR, XML QR, or ABHA JSON QR safely."""
    from backend.aadhaar_qr import decode_qr_payload
    try:
        parsed = decode_qr_payload(body.payload)
    except Exception as err:
        raise HTTPException(status_code=422, detail=f"Could not decode QR payload: {err}") from None
    logger.info("Identity QR decoded: doc_type=%s", parsed["document_type"])
    return parsed
