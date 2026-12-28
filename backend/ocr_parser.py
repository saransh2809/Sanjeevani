"""Local privacy-safe OCR parser for Aadhaar and ABHA identity cards."""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
import calendar
from datetime import date, datetime
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional, Tuple

from backend.transliterate import transliterate_name_to_hindi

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

_INDIAN_STATES = [
    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
    "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka",
    "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
    "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
    "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
    "Delhi", "Jammu and Kashmir", "Ladakh", "Chandigarh", "Puducherry",
]

_HEADER_NOISE_RE = re.compile(
    r"(government\s+of\s+india|unique\s+identification|authority\s+of\s+india|"
    r"uidai|mera\s+aadhaar|meri\s+pehchan|ayushman\s+bharat|health\s+account|"
    r"national\s+health\s+authority|abha\s*(number|address|id)|"
    r"\bdob\b|date\s+of\s+birth|year\s+of\s+birth|\byob\b|"
    r"\bmale\b|\bfemale\b|transgender|gender|"
    r"address|mobile|phone|email|help@|www\.|http|enrol|download)",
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
            "available": False, "engine": "tesseract", "version": None, "languages": [],
            "pillow_available": HAS_PIL, "message": "Tesseract OCR executable not found.",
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
            languages = [ln.strip() for ln in l.stdout.splitlines()[1:] if ln.strip()]
    except Exception:
        pass
    return {
        "available": True, "engine": "tesseract", "version": version,
        "languages": languages, "pillow_available": HAS_PIL,
        "message": "Local Tesseract OCR engine is ready.",
    }


def _preprocess_image(src_path: Path, dst_path: Path) -> Path:
    if not HAS_PIL:
        return src_path
    with Image.open(src_path) as img:
        gray = ImageOps.grayscale(img)
        w, _ = gray.size
        if w < 1200:
            scale = min(2.5, 1400.0 / max(w, 1))
            gray = gray.resize((int(w * scale), int(gray.size[1] * scale)))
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
        proc = subprocess.run([cmd, str(target_path), "stdout", "-l", lang, "--psm", "6"], capture_output=True, text=True, timeout=25)
        if proc.returncode != 0:
            raise RuntimeError("OCR engine could not read this image. Try a clearer photo.")
        return proc.stdout or ""


def _compute_age_parts(dob_iso: str) -> Tuple[Optional[int], Optional[int], Optional[int]]:
    try:
        dt = date.fromisoformat(dob_iso)
    except ValueError:
        return None, None, None
    today = date.today()
    if dt > today:
        return None, None, None
    years = today.year - dt.year
    months = today.month - dt.month
    days = today.day - dt.day
    if days < 0:
        months -= 1
        prev_month = today.month - 1 or 12
        prev_year = today.year if today.month > 1 else today.year - 1
        days += calendar.monthrange(prev_year, prev_month)[1]
    if months < 0:
        years -= 1
        months += 12
    if not (0 <= years <= 120):
        return None, None, None
    return years, months, days


def _extract_dob_and_age(text: str) -> Tuple[Optional[str], Optional[int], Optional[int], Optional[int], bool]:
    m = re.search(r"\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})\b", text)
    if m:
        d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        try:
            iso = date(y, mo, d).isoformat()
            yrs, mos, dys = _compute_age_parts(iso)
            if yrs is not None:
                return iso, yrs, mos, dys, False
        except ValueError:
            pass
    m2 = re.search(r"\b(19\d{2}|20\d{2})-(\d{2})-(\d{2})\b", text)
    if m2:
        yrs, mos, dys = _compute_age_parts(m2.group(0))
        if yrs is not None:
            return m2.group(0), yrs, mos, dys, False
    m3 = re.search(r"(?:year\s+of\s+birth|yob)\s*[:\-]?\s*(19\d{2}|20\d{2})", text, re.IGNORECASE)
    if m3:
        year = int(m3.group(1))
        age = date.today().year - year
        if 1 <= age <= 120:
            return None, age, None, None, True
    return None, None, None, None, False


def _extract_gender(text: str) -> Optional[str]:
    if re.search(r"\bfemale\b|\bmahila\b|\bमहिला\b|/\s*f\b", text, re.IGNORECASE):
        return "female"
    if re.search(r"\btransgender\b|\bother\b|\bअन्य\b", text, re.IGNORECASE):
        return "other"
    if re.search(r"\bmale\b|\bpurush\b|\bपुरुष\b|/\s*m\b", text, re.IGNORECASE):
        return "male"
    return None


def _extract_abha_id(text: str) -> Optional[str]:
    m = re.search(r"\b(\d{2})[\s\-]?(\d{4})[\s\-]?(\d{4})[\s\-]?(\d{4})\b", text)
    return f"{m.group(1)}-{m.group(2)}-{m.group(3)}-{m.group(4)}" if m else None


def _extract_abha_address(text: str) -> Optional[str]:
    m = re.search(r"\b([a-zA-Z0-9._\-]{3,60}@(?:abdm|sbx|ndhm))\b", text, re.IGNORECASE)
    return m.group(1).lower() if m else None


def _extract_aadhaar_last4(text: str) -> Optional[str]:
    for m in re.finditer(r"(?<!\d)(\d{4})[\s\-]+(\d{4})[\s\-]+(\d{4})(?!\d)", text):
        prefix = text[max(0, m.start() - 4):m.start()]
        if re.search(r"\d{2}[\s\-]$", prefix):
            continue
        return m.group(3)
    return None


def _extract_mobile(text: str) -> Optional[str]:
    # Prefer labeled mobile/phone numbers first (allows +91, spaces, dashes)
    labeled = re.search(
        r"(?:mobile|mob|phone|ph|tel|contact)\s*(?:no\.?|number)?\s*[:\-.]?\s*(?:\+?91[\s\-]?)?([6-9]\d{4}[\s\-]?\d{5}|[6-9]\d{9})\b",
        text,
        re.IGNORECASE,
    )
    if labeled:
        digits = re.sub(r"\D", "", labeled.group(1))
        if len(digits) == 10 and digits[0] in "6789":
            return digits
    # Fallback: standalone 10-digit Indian mobile (with optional +91 or space/dash split)
    m = re.search(r"(?<![\d\-])(?:\+?91[\s\-]+)?([6-9]\d{4}[\s\-]?\d{5})(?![\d\-])", text)
    if m:
        digits = re.sub(r"\D", "", m.group(1))
        if len(digits) == 10 and digits[0] in "6789":
            return digits
    return None


def _extract_father_or_careof(text: str) -> Optional[str]:
    m = re.search(r"(?:S/O|D/O|W/O|C/O|S\.O|D\.O|W\.O|C\.O)\s*[:\-.,]?\s*([A-Za-z][A-Za-z\s.']{2,55})", text, re.IGNORECASE)
    if m:
        val = re.split(r"[,;\n]", m.group(1))[0].strip()
        return val.title() if val.isupper() else val
    return None


def _extract_address_parts(text: str) -> Dict[str, str]:
    out = {"house_street": "", "village": "", "gram_panchayat": "", "tehsil": "", "district": "", "state": ""}
    m_addr = re.search(r"address\s*[:\-]?\s*(.+)", text, re.IGNORECASE | re.DOTALL)
    block = m_addr.group(1) if m_addr else text
    # Trim after pincode or Aadhaar number
    m_pin = re.search(r"\b\d{6}\b", block)
    if m_addr and m_pin:
        block = block[:m_pin.end()]
    flat = re.sub(r"\s+", " ", block).strip()

    for st in _INDIAN_STATES:
        if re.search(rf"\b{re.escape(st)}\b", flat, re.IGNORECASE):
            out["state"] = st
            break

    m_dist = re.search(r"(?<!sub[\s\-])(?<!sub)\b(?:dist(?:rict)?)\s*[:\-.,]?\s*([A-Za-z][A-Za-z\s]{2,35})", flat, re.IGNORECASE)
    if m_dist:
        out["district"] = re.split(r"[,;\-\d]", m_dist.group(1))[0].strip().title()

    m_sub = re.search(r"(?:tehsil|tahsil|taluk[a]?|block|sub[\s\-]?dist(?:rict)?)\s*[:\-.,]?\s*([A-Za-z][A-Za-z\s]{2,35})", flat, re.IGNORECASE)
    if m_sub:
        out["tehsil"] = re.split(r"[,;\-\d]", m_sub.group(1))[0].strip().title()

    m_po = re.search(r"(?:P\.?O\.?|post\s*office)\s*[:\-.,]?\s*([A-Za-z][A-Za-z\s]{2,35})", flat, re.IGNORECASE)
    if m_po:
        out["gram_panchayat"] = re.split(r"[,;\-\d]", m_po.group(1))[0].strip().title()

    m_vil = re.search(r"(?:village|vtc|vill\.?)\s*[:\-.,]?\s*([A-Za-z][A-Za-z\s]{2,35})", flat, re.IGNORECASE)
    if m_vil:
        out["village"] = re.split(r"[,;\-\d]", m_vil.group(1))[0].strip().title()
    elif out["gram_panchayat"]:
        out["village"] = out["gram_panchayat"]

    if m_addr:
        cleaned = re.sub(r"(?:S/O|D/O|W/O|C/O)[^,\n]*[,;]?\s*", "", flat, flags=re.IGNORECASE).strip(" ,;-")
        out["house_street"] = cleaned[:140]
        if not out["village"]:
            segs = [s.strip() for s in cleaned.split(",") if s.strip() and not re.search(r"\d{6}", s)]
            if segs:
                out["village"] = segs[0][:60]
    return out


def _extract_name(text: str) -> Optional[str]:
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in text.splitlines()]
    # 1. Explicit Name: label
    for ln in lines:
        m = re.match(r"^(?:full\s+)?name\s*[:\-]\s*([A-Za-z][A-Za-z\s.']{2,60})$", ln, re.IGNORECASE)
        if m:
            v = m.group(1).strip()
            return v.title() if v.isupper() else v

    # 2. Line immediately above DOB / Year of Birth (most accurate for Aadhaar front!)
    for i, ln in enumerate(lines):
        if re.search(r"\bdob\b|date\s+of\s+birth|year\s+of\s+birth|\byob\b", ln, re.IGNORECASE):
            for back in range(1, min(3, i + 1)):
                cand = re.sub(r"[^A-Za-z\s.']", "", lines[i - back]).strip()
                if len(cand) >= 3 and not _HEADER_NOISE_RE.search(cand) and 1 <= len(cand.split()) <= 5:
                    return cand.title() if cand.isupper() else cand

    # 3. Fallback: first clean alphabetic line
    for ln in lines:
        if 3 <= len(ln) <= 60 and not _HEADER_NOISE_RE.search(ln) and not re.search(r"\d", ln):
            if re.fullmatch(r"[A-Za-z][A-Za-z\s.']+", ln) and 1 <= len(ln.split()) <= 5:
                return ln.title() if ln.isupper() else ln
    return None


