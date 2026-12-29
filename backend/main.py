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
from pydantic import BaseModel, Field
from backend.emr_routes import router as emr_router


# KIOSKSCONNECT API

app = FastAPI(
    title="KiosksConnect API",
    description="Connecting community healthcare kiosks to digital health records.",
    version="1.0.0",
)


app.include_router(emr_router)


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


def initialize_database():
    with get_connection() as connection:

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS patients (
                patient_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                age INTEGER NOT NULL,
                gender TEXT NOT NULL,
                mobile TEXT NOT NULL UNIQUE,
                village TEXT NOT NULL
            )
            """
        )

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
        migrations = [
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
        ]
        for col_name, col_type in migrations:
            if col_name not in existing_cols:
                connection.execute(f"ALTER TABLE patients ADD COLUMN {col_name} {col_type}")

        # Re-run emr_sync's own initializer now that `patients` definitely
        # exists. Importing backend.emr_routes above (which imports
        # backend.emr_sync) already ran it once at module-import time, before
        # this function had created `patients` -- on a brand-new database
        # with no pre-existing file, that first run fails outright, since
        # emr_sync creates an `AFTER INSERT ON patients` trigger that requires
        # the table to already exist.
        from backend.emr_sync import initialize_sync_queue as _reinit_sync_queue
        _reinit_sync_queue()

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


initialize_database()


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


class PatientResponse(PatientCreate):
    patient_id: str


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

@app.post("/api/patients", response_model=PatientResponse)
def register_patient(patient: PatientCreate):

    patient_id = str(uuid4())

    try:
        with get_connection() as connection:
            connection.execute(
                """
                INSERT INTO patients (
                    patient_id, name, age, gender, mobile, village,
                    dob, aadhaar_last4, abha_id, abha_address, id_source,
                    first_name, last_name, hindi_name, age_months, age_days, dob_estimated,
                    house_street, gram_panchayat, tehsil, district, state,
                    father_husband_name, caste, patient_class, education, occupation,
                    blood_group, secondary_contact, telephone, email,
                    smart_card_holder, ayushman_id, secondary_identifier
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    patient_id,
                    patient.name.strip(),
                    patient.age,
                    patient.gender,
                    patient.mobile,
                    patient.village.strip(),
                    (patient.dob or "").strip() or None,
                    (patient.aadhaar_last4 or "").strip() or None,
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
                ),
            )

    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="Patient with this mobile number already exists.",
        )

    return PatientResponse(
        patient_id=patient_id,
        **patient.model_dump(),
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
            """,
            (mobile,),
        ).fetchone()

    if patient is None:
        raise HTTPException(
            status_code=404,
            detail="Patient not found.",
        )

    return PatientResponse(**dict(patient))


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

    return PatientResponse(**dict(patient))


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
    from backend.ocr_parser import get_ocr_status, parse_identity_text, run_tesseract_on_bytes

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

    try:
        raw_text = run_tesseract_on_bytes(image_bytes, suffix=ALLOWED_OCR_TYPES[content_type])
    except RuntimeError as err:
        raise HTTPException(status_code=422, detail=str(err)) from None

    parsed = parse_identity_text(raw_text, doc_type=doc_type)
    logger.info("OCR scan completed: doc_type=%s", parsed["document_type"])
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
