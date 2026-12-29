"""Phase 3 tests: Image quality assessment, TSV confidence scoring, and OCR vs staff provenance."""

from __future__ import annotations

import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from backend import emr_sync, main
from backend.ocr_parser import _parse_tesseract_tsv, assess_image_quality, parse_identity_text


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "phase3_test.db"
    monkeypatch.setattr(main, "DATABASE_PATH", db_file)
    monkeypatch.setattr(emr_sync, "DATABASE_PATH", db_file)
    monkeypatch.setenv("AADHAAR_HMAC_SECRET", "test-secret-for-phase3")
    main.initialize_database()
    emr_sync.initialize_sync_queue()
    with TestClient(main.app) as c:
        yield c


def _make_png(size, bg_color, draw_lines=False) -> bytes:
    img = Image.new("RGB", size, bg_color)
    if draw_lines:
        d = ImageDraw.Draw(img)
        for y in range(60, size[1] - 60, 45):
            d.rectangle([60, y, size[0] - 60, y + 18], fill=(15, 23, 42))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_image_quality_distinguishes_good_vs_poor():
    good_bytes = _make_png((1200, 800), (240, 240, 240), draw_lines=True)
    q_good = assess_image_quality(good_bytes)
    assert q_good["level"] == "good"
    assert q_good["score"] >= 75

    poor_bytes = _make_png((200, 150), (25, 25, 25), draw_lines=False)
    q_poor = assess_image_quality(poor_bytes)
    assert q_poor["level"] == "poor"
    assert q_poor["score"] < 50
    assert any("resolution" in i.lower() for i in q_poor["issues"])
    assert any("dark" in i.lower() for i in q_poor["issues"])
    assert any("blur" in i.lower() for i in q_poor["issues"])


def test_parse_tsv_and_field_confidence():
    header = "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext"
    rows = [
        header,
        "5\t1\t1\t1\t1\t1\t10\t10\t50\t20\t94\tRamesh",
        "5\t1\t1\t1\t1\t2\t70\t10\t50\t20\t88\tVerma",
        "5\t1\t1\t1\t2\t1\t10\t40\t40\t20\t60\tDOB:",
        "5\t1\t1\t1\t2\t2\t60\t40\t80\t20\t55\t14/05/1992",
        "5\t1\t1\t1\t3\t1\t10\t70\t40\t20\t92\tMale",
    ]
    text, words, overall = _parse_tesseract_tsv("\n".join(rows))
    assert "Ramesh Verma" in text
    assert overall == round((94 + 88 + 60 + 55 + 92) / 5)

    parsed = parse_identity_text(text, word_confidences=words, overall_confidence=overall)
    assert parsed["requires_staff_review"] is True
    assert parsed["confidence"] == overall
    assert parsed["field_confidence"]["name"] == 91
    assert parsed["field_confidence"]["gender"] == 92

    low_parsed = parse_identity_text(text, word_confidences=words, overall_confidence=55)
    assert any("low" in w.lower() for w in low_parsed["warnings"])


def test_provenance_tracks_ocr_error_correction_and_staff_confirmation(client: TestClient):
    res = client.post(
        "/api/patients",
        json={
            "name": "Ramesh Verma",
            "age": 34,
            "gender": "male",
            "dob": "1992-05-14",
            "mobile": "9876543210",
            "village": "Ganiyari",
            "id_source": "ocr_aadhaar",
            "staff_confirmed": True,
            "reviewed_by": "nurse_asha",
            "ocr_snapshot": {
                "name": "Ramesh Vermaa",
                "dob": "1992-05-14",
                "gender": "male",
                "village": "Ganiyari",
            },
            "ocr_confidence": {
                "name": 64,
                "dob": 92,
                "gender": 95,
                "village": 88,
            },
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["verification_status"] == "staff_confirmed"
    assert body["confirmed_by"] == "nurse_asha"

    prov = client.get(f"/api/patients/{body['patient_id']}/provenance")
    assert prov.status_code == 200
    fields = {f["field_name"]: f for f in prov.json()["fields"]}
    assert fields["name"]["ocr_value"] == "Ramesh Vermaa"
    assert fields["name"]["confirmed_value"] == "Ramesh Verma"
    assert fields["name"]["ocr_confidence"] == 64
    assert fields["name"]["was_corrected"] == 1
    assert fields["dob"]["was_corrected"] == 0


def test_unconfirmed_ocr_patient_marked_unverified(client: TestClient):
    res = client.post(
        "/api/patients",
        json={
            "name": "Unverified Scan",
            "age": 30,
            "gender": "female",
            "mobile": "9876509999",
            "village": "Semaria",
            "id_source": "ocr_aadhaar",
            "staff_confirmed": False,
        },
    )
    assert res.status_code == 200
    assert res.json()["verification_status"] == "unverified_ocr"
