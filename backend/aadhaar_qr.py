"""Pure-Python decoder for UIDAI Aadhaar Secure QR (v1/v2/v3), XML QR, and ABHA JSON QR.

Privacy guarantee:
- The UIDAI Secure QR format never embeds the full Aadhaar number at all
  (only a reference ID containing the last 4 digits), so this decoder can
  never expose more than that from it.
- The older Aadhaar XML QR (<PrintLetterBarcodeData uid="...">) does embed
  the full number. Since Aadhaar is now the patient's unique identifier,
  a checksum-valid `uid` there is returned as `aadhaar_number` so the
  registration flow can match it against existing patients; `aadhaar_last4`
  and `masked_aadhaar` are still emitted for on-screen display.
"""

from __future__ import annotations

import calendar
import html
import json
import re
import xml.etree.ElementTree as ET
import zlib
from datetime import date
from typing import Any, Dict, List, Optional, Tuple

from backend.transliterate import transliterate_name_to_hindi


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


def _verhoeff_valid(number: str) -> bool:
    checksum = 0
    for i, digit in enumerate(reversed(number)):
        checksum = _VERHOEFF_D[checksum][_VERHOEFF_P[i % 8][int(digit)]]
    return checksum == 0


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


def _normalize_dob(raw: str) -> Tuple[str, str, str, str, bool]:
    """Return (dob_iso, age_years, age_months, age_days, dob_estimated)."""
    s = (raw or "").strip()
    if not s:
        return "", "", "", "", False

    # DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
    m = re.fullmatch(r"(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})", s)
    if m:
        d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        try:
            iso = date(y, mo, d).isoformat()
            yrs, mos, dys = _compute_age_parts(iso)
            if yrs is not None:
                return iso, str(yrs), str(mos), str(dys), False
        except ValueError:
            pass

    # YYYY-MM-DD or YYYY/MM/DD
    m2 = re.fullmatch(r"(19\d{2}|20\d{2})[/\-.](\d{1,2})[/\-.](\d{1,2})", s)
    if m2:
        y, mo, d = int(m2.group(1)), int(m2.group(2)), int(m2.group(3))
        try:
            iso = date(y, mo, d).isoformat()
            yrs, mos, dys = _compute_age_parts(iso)
            if yrs is not None:
                return iso, str(yrs), str(mos), str(dys), False
        except ValueError:
            pass

    # Year of birth only (do NOT fabricate Jan 1 month/day)
    m3 = re.fullmatch(r"(19\d{2}|20\d{2})", s) or re.search(r"\b(19\d{2}|20\d{2})\b", s)
    if m3:
        year = int(m3.group(1))
        age = date.today().year - year
        if 1 <= age <= 120:
            return "", str(age), "", "", True

    return "", "", "", "", False


def _normalize_mobile(raw: str) -> str:
    s = (raw or "").strip()
    if not s:
        return ""
    digits = re.sub(r"\D", "", s)
    # Strip leading 91 country code or 0 trunk prefix
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if len(digits) == 10 and digits[0] in "6789":
        return digits
    return ""


def _normalize_gender(raw: str) -> str:
    g = (raw or "").strip().lower()
    if g.startswith("f") or "female" in g or "महिला" in g:
        return "female"
    if g.startswith("m") or "male" in g or "पुरुष" in g:
        return "male"
    if g.startswith("t") or "trans" in g or "other" in g or "अन्य" in g:
        return "other"
    return ""


def _clean_care_of(raw: str) -> str:
    return re.sub(r"^(?:S/O|D/O|W/O|C/O|S\.O|D\.O|W\.O|C\.O)\s*[:\-.,]?\s*", "", (raw or "").strip(), flags=re.IGNORECASE).strip()


def _format_abha(digits: str) -> str:
    d = re.sub(r"\D", "", digits)[:14]
    return "-".join(p for p in (d[0:2], d[2:6], d[6:10], d[10:14]) if p)


