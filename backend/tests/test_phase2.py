"""Phase 2 tests: Region Identification, Explainable Matching, and Aadhaar HMAC Privacy."""

from __future__ import annotations

import sqlite3
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend import emr_sync, main
from backend.patient_matching import match_patients
from backend.privacy import compute_aadhaar_hmac
from backend.region_id import format_regional_identifier, parse_regional_identifier


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "phase2_test.db"
    monkeypatch.setattr(main, "DATABASE_PATH", db_file)
    monkeypatch.setattr(emr_sync, "DATABASE_PATH", db_file)
    monkeypatch.setenv("AADHAAR_HMAC_SECRET", "test-secret-for-phase2")
    main.initialize_database()
    emr_sync.initialize_sync_queue()
    with TestClient(main.app) as c:
        yield c, db_file


def test_centres_endpoint_lists_all_four_locations(client):
    c, _ = client
    res = c.get("/api/centres")
    assert res.status_code == 200
    codes = {row["centre_code"] for row in res.json()["centres"]}
    assert {"GAN", "SHI", "SEM", "BAM"}.issubset(codes)


def test_regional_identifier_parser_rejects_bare_numeric():
    gan = parse_regional_identifier("GAN-1590")
    assert gan["valid"] is True
    assert gan["full_identifier"] == "GAN-1590"
    assert gan["region_prefix"] == "GAN"
    assert gan["numeric_part"] == "1590"
    assert gan["centre_name"] == "Ganiyari"

    bam = parse_regional_identifier("bam 1590")
    assert bam["valid"] is True
    assert bam["full_identifier"] == "BAM-1590"
    assert bam["centre_name"] == "Bamhni"

    bare = parse_regional_identifier("1590")
    assert bare["valid"] is False
    assert "ambiguous" in bare["error"].lower()

    unknown = parse_regional_identifier("XYZ-1590")
    assert unknown["valid"] is False
    assert "Unknown regional prefix" in unknown["error"]

    assert format_regional_identifier("shi", 42) == "SHI-42"


def test_parse_identifier_endpoint(client):
    c, _ = client
    ok = c.post("/api/identifiers/parse", json={"identifier": "GAN-1590"})
    assert ok.status_code == 200
    assert ok.json()["full_identifier"] == "GAN-1590"

    bad = c.post("/api/identifiers/parse", json={"identifier": "1590"})
    assert bad.status_code == 400
    assert bad.json()["detail"]["valid"] is False


def test_gan_1590_and_bam_1590_never_collide():
    candidates = [
        {"patient_id": "p1", "emr_identifier": "GAN-1590", "originating_centre": "GAN", "name": "Ramesh Verma", "dob": "1990-08-15", "gender": "male", "village": "Ganiyari", "mobile": "9876500001"},
        {"patient_id": "p2", "emr_identifier": "BAM-1590", "originating_centre": "BAM", "name": "Mahesh Sahu", "dob": "1985-02-10", "gender": "male", "village": "Bamhni", "mobile": "9876500002"},
    ]

    gan_res = match_patients({"regional_id": "GAN-1590"}, candidates)
    assert gan_res["total_matches"] == 1
    assert gan_res["matches"][0]["patient_id"] == "p1"
    assert gan_res["matches"][0]["confidence_level"] == "exact"
    assert gan_res["requires_staff_review"] is True

    bam_res = match_patients({"regional_id": "BAM-1590"}, candidates)
    assert bam_res["total_matches"] == 1
    assert bam_res["matches"][0]["patient_id"] == "p2"

    # Bare numeric ID must NOT match either record.
    bare_res = match_patients({"regional_id": "1590"}, candidates)
    assert bare_res["total_matches"] == 0
    assert bare_res["warnings"]


def test_fuzzy_name_matching_is_explainable_and_requires_review(client):
    c, _ = client
    p = c.post(
        "/api/patients",
        json={
            "name": "Ramesh Verma",
            "age": 36,
            "gender": "male",
            "dob": "1990-08-15",
            "mobile": "9876543210",
            "village": "Ganiyari",
        },
    )
    assert p.status_code == 200

    res = c.post(
        "/api/patients/match",
        json={
            "name": "Ramesh Vermaa",
            "dob": "1990-08-15",
            "gender": "male",
            "village": "Ganiyari",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["requires_staff_review"] is True
    assert body["total_matches"] >= 1
    top = body["matches"][0]
    assert top["name"] == "Ramesh Verma"
    assert top["confidence_level"] in ("high", "possible")
    assert any("Name similarity" in r for r in top["reasons"])
    assert any("Same date of birth" in r for r in top["reasons"])


def test_aadhaar_stored_as_hmac_not_plaintext(client):
    c, db_file = client
    valid_aadhaar = "234567890124"

    res = c.post(
        "/api/patients",
        json={
            "name": "Privacy Check",
            "age": 40,
            "gender": "female",
            "mobile": "9876501111",
            "village": "Ganiyari",
            "aadhaar_number": valid_aadhaar,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["aadhaar_number"] is None
    assert body["aadhaar_last4"] == "0124"

    with sqlite3.connect(db_file) as conn:
        row = conn.execute(
            "SELECT aadhaar_number, aadhaar_hmac, aadhaar_last4 FROM patients WHERE patient_id = ?",
            (body["patient_id"],),
        ).fetchone()
    assert row[0] is None
    assert row[1] == compute_aadhaar_hmac(valid_aadhaar)
    assert row[2] == "0124"
