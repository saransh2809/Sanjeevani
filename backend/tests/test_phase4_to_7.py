"""Phases 4-7 comprehensive tests: RBAC, Redacted Audit, JSS Adapter, Sync Manager, and all 7 JSS Scenarios."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend import emr_sync, jss_adapter, main, rbac
from backend.patient_matching import match_patients


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "phase4_to_7_test.db"
    monkeypatch.setattr(main, "DATABASE_PATH", db_file)
    monkeypatch.setattr(emr_sync, "DATABASE_PATH", db_file)
    monkeypatch.setattr(rbac, "DATABASE_PATH", db_file)
    monkeypatch.setenv("AADHAAR_HMAC_SECRET", "test-secret-phase4-to-7")
    monkeypatch.setenv("BAHMNI_ENABLED", "false")
    monkeypatch.delenv("JSS_ADAPTER_MODE", raising=False)
    monkeypatch.delenv("JSS_API_BASE_URL", raising=False)
    monkeypatch.setattr(jss_adapter, "_MOCK_SINGLETON", None)
    main.initialize_database()
    emr_sync.initialize_sync_queue()
    rbac.initialize_security_tables(db_file)
    with TestClient(main.app) as c:
        yield c


# ---- Phase 4: RBAC & Redacted Audit ----

def test_phase4_rbac_bootstrap_login_logout_and_role_guard(client: TestClient):
    # First user bootstraps as admin
    boot = client.post(
        "/api/auth/users",
        json={"username": "admin_jss", "full_name": "Admin User", "password": "StrongPassword!1", "role": "registration_staff", "centre_code": "GAN"},
    )
    assert boot.status_code == 200
    assert boot.json()["user"]["role"] == "admin"

    # Unauthenticated user creation blocked once admin exists
    blocked = client.post(
        "/api/auth/users",
        json={"username": "rogue", "full_name": "Rogue", "password": "StrongPassword!2"},
    )
    assert blocked.status_code == 403

    # Wrong password rejected
    bad = client.post("/api/auth/login", json={"username": "admin_jss", "password": "wrong"})
    assert bad.status_code == 401

    # Valid login issues session token
    login = client.post("/api/auth/login", json={"username": "admin_jss", "password": "StrongPassword!1"})
    assert login.status_code == 200
    tok = login.json()["token"]
    hdr = {"Authorization": f"Bearer {tok}"}

    me = client.get("/api/auth/me", headers=hdr)
    assert me.status_code == 200 and me.json()["user"]["username"] == "admin_jss"

    # Admin creates registration_staff user
    staff = client.post(
        "/api/auth/users",
        headers=hdr,
        json={"username": "nurse_gan", "full_name": "Nurse Asha", "password": "NursePassword!1", "role": "registration_staff", "centre_code": "GAN"},
    )
    assert staff.status_code == 200 and staff.json()["user"]["role"] == "registration_staff"

    # Non-admin cannot create users
    n_tok = client.post("/api/auth/login", json={"username": "nurse_gan", "password": "NursePassword!1"}).json()["token"]
    denied = client.post(
        "/api/auth/users",
        headers={"Authorization": f"Bearer {n_tok}"},
        json={"username": "extra", "full_name": "Extra", "password": "ExtraPassword!1"},
    )
    assert denied.status_code == 403

    # Logout revokes token
    assert client.post("/api/auth/logout", headers=hdr).status_code == 200
    assert client.get("/api/auth/me", headers=hdr).status_code == 401


def test_phase4_audit_log_redacts_sensitive_data(client: TestClient):
    rbac.log_audit_event(
        action="ocr_scan",
        outcome="ok",
        actor_id="nurse_gan",
        centre_code="GAN",
        details={
            "aadhaar_number": "234567890124",
            "password": "secret-password",
            "note": "Scanned text had 2345 6789 0124 inside",
            "doc_type": "aadhaar",
        },
    )
    res = client.get("/api/audit/events", params={"action": "ocr_scan"})
    assert res.status_code == 200
    dumped = json.dumps(res.json())
    assert "234567890124" not in dumped
    assert "2345 6789 0124" not in dumped
    assert "secret-password" not in dumped
    assert "[REDACTED]" in dumped
    assert "[REDACTED-AADHAAR]" in dumped


# ---- Phase 5: JSS Adapter ----

def test_phase5_jss_adapter_unconfigured_honest_refusal(client: TestClient):
    st = client.get("/api/jss/status")
    assert st.status_code == 200
    assert st.json()["mode"] == "unconfigured"
    assert st.json()["configured"] is False
    srch = client.get("/api/jss/patients/search", params={"regional_id": "GAN-1590"})
    assert srch.status_code == 503


# ---- Phase 6: Sync Manager & Analytics ----

def test_phase6_requires_review_backoff_and_analytics(client: TestClient):
    p = client.post(
        "/api/patients",
        json={"name": "Queue Test", "age": 30, "gender": "male", "mobile": "9876540001", "village": "Ganiyari"},
    )
    assert p.status_code == 200
    q_list = client.get("/api/emr/queue").json()["records"]
    qid = q_list[0]["queue_id"]

    # Flag for review -> resolve review -> back to pending
    rev = client.post(f"/api/emr/queue/{qid}/review", json={"reason": "Possible duplicate needs check"})
    assert rev.status_code == 200 and rev.json()["status"] == "requires_review"
    assert client.get("/api/emr/queue/summary").json()["requires_review"] == 1

    resolved = client.post(f"/api/emr/queue/{qid}/resolve-review")
    assert resolved.status_code == 200 and resolved.json()["status"] == "pending"

    # Processing -> failed sets exponential backoff next_retry_at
    assert client.post(f"/api/emr/queue/{qid}/process").status_code == 200
    failed = client.post(f"/api/emr/queue/{qid}/fail", json={"error_message": "Timeout"})
    assert failed.status_code == 200 and failed.json()["status"] == "failed"
    rec = client.get(f"/api/emr/queue/{qid}").json()["record"]
    assert rec["next_retry_at"] is not None

    # Analytics summary reflects patient, centre, and queue state
    an = client.get("/api/analytics/summary")
    assert an.status_code == 200
    ab = an.json()
    assert ab["total_patients"] == 1
    assert ab["emr_queue"]["failed"] == 1


# ---- Phase 7: All 7 Required End-to-End Synthetic Scenarios ----

def test_phase7_all_seven_scenarios(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("JSS_ADAPTER_MODE", "mock")
    monkeypatch.setattr(jss_adapter, "_MOCK_SINGLETON", None)

    # Scenario 1: New Ganiyari patient (GAN-1590) preserved
    gan = client.post(
        "/api/jss/patients/register",
        json={"originating_centre": "GAN", "name": "Ramesh Verma", "age": 34, "dob": "1992-05-14", "gender": "male", "village": "Ganiyari", "mobile": "9876500101", "mock_numeric_id": 1590},
    )
    assert gan.status_code == 200
    assert gan.json()["regional_id"] == "GAN-1590"
    assert gan.json()["originating_centre"] == "GAN"

    # Scenario 2: New Bamhni patient (BAM-1590) distinct from GAN-1590
    bam = client.post(
        "/api/jss/patients/register",
        json={"originating_centre": "BAM", "name": "Mahesh Sahu", "age": 42, "dob": "1984-01-10", "gender": "male", "village": "Bamhni", "mobile": "9876500102", "mock_numeric_id": 1590},
    )
    assert bam.status_code == 200
    assert bam.json()["regional_id"] == "BAM-1590"
    assert bam.json()["originating_centre"] == "BAM"

    # Scenario 3: Returning patient search for GAN-1590 retrieves exact existing record
    ret = client.get("/api/jss/patients/search", params={"regional_id": "GAN-1590"})
    assert ret.status_code == 200 and ret.json()["total"] == 1
    assert ret.json()["patients"][0]["name"] == "Ramesh Verma"

    # Scenario 4: Same numeric identifier (1590) across two centres never collides
    ret_bam = client.get("/api/jss/patients/search", params={"regional_id": "BAM-1590"})
    assert ret_bam.status_code == 200 and ret_bam.json()["patients"][0]["name"] == "Mahesh Sahu"
    bare = client.get("/api/jss/patients/search", params={"regional_id": "1590"})
    assert bare.status_code == 400

    # Scenario 5: OCR error corrected by staff & provenance logged
    local_p = client.post(
        "/api/patients",
        json={
            "name": "Ramesh Verma", "age": 34, "gender": "male", "dob": "1992-05-14",
            "mobile": "9876500101", "village": "Ganiyari", "id_source": "ocr_aadhaar",
            "staff_confirmed": True, "reviewed_by": "nurse_gan",
            "ocr_snapshot": {"name": "Ramesh Vermaa", "village": "Ganiyari"},
            "ocr_confidence": {"name": 62, "village": 91},
        },
    )
    assert local_p.status_code == 200
    prov = client.get(f"/api/patients/{local_p.json()['patient_id']}/provenance").json()
    name_prov = next(f for f in prov["fields"] if f["field_name"] == "name")
    assert name_prov["ocr_value"] == "Ramesh Vermaa"
    assert name_prov["confirmed_value"] == "Ramesh Verma"
    assert name_prov["was_corrected"] == 1

    # Scenario 6: Bahmni unavailable -> patient stays saved, queue remains pending, never faked synced
    run_res = client.post("/api/emr/queue/run-pending")
    assert run_res.status_code == 200
    rb = run_res.json()
    assert rb["bahmni_enabled"] is False
    assert rb["synced"] == 0
    assert rb["pending_remaining"] >= 1

    # Scenario 7: Duplicate patient candidates require staff review (never auto-merged)
    candidates = [
        {"patient_id": "c1", "emr_identifier": "GAN-1590", "originating_centre": "GAN", "name": "Ramesh Verma", "dob": "1992-05-14", "gender": "male", "village": "Ganiyari", "mobile": "9876500101"},
        {"patient_id": "c2", "emr_identifier": "GAN-1602", "originating_centre": "GAN", "name": "Ramesh K Verma", "dob": "1992-05-14", "gender": "male", "village": "Ganiyari", "mobile": "9876500199"},
    ]
    dup = match_patients({"name": "Ramesh Verma", "dob": "1992-05-14", "gender": "male", "village": "Ganiyari"}, candidates)
    assert dup["total_matches"] == 2
    assert dup["requires_staff_review"] is True
    assert all(m["requires_staff_review"] is True for m in dup["matches"])