def _decode_uidai_secure_qr(numeric_str: str) -> Dict[str, Any]:
    big_int = int(numeric_str)
    byte_len = (big_int.bit_length() + 7) // 8
    raw_bytes = big_int.to_bytes(byte_len, byteorder="big")
    decompressed = zlib.decompress(raw_bytes)

    parts = decompressed.split(b"\xff")
    decoded_parts = [p.decode("latin-1", errors="ignore").strip() for p in parts]

    idx = 0
    version = ""
    if decoded_parts and re.fullmatch(r"V\d+", decoded_parts[0]):
        version = decoded_parts[0]
        idx = 1

    def get(offset: int) -> str:
        pos = idx + offset
        return decoded_parts[pos] if pos < len(decoded_parts) else ""

    has_indicator = version != "" or (len(decoded_parts) > 15 and decoded_parts[0] in ("0", "1", "2", "3"))
    shift = 0 if has_indicator else -1

    ref_id = get(1 + shift)
    last4 = ref_id[:4] if len(ref_id) >= 4 and ref_id[:4].isdigit() else ""

    name = get(2 + shift)
    dob_iso, age, age_months, age_days, dob_est = _normalize_dob(get(3 + shift))
    gender = _normalize_gender(get(4 + shift))
    care_of = _clean_care_of(get(5 + shift))
    district = get(6 + shift)
    landmark = get(7 + shift)
    house = get(8 + shift)
    location = get(9 + shift)
    postoffice = get(11 + shift)
    state = get(12 + shift)
    street = get(13 + shift)
    subdistrict = get(14 + shift)
    vtc = get(15 + shift)

    house_street = ", ".join(p for p in (house, street, landmark) if p)
    village = vtc or location or postoffice

    warnings: List[str] = []
    if last4:
        warnings.append("UIDAI Secure QR decoded; Aadhaar masked to last 4 digits.")
    if dob_est:
        warnings.append("QR only contains Year of Birth (no month/day) — enter exact DOB if available.")
    warnings.append("Mobile number is not stored in Aadhaar QR (UIDAI privacy rule) — enter it manually.")
    if not name:
        warnings.append("Could not read name from QR payload.")

    return {
        "document_type": "aadhaar_secure_qr",
        "id_source": "qr_scan",
        "extracted_fields": {
            "name": name,
            "hindi_name": transliterate_name_to_hindi(name),
            "dob": dob_iso,
            "dob_estimated": dob_est,
            "age": age,
            "age_months": age_months,
            "age_days": age_days,
            "gender": gender,
            "father_husband_name": care_of,
            "house_street": house_street,
            "village": village,
            "gram_panchayat": postoffice,
            "tehsil": subdistrict,
            "district": district,
            "state": state,
            "mobile": "",
            "aadhaar_last4": last4,
            "aadhaar_number": "",
            "masked_aadhaar": f"XXXX-XXXX-{last4}" if last4 else "",
            "abha_id": "",
            "abha_address": "",
        },
        "warnings": warnings,
    }


def _parse_xml_attrs(raw: str) -> Dict[str, str]:
    cleaned = html.unescape(raw.strip())
    start = cleaned.find("<")
    if start >= 0:
        cleaned = cleaned[start:]
    try:
        elem = ET.fromstring(cleaned)
        return {k.lower(): (v or "").strip() for k, v in elem.attrib.items()}
    except ET.ParseError:
        pass

    attrs: Dict[str, str] = {}
    for m in re.finditer(r"""([a-zA-Z_][\w\-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')""", cleaned):
        key = m.group(1).lower()
        val = (m.group(2) if m.group(2) is not None else m.group(3) or "").strip()
        attrs[key] = html.unescape(val)
    return attrs


