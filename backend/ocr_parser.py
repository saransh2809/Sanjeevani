"""Local privacy-safe OCR parser for Aadhaar and ABHA identity cards.

Key privacy guarantees:
- Card images are processed via a temporary file and immediately deleted.
- Full 12-digit Aadhaar numbers are NEVER returned or logged; only the masked
  form (`XXXX-XXXX-1234`) and last 4 digits (`1234`) are returned.
- Extracted fields are ONLY suggestions for pre-filling the registration form;
  the patient must review and submit before anything is stored in SQLite.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
from datetime import date, datetime
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional, Tuple

try:
    from PIL import Image, ImageFilter, ImageOps
    HAS_PIL = True
except ImportError:
    HAS_PIL = False

DocType = Literal["auto", "aadhaar", "abha"]

_DEFAULT_TESSERACT_CANDIDATES = [
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
]

_HEADER_NOISE_RE = re.compile(
    r"(government\s+of\s+india|unique\s+identification|authority\s+of\s+india|"
    r"uidai|mera\s+aadhaar|meri\s+pehchan|ayushman\s+bharat|health\s+account|"
    r"national\s+health\s+authority|abha\s*(number|address|id)|"
    r"\bdob\b|date\s+of\s+birth|year\s+of\s+birth|\byob\b|"
    r"\bmale\b|\bfemale\b|transgender|gender|"
    r"address|mobile|phone|email|help@|www\.|http)",
    re.IGNORECASE,
)


def find_tesseract_cmd() -> Optional[str]:
    env_cmd = os.getenv("TESSERACT_CMD", "").strip()
    if env_cmd and Path(env_cmd).exists():
        return env_cmd

    on_path = shutil.which("tesseract")
    if on_path:
        return on_path

    for candidate in _DEFAULT_TESSERACT_CANDIDATES:
        if Path(candidate).exists():
            return candidate
    return None


def get_ocr_status() -> Dict[str, Any]:
    cmd = find_tesseract_cmd()
    if not cmd:
        return {
            "available": False,
            "engine": "tesseract",
            "version": None,
            "languages": [],
            "pillow_available": HAS_PIL,
            "message": "Tesseract OCR executable not found. Manual entry remains available.",
        }

    version: Optional[str] = None
    languages: List[str] = []
    try:
        v = subprocess.run([cmd, "--version"], capture_output=True, text=True, timeout=5)
        if v.stdout:
            version = v.stdout.splitlines()[0].strip()
    except Exception:
        pass

    try:
        l = subprocess.run([cmd, "--list-langs"], capture_output=True, text=True, timeout=5)
        if l.stdout:
            lines = [ln.strip() for ln in l.stdout.splitlines() if ln.strip()]
            languages = [ln for ln in lines[1:] if ln]
    except Exception:
        pass

    return {
        "available": True,
        "engine": "tesseract",
        "version": version,
        "languages": languages,
        "pillow_available": HAS_PIL,
        "message": "Local Tesseract OCR engine is ready.",
    }


def _preprocess_image(src_path: Path, dst_path: Path) -> Path:
    if not HAS_PIL:
        return src_path

    with Image.open(src_path) as img:
        gray = ImageOps.grayscale(img)
        w, h = gray.size
        if w < 1000:
            scale = min(2.5, 1200.0 / max(w, 1))
            gray = gray.resize((int(w * scale), int(h * scale)))
        enhanced = ImageOps.autocontrast(gray)
        sharpened = enhanced.filter(ImageFilter.SHARPEN)
        sharpened.save(dst_path, format="PNG")
    return dst_path


def run_tesseract_on_bytes(image_bytes: bytes, suffix: str = ".png") -> str:
    cmd = find_tesseract_cmd()
    if not cmd:
        raise RuntimeError("Tesseract OCR is not installed or not configured.")

    available_langs = get_ocr_status().get("languages", [])
    lang = "eng+hin" if ("eng" in available_langs and "hin" in available_langs) else "eng"

    with tempfile.TemporaryDirectory(prefix="kc_ocr_") as tmpdir:
        raw_path = Path(tmpdir) / f"input{suffix if suffix.startswith('.') else '.png'}"
        prep_path = Path(tmpdir) / "preprocessed.png"
        raw_path.write_bytes(image_bytes)

        target_path = _preprocess_image(raw_path, prep_path)
        proc = subprocess.run(
            [cmd, str(target_path), "stdout", "-l", lang, "--psm", "6"],
            capture_output=True,
            text=True,
            timeout=25,
        )
        if proc.returncode != 0:
            raise RuntimeError("OCR engine could not read this image. Try a clearer photo.")
        return proc.stdout or ""


def _compute_age_from_dob(dob_iso: str) -> Optional[int]:
    try:
        dt = datetime.strptime(dob_iso, "%Y-%m-%d").date()
        today = date.today()
        age = today.year - dt.year - ((today.month, today.day) < (dt.month, dt.day))
        if 1 <= age <= 120:
            return age
    except ValueError:
        pass
    return None


def _extract_dob_and_age(text: str) -> Tuple[Optional[str], Optional[int]]:
    # DD/MM/YYYY or DD-MM-YYYY
    m = re.search(r"\b(\d{2})[/\-.](\d{2})[/\-.](\d{4})\b", text)
    if m:
        day, month, year = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if 1900 <= year <= date.today().year and 1 <= month <= 12 and 1 <= day <= 31:
            iso = f"{year:04d}-{month:02d}-{day:02d}"
            age = _compute_age_from_dob(iso)
            if age is not None:
                return iso, age

    # YYYY-MM-DD
    m2 = re.search(r"\b(19\d{2}|20\d{2})-(\d{2})-(\d{2})\b", text)
    if m2:
        iso = m2.group(0)
        age = _compute_age_from_dob(iso)
        if age is not None:
            return iso, age

    # Year of Birth only (common on older Aadhaar cards)
    m3 = re.search(r"(?:year\s+of\s+birth|yob)\s*[:\-]?\s*(19\d{2}|20\d{2})", text, re.IGNORECASE)
    if m3:
        year = int(m3.group(1))
        age = date.today().year - year
        if 1 <= age <= 120:
            return f"{year:04d}-01-01", age

    return None, None


def _extract_gender(text: str) -> Optional[str]:
    if re.search(r"\bfemale\b|\bmahila\b|\bमहिला\b", text, re.IGNORECASE):
        return "female"
    if re.search(r"\btransgender\b|\bother\b|\bअन्य\b", text, re.IGNORECASE):
        return "other"
    if re.search(r"\bmale\b|\bpurush\b|\bपुरुष\b", text, re.IGNORECASE):
        return "male"
    return None


def _extract_abha_id(text: str) -> Optional[str]:
    # 14-digit ABHA number formatted XX-XXXX-XXXX-XXXX or continuous 14 digits
    m = re.search(r"\b(\d{2})[\s\-]?(\d{4})[\s\-]?(\d{4})[\s\-]?(\d{4})\b", text)
    if m:
        return f"{m.group(1)}-{m.group(2)}-{m.group(3)}-{m.group(4)}"
    return None


def _extract_abha_address(text: str) -> Optional[str]:
    m = re.search(r"\b([a-zA-Z0-9._\-]{3,60}@(?:abdm|sbx|ndhm))\b", text, re.IGNORECASE)
    if m:
        return m.group(1).lower()
    return None


def _extract_aadhaar_last4(text: str) -> Optional[str]:
    # Match 12-digit Aadhaar (avoid matching part of a 14-digit ABHA number)
    for m in re.finditer(r"(?<!\d)(\d{4})[\s\-]?(\d{4})[\s\-]?(\d{4})(?!\d)", text):
        # Skip if immediately preceded by "XX-" or 2 digits + hyphen (ABHA pattern)
        prefix = text[max(0, m.start() - 4):m.start()]
        if re.search(r"\d{2}[\s\-]$", prefix):
            continue
        return m.group(3)
    return None


def _extract_mobile(text: str) -> Optional[str]:
    m = re.search(r"(?<!\d)([6-9]\d{9})(?!\d)", text)
    return m.group(1) if m else None


def _extract_village_or_address(text: str) -> Optional[str]:
    m = re.search(r"(?:address|village|vtc|town|city)\s*[:\-]\s*(.+)", text, re.IGNORECASE)
    if m:
        val = re.sub(r"\s+", " ", m.group(1)).strip(" ,;:-")
        return val[:120] if val else None
    return None


def _extract_name(text: str) -> Optional[str]:
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in text.splitlines()]
    # First check explicit "Name:" label
    for ln in lines:
        m = re.match(r"^(?:full\s+)?name\s*[:\-]\s*([A-Za-z][A-Za-z\s.']{2,60})$", ln, re.IGNORECASE)
        if m:
            return m.group(1).strip()

    # Fallback: first clean alphabetic line before DOB/Gender noise
    for ln in lines:
        if not ln or len(ln) < 3 or len(ln) > 60:
            continue
        if _HEADER_NOISE_RE.search(ln):
            continue
        if re.search(r"\d", ln):
            continue
        if re.fullmatch(r"[A-Za-z][A-Za-z\s.']+", ln):
            words = ln.split()
            if 1 <= len(words) <= 5:
                return ln.title() if ln.isupper() else ln
    return None


def parse_identity_text(raw_text: str, doc_type: DocType = "auto") -> Dict[str, Any]:
    """Parse OCR text from Aadhaar or ABHA card without exposing raw Aadhaar."""
    cleaned = (raw_text or "").strip()

    abha_id = _extract_abha_id(cleaned)
    abha_address = _extract_abha_address(cleaned)
    aadhaar_last4 = _extract_aadhaar_last4(cleaned)
    dob, age = _extract_dob_and_age(cleaned)
    gender = _extract_gender(cleaned)
    mobile = _extract_mobile(cleaned)
    village = _extract_village_or_address(cleaned)
    name = _extract_name(cleaned)

    detected_type: str = doc_type
    if doc_type == "auto":
        if abha_id or abha_address or re.search(r"ayushman|abha|health\s+account", cleaned, re.IGNORECASE):
            detected_type = "abha"
        elif aadhaar_last4 or re.search(r"aadhaar|unique\s+identification|uidai", cleaned, re.IGNORECASE):
            detected_type = "aadhaar"
        else:
            detected_type = "unknown"

    warnings: List[str] = []
    if not name:
        warnings.append("Could not confidently detect full name; please verify manually.")
    if not dob and not age:
        warnings.append("Could not detect Date of Birth or Age; please enter age manually.")
    if not gender:
        warnings.append("Could not detect gender; please select gender manually.")
    if aadhaar_last4:
        warnings.append("Aadhaar number was automatically masked; only the last 4 digits are retained.")

    return {
        "document_type": detected_type,
        "id_source": f"ocr_{detected_type}" if detected_type in ("aadhaar", "abha") else "manual",
        "extracted_fields": {
            "name": name or "",
            "dob": dob or "",
            "age": str(age) if age is not None else "",
            "gender": gender or "",
            "mobile": mobile or "",
            "village": village or "",
            "aadhaar_last4": aadhaar_last4 or "",
            "masked_aadhaar": f"XXXX-XXXX-{aadhaar_last4}" if aadhaar_last4 else "",
            "abha_id": abha_id or "",
            "abha_address": abha_address or "",
        },
        "warnings": warnings,
    }