def parse_identity_text(raw_text: str, doc_type: DocType = "auto") -> Dict[str, Any]:
    cleaned = (raw_text or "").strip()
    abha_id = _extract_abha_id(cleaned)
    abha_address = _extract_abha_address(cleaned)
    aadhaar_last4 = _extract_aadhaar_last4(cleaned)
    dob, age, age_months, age_days, dob_estimated = _extract_dob_and_age(cleaned)
    gender = _extract_gender(cleaned)
    mobile = _extract_mobile(cleaned)
    father_husband_name = _extract_father_or_careof(cleaned)
    addr = _extract_address_parts(cleaned)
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
    if aadhaar_last4:
        warnings.append("Aadhaar number masked to last 4 digits.")
    if not name:
        warnings.append("Name not detected clearly — please check manually.")
    if not dob and not age:
        warnings.append("DOB/Age not detected — please enter age manually.")
    elif dob_estimated:
        warnings.append("Only Year of Birth detected (no month/day) — enter exact DOB if available.")

    return {
        "document_type": detected_type,
        "id_source": f"ocr_{detected_type}" if detected_type in ("aadhaar", "abha") else "manual",
        "extracted_fields": {
            "name": name or "",
            "hindi_name": transliterate_name_to_hindi(name or ""),
            "dob": dob or "",
            "dob_estimated": dob_estimated,
            "age": str(age) if age is not None else "",
            "age_months": str(age_months) if age_months is not None else "",
            "age_days": str(age_days) if age_days is not None else "",
            "gender": gender or "",
            "father_husband_name": father_husband_name or "",
            "mobile": mobile or "",
            "house_street": addr["house_street"],
            "village": addr["village"],
            "gram_panchayat": addr["gram_panchayat"],
            "tehsil": addr["tehsil"],
            "district": addr["district"],
            "state": addr["state"],
            "aadhaar_last4": aadhaar_last4 or "",
            "masked_aadhaar": f"XXXX-XXXX-{aadhaar_last4}" if aadhaar_last4 else "",
            "abha_id": abha_id or "",
            "abha_address": abha_address or "",
        },
        "warnings": warnings,
    }