from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend import backup_db, emr_sync, main
from backend.bahmni_config import (
    BahmniWriteConfig,
    build_openmrs_encounter_payload,
    build_openmrs_patient_payload,
    build_openmrs_visit_payload,
    missing_patient_config_keys,
)


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_sanjeevani.db"
    monkeypatch.setattr(main, "DATABASE_PATH", db_file)
    monkeypatch.setattr(emr_sync, "DATABASE_PATH", db_file)
    monkeypatch.delenv("BAHMNI_ENABLED", raising=False)
    monkeypatch.delenv("STAFF_ACCESS_PIN", raising=False)

    main.initialize_database()
    emr_sync.initialize_sync_queue()
    return TestClient(main.app)


def test_health(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "healthy"
    assert res.json()["database"] == "connected"


@pytest.mark.parametrize("gender,mobile", [("male", "9876543210"), ("female", "8765432109"), ("other", "7654321098")])
def test_register_patient_accepts_lowercase_gender_and_auto_enqueues(client: TestClient, gender: str, mobile: str):
    res = client.post(
        "/api/patients",
        json={"name": "Asha Devi", "age": 32, "gender": gender, "mobile": mobile, "village": "Ganiyari"},
    )
    assert res.status_code == 200
    pid = res.json()["patient_id"]

    # Duplicate mobile returns 409
    dup = client.post(
        "/api/patients",
        json={"name": "Dup", "age": 32, "gender": gender, "mobile": mobile, "village": "Ganiyari"},
    )
    assert dup.status_code == 409

    # SQLite trigger auto-enqueued the patient
    q = client.get("/api/emr/queue").json()["records"]
    assert any(r["entity_type"] == "patient" and r["entity_id"] == pid and r["status"] == "pending" for r in q)


def test_register_patient_rejects_invalid_gender_age_mobile(client: TestClient):
    assert client.post("/api/patients", json={"name": "X", "age": 25, "gender": "Male", "mobile": "9876543210", "village": "V"}).status_code == 422
    assert client.post("/api/patients", json={"name": "X", "age": 0, "gender": "male", "mobile": "9876543210", "village": "V"}).status_code == 422
    assert client.post("/api/patients", json={"name": "X", "age": 25, "gender": "male", "mobile": "1234567890", "village": "V"}).status_code == 422


def test_visit_lifecycle_and_queue_state_machine(client: TestClient):
    p = client.post(
        "/api/patients",
        json={"name": "Ramesh Verma", "age": 45, "gender": "male", "mobile": "9123456789", "village": "Rampur"},
    ).json()
    pid = p["patient_id"]

    lookup = client.get("/api/patients/lookup", params={"mobile": "9123456789"})
    assert lookup.status_code == 200 and lookup.json()["patient_id"] == pid

    v = client.post(
        "/api/visits",
        json={"patient_id": pid, "symptoms": "Fever", "temperature": 38.4, "systolic_bp": 122, "diastolic_bp": 78, "pulse": 80, "spo2": 98, "weight": 67.5},
    )
    assert v.status_code == 200
    vid = v.json()["visit_id"]

    history = client.get(f"/api/visits/patient/{pid}")
    assert history.status_code == 200 and len(history.json()) == 1

    patch = client.patch(f"/api/visits/{vid}/status", json={"status": "in_progress"})
    assert patch.status_code == 200 and patch.json()["status"] == "in_progress"

    # Find queued visit record and walk pending -> processing -> failed -> pending
    q_records = client.get("/api/emr/queue").json()["records"]
    v_rec = next(r for r in q_records if r["entity_type"] == "visit" and r["entity_id"] == vid)
    qid = v_rec["queue_id"]

    assert client.post(f"/api/emr/queue/{qid}/process").status_code == 200
    assert client.post(f"/api/emr/queue/{qid}/complete").status_code == 403
    assert client.post(f"/api/emr/queue/{qid}/fail", json={"error_message": "Simulated outage"}).status_code == 200
    retried = client.post(f"/api/emr/queue/{qid}/retry")
    assert retried.status_code == 200 and retried.json()["retry_count"] == 1

    audit = client.get(f"/api/emr/queue/{qid}/history").json()
    assert audit["total_events"] >= 3


def test_sync_and_config_check_refuse_when_bahmni_disabled(client: TestClient):
    cfg = client.get("/api/emr/config-check").json()
    assert cfg["bahmni_enabled"] is False
    assert cfg["ready_for_patient_sync"] is False
    assert "BAHMNI_IDENTIFIER_TYPE_UUID" in cfg["missing_patient_keys"]

    p = client.post(
        "/api/patients",
        json={"name": "Sync Test", "age": 29, "gender": "female", "mobile": "9988776655", "village": "Ganiyari"},
    ).json()
    rec = next(r for r in client.get("/api/emr/queue").json()["records"] if r["entity_id"] == p["patient_id"])
    sync_res = client.post(f"/api/emr/queue/{rec['queue_id']}/sync")
    assert sync_res.status_code == 503


def test_optional_staff_pin_auth(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    assert client.get("/api/auth/status").json()["pin_required"] is False
    monkeypatch.setenv("STAFF_ACCESS_PIN", "4821")
    assert client.get("/api/auth/status").json()["pin_required"] is True
    assert client.post("/api/auth/verify", json={"pin": "0000"}).status_code == 401
    assert client.post("/api/auth/verify", json={"pin": "4821"}).status_code == 200


def test_bahmni_payload_builders():
    cfg = BahmniWriteConfig(
        identifier_type_uuid="id-type-1",
        location_uuid="loc-1",
        visit_type_uuid="vt-1",
        encounter_type_uuid="et-1",
        phone_attribute_uuid="phone-1",
        concept_temp_uuid="c-temp",
        concept_systolic_bp_uuid="c-sys",
        concept_diastolic_bp_uuid="c-dia",
        concept_pulse_uuid="c-pulse",
        concept_spo2_uuid="c-spo2",
        concept_weight_uuid="c-weight",
        concept_symptoms_uuid="c-sym",
    )
    assert missing_patient_config_keys(cfg) == []
    p_payload = build_openmrs_patient_payload(
        {"patient_id": "P1", "name": "Ramesh Verma", "age": 40, "gender": "male", "mobile": "9876543210", "village": "Ganiyari"},
        cfg,
    )
    assert p_payload["person"]["gender"] == "M"
    assert p_payload["person"]["names"][0] == {"givenName": "Ramesh", "familyName": "Verma"}
    assert p_payload["identifiers"][0]["identifierType"] == "id-type-1"

    v_payload = build_openmrs_visit_payload("uuid-p", cfg)
    assert v_payload["visitType"] == "vt-1"

    e_payload = build_openmrs_encounter_payload("uuid-p", "uuid-v", {"temperature": 37.5, "spo2": 99}, cfg)
    assert len(e_payload["obs"]) == 2


def test_online_backup(tmp_path: Path):
    db_file = tmp_path / "source.db"
    emr_sync.DATABASE_PATH = db_file
    main.DATABASE_PATH = db_file
    main.initialize_database()
    emr_sync.initialize_sync_queue()

    out = backup_db.backup_sqlite(db_file, tmp_path / "backups", keep=2)
    assert out.exists() and out.stat().st_size > 0

def test_ocr_parser_masks_aadhaar_and_extracts_abha():
    from backend.ocr_parser import parse_identity_text

    aadhaar_text = """
    Government of India
    Ramesh Verma
    DOB: 15/08/1990
    Male
    1234 5678 9012
    Address: Ganiyari, Bilaspur
    """
    parsed = parse_identity_text(aadhaar_text, doc_type="auto")
    assert parsed["document_type"] == "aadhaar"
    assert parsed["id_source"] == "ocr_aadhaar"
    f = parsed["extracted_fields"]
    assert f["name"] == "Ramesh Verma"
    assert f["dob"] == "1990-08-15"
    assert f["gender"] == "male"
    assert f["aadhaar_last4"] == "9012"
    assert f["masked_aadhaar"] == "XXXX-XXXX-9012"
    assert "1234 5678 9012" not in str(parsed)

    abha_text = """
    Ayushman Bharat Health Account
    Name: Priya Sahu
    ABHA Number: 91-2345-6789-0123
    ABHA Address: priya.sahu@abdm
    Gender: Female
    DOB: 04/05/1998
    Mobile: 9876543210
    """
    parsed_abha = parse_identity_text(abha_text, doc_type="auto")
    assert parsed_abha["document_type"] == "abha"
    assert parsed_abha["extracted_fields"]["abha_id"] == "91-2345-6789-0123"
    assert parsed_abha["extracted_fields"]["abha_address"] == "priya.sahu@abdm"
    assert parsed_abha["extracted_fields"]["gender"] == "female"
    assert parsed_abha["extracted_fields"]["mobile"] == "9876543210"
    assert parsed_abha["extracted_fields"]["aadhaar_last4"] == ""


def test_patient_stores_abha_and_rejects_full_aadhaar(client: TestClient):
    # Full 12-digit Aadhaar in aadhaar_last4 must be rejected (422)
    bad = client.post(
        "/api/patients",
        json={
            "name": "Bad User",
            "age": 30,
            "gender": "male",
            "mobile": "9876500001",
            "village": "Ganiyari",
            "aadhaar_last4": "123456789012",
        },
    )
    assert bad.status_code == 422

    # Valid masked Aadhaar last 4 + ABHA ID + DOB saved and auto-queued
    good = client.post(
        "/api/patients",
        json={
            "name": "Priya Sahu",
            "age": 28,
            "gender": "female",
            "mobile": "9876500002",
            "village": "Ganiyari",
            "dob": "1998-05-04",
            "aadhaar_last4": "9012",
            "abha_id": "91-2345-6789-0123",
            "abha_address": "priya.sahu@abdm",
            "id_source": "ocr_abha",
        },
    )
    assert good.status_code == 200
    body = good.json()
    assert body["abha_id"] == "91-2345-6789-0123"
    assert body["aadhaar_last4"] == "9012"
    assert body["id_source"] == "ocr_abha"

    q = client.get("/api/emr/queue").json()["records"]
    rec = next(r for r in q if r["entity_id"] == body["patient_id"])
    assert rec["payload"]["abha_id"] == "91-2345-6789-0123"
    assert rec["payload"]["aadhaar_last4"] == "9012"
    assert rec["mapped_payload"]["patient"]["aadhaar_masked"] == "XXXX-XXXX-9012"


def test_ocr_status_and_reject_non_image(client: TestClient):
    st = client.get("/api/ocr/status")
    assert st.status_code == 200
    assert "available" in st.json()

    bad = client.post(
        "/api/ocr/scan",
        files={"file": ("note.txt", b"hello", "text/plain")},
        data={"doc_type": "auto"},
    )
    assert bad.status_code == 400