def decode_qr_payload(raw_text: str) -> Dict[str, Any]:
    raw = (raw_text or "").strip()
    if not raw:
        raise ValueError("Empty QR payload.")

    # 1. UIDAI Secure QR (pure large integer string)
    if re.fullmatch(r"\d{50,}", raw):
        return _decode_uidai_secure_qr(raw)

    # 2. ABHA JSON QR
    if raw.startswith("{"):
        try:
            obj = json.loads(raw)
            if isinstance(obj, dict):
                dob_iso, age, age_months, age_days, dob_est = _normalize_dob(str(obj.get("dob", "")))
                hidn = re.sub(r"\D", "", str(obj.get("hidn") or obj.get("abhaNumber") or obj.get("abha_id") or ""))
                mobile = _normalize_mobile(str(obj.get("mobile") or obj.get("phone") or ""))
                warnings: List[str] = []
                if dob_est:
                    warnings.append("QR only contains Year of Birth (no month/day) — enter exact DOB if available.")
                return {
                    "document_type": "abha_qr",
                    "id_source": "qr_scan",
                    "extracted_fields": {
                        "name": str(obj.get("name") or obj.get("fullName") or "").strip(),
                        "hindi_name": transliterate_name_to_hindi(str(obj.get("name") or obj.get("fullName") or "").strip()),
                        "dob": dob_iso,
                        "dob_estimated": dob_est,
                        "age": age,
                        "age_months": age_months,
                        "age_days": age_days,
                        "gender": _normalize_gender(str(obj.get("gender", ""))),
                        "father_husband_name": "",
                        "house_street": str(obj.get("address") or "").strip(),
                        "village": str(obj.get("village") or obj.get("town") or obj.get("address") or "").strip(),
                        "gram_panchayat": "",
                        "tehsil": str(obj.get("subDistrict") or "").strip(),
                        "district": str(obj.get("dist") or obj.get("district") or "").strip(),
                        "state": str(obj.get("state") or "").strip(),
                        "mobile": mobile,
                        "aadhaar_last4": "",
                        "aadhaar_number": "",
                        "masked_aadhaar": "",
                        "abha_id": _format_abha(hidn) if len(hidn) >= 14 else "",
                        "abha_address": str(obj.get("hid") or obj.get("phrAddress") or obj.get("abhaAddress") or "").strip(),
                    },
                    "warnings": warnings,
                }
        except json.JSONDecodeError:
            pass

    # 3. Aadhaar XML QR (<PrintLetterBarcodeData ... />)
    if "<" in raw and re.search(r"uid\s*=", raw, re.IGNORECASE):
        attrs = _parse_xml_attrs(raw)
        uid = re.sub(r"\D", "", attrs.get("uid", ""))
        last4 = uid[-4:] if len(uid) >= 4 else ""
        full_aadhaar_number = uid if len(uid) == 12 and _verhoeff_valid(uid) else ""
        dob_raw = attrs.get("dob") or attrs.get("yob") or ""
        dob_iso, age, age_months, age_days, dob_est = _normalize_dob(dob_raw)
        house_street = ", ".join(
            p for p in (attrs.get("house", ""), attrs.get("street", ""), attrs.get("lm", ""), attrs.get("loc", "")) if p
        )
        village = attrs.get("vtc") or attrs.get("loc") or attrs.get("po") or ""
        po = attrs.get("po") or ""
        care_of = _clean_care_of(attrs.get("co") or attrs.get("gname") or "")
        mobile = _normalize_mobile(
            attrs.get("mobile")
            or attrs.get("mob")
            or attrs.get("phone")
            or attrs.get("tel")
            or attrs.get("contact")
            or attrs.get("m")
            or ""
        )
        warnings = []
        if last4:
            warnings.append("Aadhaar masked to last 4 digits.")
        if dob_est:
            warnings.append("QR only contains Year of Birth (no month/day) — enter exact DOB if available.")
        if not mobile:
            warnings.append("Mobile number is not stored in Aadhaar QR — enter it manually or scan card with printed number.")
        return {
            "document_type": "aadhaar_xml_qr",
            "id_source": "qr_scan",
            "extracted_fields": {
                "name": attrs.get("name", ""),
                "hindi_name": attrs.get("name_hi") or attrs.get("hindi_name") or transliterate_name_to_hindi(attrs.get("name", "")),
                "dob": dob_iso,
                "dob_estimated": dob_est,
                "age": age,
                "age_months": age_months,
                "age_days": age_days,
                "gender": _normalize_gender(attrs.get("gender", "")),
                "father_husband_name": care_of,
                "house_street": house_street,
                "village": village,
                "gram_panchayat": po,
                "tehsil": attrs.get("subdist", ""),
                "district": attrs.get("dist", ""),
                "state": attrs.get("state", ""),
                "mobile": mobile,
                "aadhaar_last4": last4,
                "aadhaar_number": full_aadhaar_number,
                "masked_aadhaar": f"XXXX-XXXX-{last4}" if last4 else "",
                "abha_id": "",
                "abha_address": "",
            },
            "warnings": warnings,
        }

    # 4. Plain text fallback
    abha_match = re.search(r"\b(\d{2})[\s\-]?(\d{4})[\s\-]?(\d{4})[\s\-]?(\d{4})\b", raw)
    addr_match = re.search(r"([a-zA-Z0-9._\-]{3,60}@(?:abdm|sbx|ndhm))", raw, re.IGNORECASE)
    aadhaar_match = re.search(r"(?<!\d)\d{4}[\s\-]?\d{4}[\s\-]?(\d{4})(?!\d)", raw)
    last4 = aadhaar_match.group(1) if (not abha_match and aadhaar_match) else ""
    return {
        "document_type": "qr_text",
        "id_source": "qr_scan",
        "extracted_fields": {
            "name": "",
            "hindi_name": "",
            "dob": "",
            "dob_estimated": False,
            "age": "",
            "age_months": "",
            "age_days": "",
            "gender": "",
            "father_husband_name": "",
            "house_street": "",
            "village": "",
            "gram_panchayat": "",
            "tehsil": "",
            "district": "",
            "state": "",
            "mobile": "",
            "aadhaar_last4": last4,
            "aadhaar_number": "",
            "masked_aadhaar": f"XXXX-XXXX-{last4}" if last4 else "",
            "abha_id": f"{abha_match.group(1)}-{abha_match.group(2)}-{abha_match.group(3)}-{abha_match.group(4)}" if abha_match else "",
            "abha_address": addr_match.group(1).lower() if addr_match else "",
        },
        "warnings": ["Aadhaar masked to last 4 digits."] if last4 else ["QR did not contain structured demographic fields."],
    }
