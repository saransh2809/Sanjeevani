"""Routes for Phase 4 (RBAC & Audit), Phase 5 (JSS Adapter), and Phase 6 (Analytics)."""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any, Dict, Optional

from fastapi import APIRouter, Header, HTTPException, Query
from pydantic import BaseModel, Field

from backend import emr_sync, rbac
from backend.jss_adapter import JSSAdapterError, get_jss_adapter

router = APIRouter(tags=["Integration & Security"])


def _extract_bearer(authorization: Optional[str]) -> str:
    if not authorization:
        return ""
    parts = authorization.strip().split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return authorization.strip()


class StaffLoginRequest(BaseModel):
    username: str = Field(min_length=3, max_length=40)
    password: str = Field(min_length=1, max_length=200)


class StaffUserCreateRequest(BaseModel):
    username: str = Field(min_length=3, max_length=40)
    full_name: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=8, max_length=200)
    role: str = "registration_staff"
    centre_code: Optional[str] = None


class JSSRegisterRequest(BaseModel):
    originating_centre: str = Field(min_length=2, max_length=6)
    name: str = Field(min_length=1, max_length=120)
    age: Optional[int] = Field(default=None, ge=1, le=120)
    dob: Optional[str] = None
    gender: Optional[str] = None
    village: str = Field(min_length=1, max_length=120)
    mobile: str = Field(min_length=10, max_length=15)
    mock_numeric_id: Optional[int] = None


# ---- Phase 4: RBAC Authentication & Audit ----

@router.post("/api/auth/login")
def staff_login(body: StaffLoginRequest):
    session = rbac.authenticate_staff(body.username, body.password)
    if session is None:
        rbac.log_audit_event(
            action="staff_login",
            outcome="failed",
            actor_id=body.username.lower(),
            details={"reason": "invalid_credentials"},
        )
        raise HTTPException(status_code=401, detail="Invalid username or password.")
    u = session["user"]
    rbac.log_audit_event(
        action="staff_login",
        outcome="ok",
        actor_id=u["user_id"],
        role=u["role"],
        centre_code=u.get("centre_code"),
        details={"username": u["username"]},
    )
    return session


@router.post("/api/auth/logout")
def staff_logout(authorization: Optional[str] = Header(default=None)):
    token = _extract_bearer(authorization)
    user = rbac.get_session_user(token)
    rbac.revoke_session(token)
    if user:
        rbac.log_audit_event(
            action="staff_logout",
            outcome="ok",
            actor_id=user["user_id"],
            role=user["role"],
            centre_code=user.get("centre_code"),
        )
    return {"success": True}


@router.get("/api/auth/me")
def staff_me(authorization: Optional[str] = Header(default=None)):
    user = rbac.get_session_user(_extract_bearer(authorization))
    if user is None:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return {"user": user}


@router.post("/api/auth/users")
def create_user(body: StaffUserCreateRequest, authorization: Optional[str] = Header(default=None)):
    total = rbac.count_staff_users()
    actor = rbac.get_session_user(_extract_bearer(authorization))
    # First user can be bootstrapped as admin; afterwards only admins may create users.
    if total > 0:
        if actor is None or actor["role"] != "admin":
            raise HTTPException(status_code=403, detail="Admin role required to create staff accounts.")
    try:
        user = rbac.create_staff_user(
            username=body.username,
            full_name=body.full_name,
            password=body.password,
            role="admin" if total == 0 else body.role,
            centre_code=body.centre_code,
        )
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err)) from None

    rbac.log_audit_event(
        action="staff_user_created",
        outcome="ok",
        actor_id=actor["user_id"] if actor else user["user_id"],
        role=actor["role"] if actor else user["role"],
        entity_type="staff_user",
        entity_id=user["user_id"],
        centre_code=user.get("centre_code"),
        details={"username": user["username"], "assigned_role": user["role"]},
    )
    return {"user": user}


@router.get("/api/audit/events")
def get_audit_events(
    limit: int = Query(default=50, ge=1, le=200),
    centre_code: Optional[str] = None,
    action: Optional[str] = None,
):
    events = rbac.list_audit_events(limit=limit, centre_code=centre_code, action=action)
    return {"total": len(events), "events": events}


# ---- Phase 5: Pluggable JSS Registration Adapter ----

@router.get("/api/jss/status")
def jss_status():
    return get_jss_adapter().status()


@router.get("/api/jss/patients/search")
def jss_search_patients(
    regional_id: Optional[str] = None,
    name: Optional[str] = None,
    mobile: Optional[str] = None,
):
    try:
        results = get_jss_adapter().search_patients(regional_id=regional_id, name=name, mobile=mobile)
    except JSSAdapterError as err:
        status_code = 400 if "ambiguous" in str(err).lower() or "invalid" in str(err).lower() or "unknown" in str(err).lower() else 503
        raise HTTPException(status_code=status_code, detail=str(err)) from None
    rbac.log_audit_event(
        action="jss_patient_search",
        outcome="ok",
        entity_type="patient",
        entity_id=regional_id or None,
        details={"matches": len(results)},
    )
    return {"total": len(results), "patients": results}


@router.post("/api/jss/patients/register")
def jss_register_patient(body: JSSRegisterRequest):
    adapter = get_jss_adapter()
    try:
        record = adapter.register_patient(body.model_dump(), originating_centre=body.originating_centre)
    except JSSAdapterError as err:
        status_code = 400 if "already exists" in str(err).lower() or "unknown" in str(err).lower() else 503
        raise HTTPException(status_code=status_code, detail=str(err)) from None
    rbac.log_audit_event(
        action="jss_patient_registered",
        outcome="ok",
        entity_type="patient",
        entity_id=record.get("regional_id"),
        centre_code=record.get("originating_centre"),
        details={"source": record.get("source")},
    )
    return record


# ---- Phase 6: Analytics Summary ----

@router.get("/api/analytics/summary")
def analytics_summary():
    from backend import main as main_mod

    db_path: Path = main_mod.DATABASE_PATH
    with sqlite3.connect(db_path) as conn:
        conn.row_factory = sqlite3.Row
        total_patients = conn.execute("SELECT COUNT(*) AS n FROM patients").fetchone()["n"]
        by_centre_rows = conn.execute(
            "SELECT COALESCE(originating_centre, 'UNASSIGNED') AS centre, COUNT(*) AS n FROM patients GROUP BY centre"
        ).fetchall()
        verif_rows = conn.execute(
            "SELECT COALESCE(verification_status, 'unknown') AS st, COUNT(*) AS n FROM patients GROUP BY st"
        ).fetchall()
        prov_tot = conn.execute("SELECT COUNT(*) AS n FROM identity_field_provenance").fetchone()["n"]
        prov_corr = conn.execute(
            "SELECT COUNT(*) AS n FROM identity_field_provenance WHERE was_corrected = 1"
        ).fetchone()["n"]

    queue = emr_sync.get_sync_queue()
    q_counts: Dict[str, int] = {"pending": 0, "processing": 0, "synced": 0, "failed": 0, "requires_review": 0}
    for rec in queue:
        st = rec.get("status", "")
        q_counts[st] = q_counts.get(st, 0) + 1

    return {
        "total_patients": int(total_patients),
        "by_centre": {r["centre"]: int(r["n"]) for r in by_centre_rows},
        "verification_status": {r["st"]: int(r["n"]) for r in verif_rows},
        "ocr_correction_rate": round((prov_corr / prov_tot) * 100, 1) if prov_tot > 0 else 0.0,
        "provenance_fields_logged": int(prov_tot),
        "emr_queue": {"total": len(queue), **q_counts},
    }
