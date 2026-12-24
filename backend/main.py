from typing import List, Literal
from uuid import uuid4
from pathlib import Path
from datetime import datetime, timezone
import re
import os
import sqlite3 
from backend.bahmni_client import (
    BahmniClient,
    BahmniConnectionError,
)
from fastapi import FastAPI, HTTPException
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


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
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
                    patient_id,
                    name,
                    age,
                    gender,
                    mobile,
                    village
                )
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    patient_id,
                    patient.name.strip(),
                    patient.age,
                    patient.gender,
                    patient.mobile,
                    patient.village.strip(),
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

    return [VisitResponse(**dict(visit)) for visit in visits]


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