"""Local privacy-safe OCR parser for Aadhaar and ABHA identity cards."""

from __future__ import annotations

import io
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
    from PIL import Image, ImageFilter, ImageOps, ImageStat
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
        oriented = ImageOps.exif_transpose(img)
        gray = ImageOps.grayscale(oriented)
        w, h = gray.size
        # Upscale smaller captures with LANCZOS so small text and single-letter initials stay crisp
        target_w = 1800
        if w < target_w:
            scale = min(3.0, float(target_w) / max(w, 1))
            gray = gray.resize((int(w * scale), int(h * scale)), Image.Resampling.LANCZOS)
        # Percentile cutoff prevents one dead/hot pixel from neutralizing autocontrast
        enhanced = ImageOps.autocontrast(gray, cutoff=(1, 1))
        sharpened = enhanced.filter(ImageFilter.UnsharpMask(radius=1.4, percent=130, threshold=3))
        # White border padding helps Tesseract 5 LSTM detect characters/initials near card edges
        padded = ImageOps.expand(sharpened, border=40, fill=255)
        padded.save(dst_path, format="PNG")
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




def assess_image_quality(image_bytes: bytes) -> Dict[str, Any]:
    """Assess uploaded document photo quality using Pillow (zero extra deps)."""
    if not HAS_PIL or not image_bytes:
        return {
            "score": None,
            "level": "unknown",
            "width": None,
            "height": None,
            "brightness": None,
            "contrast": None,
            "sharpness": None,
            "issues": [],
        }
    issues: List[str] = []
    with Image.open(io.BytesIO(image_bytes)) as img:
        oriented = ImageOps.exif_transpose(img)
        width, height = oriented.size
        gray = ImageOps.grayscale(oriented)
        stat = ImageStat.Stat(gray)
        brightness = round(float(stat.mean[0]), 1)
        contrast = round(float(stat.stddev[0]), 1)
        hist = gray.histogram()
        total_px = max(sum(hist), 1)
        # 2nd and 98th percentile dynamic range prevents flagging crisp white-background
        # document scans (small black text on white paper) as overexposed / low-contrast.
        p02 = next((i for i in range(256) if sum(hist[: i + 1]) >= total_px * 0.002), 0)
        p98 = next((i for i in range(256) if sum(hist[: i + 1]) >= total_px * 0.998), 255)
        dynamic_range = p98 - p02

        # Resize for fast, consistent edge-based blur estimate
        sample = gray.copy()
        sample.thumbnail((900, 900))
        edges = sample.filter(ImageFilter.FIND_EDGES)
        sharpness = round(float(ImageStat.Stat(edges).stddev[0]), 1)

    score = 100
    if min(width, height) < 400:
        score -= 35
        issues.append("Low image resolution — move closer or upload a clearer photo.")
    elif min(width, height) < 700:
        score -= 10
        issues.append("Moderate resolution — a sharper close-up may improve accuracy.")

    if brightness < 65:
        score -= 25
        issues.append("Image is too dark — improve lighting and retake.")
    elif brightness > 235 and dynamic_range < 120:
        score -= 20
        issues.append("Image is overexposed / washed out — avoid flash glare.")

    if contrast < 28 and dynamic_range < 100:
        score -= 20
        issues.append("Low contrast — ensure card text stands out clearly from background.")

    if sharpness < 14:
        score -= 30
        issues.append("Image appears blurry — hold steady and refocus before capturing.")
    elif sharpness < 22:
        score -= 12
        issues.append("Slightly soft focus — check extracted fields carefully.")

    score = max(0, min(100, score))
    level = "good" if score >= 75 else ("fair" if score >= 50 else "poor")
    return {
        "score": score,
        "level": level,
        "width": width,
        "height": height,
        "brightness": brightness,
        "contrast": contrast,
        "sharpness": sharpness,
        "issues": issues,
    }


def _parse_tesseract_tsv(tsv_text: str) -> Tuple[str, List[Dict[str, Any]], Optional[int]]:
    """Reconstruct text lines and per-word confidences from Tesseract TSV output."""
    lines_map: Dict[Tuple[str, str, str, str], List[str]] = {}
    words: List[Dict[str, Any]] = []
    confs: List[float] = []

    rows = tsv_text.splitlines()
    for row in rows[1:]:
        cols = row.split("\t")
        if len(cols) < 12:
            continue
        level, page, block, par, line_num = cols[0], cols[1], cols[2], cols[3], cols[4]
        if level != "5":
            continue
        text = cols[11].strip()
        if not text:
            continue
        try:
            conf = float(cols[10])
        except ValueError:
            conf = -1.0
        key = (page, block, par, line_num)
        lines_map.setdefault(key, []).append(text)
        if conf >= 0:
            confs.append(conf)
            words.append({"text": text, "norm": re.sub(r"[^a-z0-9]", "", text.lower()), "conf": conf})

    reconstructed = "\n".join(" ".join(toks) for toks in lines_map.values())
    overall = round(sum(confs) / len(confs)) if confs else None
    return reconstructed, words, overall


def _estimate_field_confidence(
    fields: Dict[str, Any],
    words: List[Dict[str, Any]],
    overall_confidence: Optional[int],
) -> Dict[str, int]:
    """Estimate per-field OCR confidence (0-100) from Tesseract word confidences."""
    out: Dict[str, int] = {}
    if not words and overall_confidence is None:
        return out
    for key, val in fields.items():
        if key in ("dob_estimated", "masked_aadhaar") or not val:
            continue
        if key in ("hindi_name", "hindi_name_source"):
            continue
        sval = str(val).strip()
        tokens = [re.sub(r"[^a-z0-9]", "", t.lower()) for t in re.split(r"[\s,/\-:]+", sval)]
        tokens = [t for t in tokens if len(t) >= 2]
        matched: List[float] = []
        for tok in tokens:
            for w in words:
                if not w["norm"]:
                    continue
                if tok == w["norm"] or (len(tok) >= 3 and (tok in w["norm"] or w["norm"] in tok)):
                    matched.append(w["conf"])
                    break
        if matched:
            out[key] = max(0, min(100, round(sum(matched) / len(matched))))
        elif overall_confidence is not None:
            out[key] = overall_confidence
    return out


def _mask_raw_ocr_text(text: str) -> str:
    """Mask 12-digit Aadhaar numbers before returning raw OCR text for debugging."""
    return re.sub(
        r"(?<!\d)(\d{4})[\s\-]?(\d{4})[\s\-]?(\d{4})(?!\d)",
        r"XXXX XXXX \3",
        text or "",
    )


def _score_ocr_pass(text: str, words: List[Dict[str, Any]], overall: Optional[int]) -> float:
    """Rank Tesseract PSM passes: reward high-confidence clean tokens + ID keywords, penalize symbol junk."""
    if not text.strip() or not words:
        return -1.0
    hi_conf = [w for w in words if w["conf"] >= 70 and re.search(r"[A-Za-z0-9\u0900-\u097F]", w["text"])]
    junk = [w for w in words if w["conf"] < 45 or (len(w["text"]) >= 3 and not re.search(r"[A-Za-z0-9\u0900-\u097F]", w["text"]))]
    kw_hits = len(re.findall(r"(government|india|aadhaar|unique|dob|birth|male|female|address|abha|\d{4}\s+\d{4}\s+\d{4})", text, re.IGNORECASE))
    base = float(overall or 0)
    return base + len(hi_conf) * 2.5 + kw_hits * 8.0 - len(junk) * 3.0


def run_tesseract_with_confidence(image_bytes: bytes, suffix: str = ".png") -> Dict[str, Any]:
    """Run local Tesseract OCR (--oem 1 --dpi 300) selecting the best layout PSM (3 vs 11, fallback 6)."""
    cmd = find_tesseract_cmd()
    if not cmd:
        raise RuntimeError("Tesseract OCR is not installed or not configured.")
    status = get_ocr_status()
    available_langs = status.get("languages", [])
    hindi_available = "hin" in available_langs
    lang = "eng+hin" if ("eng" in available_langs and hindi_available) else "eng"
    with tempfile.TemporaryDirectory(prefix="kc_ocr_") as tmpdir:
        raw_path = Path(tmpdir) / f"input{suffix if suffix.startswith('.') else '.png'}"
        prep_path = Path(tmpdir) / "preprocessed.png"
        raw_path.write_bytes(image_bytes)
        target_path = _preprocess_image(raw_path, prep_path)

        best: Optional[Dict[str, Any]] = None
        best_score = -9999.0
        for psm in ("3", "11"):
            proc = subprocess.run(
                [cmd, str(target_path), "stdout", "-l", lang, "--oem", "1", "--dpi", "300", "--psm", psm, "tsv"],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=25,
            )
            if proc.returncode != 0:
                continue
            text, words, overall = _parse_tesseract_tsv(proc.stdout or "")
            sc = _score_ocr_pass(text, words, overall)
            if sc > best_score:
                best_score = sc
                best = {
                    "raw_text": text,
                    "words": words,
                    "overall_confidence": overall,
                    "languages_used": lang,
                    "ocr_psm_used": int(psm),
                    "hindi_ocr_available": hindi_available,
                    "engine_version": status.get("version"),
                }

        if best is None or not best["raw_text"].strip():
            proc = subprocess.run(
                [cmd, str(target_path), "stdout", "-l", lang, "--oem", "1", "--dpi", "300", "--psm", "6", "tsv"],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=25,
            )
            if proc.returncode != 0:
                raise RuntimeError("OCR engine could not read this image. Try a clearer photo.")
            text, words, overall = _parse_tesseract_tsv(proc.stdout or "")
            best = {
                "raw_text": text,
                "words": words,
                "overall_confidence": overall,
                "languages_used": lang,
                "ocr_psm_used": 6,
                "hindi_ocr_available": hindi_available,
                "engine_version": status.get("version"),
            }
        return best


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


_HI_HEADER_NOISE_RE = re.compile(
    r"(भारत|सरकार|आधार|पहचान|प्राधिकरण|जन्म|तिथि|वर्ष|पुरुष|महिला|अन्य|पता|आयुष्मान|स्वास्थ्य)"
)


def split_person_name(full_name: str) -> Tuple[str, str]:
    """Split a full name into (first_name, last_name) while preserving initials.

    Examples (zero hardcoding):
      "PRANJAL A"        -> ("PRANJAL A", "")        # trailing initial stays with first name
      "SURESH K."        -> ("SURESH K.", "")        # trailing dotted initial preserved
      "PRANJAL A SHARMA" -> ("PRANJAL A", "SHARMA")  # middle initial stays with first name
      "Ramesh Kumar"     -> ("Ramesh", "Kumar")
      "Ram Kumar Verma"  -> ("Ram", "Kumar Verma")
    """
    tokens = [t.strip() for t in (full_name or "").strip().split() if t.strip()]
    if not tokens:
        return "", ""
    if len(tokens) == 1:
        return tokens[0], ""
    is_initial = lambda tok: bool(re.fullmatch(r"[A-Za-z]\.?$", tok))
    if len(tokens) == 2:
        if is_initial(tokens[1]):
            return f"{tokens[0]} {tokens[1]}", ""
        return tokens[0], tokens[1]
    # 3+ tokens: keep leading name + any immediate initial(s) in first_name, rest in last_name
    first_parts = [tokens[0]]
    idx = 1
    while idx < len(tokens) - 1 and is_initial(tokens[idx]):
        first_parts.append(tokens[idx])
        idx += 1
    if idx == len(tokens) - 1 and is_initial(tokens[idx]):
        first_parts.append(tokens[idx])
        return " ".join(first_parts), ""
    return " ".join(first_parts), " ".join(tokens[idx:])


def _looks_like_real_name(raw_line: str) -> Optional[str]:
    raw = (raw_line or "").strip()
    if not raw or len(raw) < 3 or len(raw) > 65:
        return None
    # Reject lines heavily polluted with non-alpha symbols (often garbled Hindi/QR read as Latin)
    alpha_space = len(re.findall(r"[A-Za-z\s.']", raw))
    if alpha_space / max(len(raw), 1) < 0.80:
        return None
    cand = re.sub(r"\s+", " ", re.sub(r"[^A-Za-z\s.']", "", raw)).strip(" .'")
    # Preserve trailing dot on initials like "A."
    if raw.rstrip().endswith(".") and re.search(r"\s[A-Za-z]\.$", raw.rstrip()):
        cand += "."
    if len(cand) < 3 or _HEADER_NOISE_RE.search(cand):
        return None
    words = cand.split()
    if not (1 <= len(words) <= 5):
        return None
    # Require at least one real word (>= 3 letters with a vowel) — rejects "WRT T", "Tis T", "HHE"
    real_words = [w for w in words if len(re.sub(r"[^A-Za-z]", "", w)) >= 3 and re.search(r"[aeiouyAEIOUY]", w)]
    if not real_words:
        return None
    # Reject all-uppercase gibberish with tiny ratio of vowels inside long words
    return cand


def _extract_hindi_name(text: str) -> Optional[str]:
    """Extract a real Devanagari name line directly from OCR output when present."""
    for ln in text.splitlines():
        clean = re.sub(r"\s+", " ", ln).strip()
        if not clean or not re.search(r"[\u0900-\u097F]", clean):
            continue
        if _HI_HEADER_NOISE_RE.search(clean) or re.search(r"\d", clean):
            continue
        hi_chars = len(re.findall(r"[\u0900-\u097F]", clean))
        if hi_chars >= 2 and hi_chars / max(len(clean.replace(" ", "")), 1) >= 0.7:
            return clean
    return None


def _extract_name(text: str) -> Optional[str]:
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in text.splitlines() if ln.strip()]
    # 1. Explicit Name: label
    for ln in lines:
        m = re.match(r"^(?:full\s+)?name\s*[:\-]\s*([A-Za-z][A-Za-z\s.']{2,60})$", ln, re.IGNORECASE)
        if m:
            valid = _looks_like_real_name(m.group(1))
            if valid:
                return valid

    # 2. Line(s) immediately above DOB / Year of Birth (most accurate for Aadhaar front!)
    for i, ln in enumerate(lines):
        if re.search(r"\bdob\b|date\s+of\s+birth|year\s+of\s+birth|\byob\b", ln, re.IGNORECASE):
            for back in range(1, min(4, i + 1)):
                valid = _looks_like_real_name(lines[i - back])
                if valid:
                    return valid

    # 3. Fallback: first clean name-like line
    for ln in lines:
        if re.search(r"\d", ln):
            continue
        valid = _looks_like_real_name(ln)
        if valid:
            return valid
    return None


def parse_identity_text(
    raw_text: str,
    doc_type: DocType = "auto",
    word_confidences: Optional[List[Dict[str, Any]]] = None,
    overall_confidence: Optional[int] = None,
) -> Dict[str, Any]:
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

    first_name, last_name = split_person_name(name or "")
    ocr_hindi_name = _extract_hindi_name(cleaned)
    if ocr_hindi_name:
        hindi_name = ocr_hindi_name
        hindi_name_source = "ocr"
    elif name:
        hindi_name = transliterate_name_to_hindi(name)
        hindi_name_source = "transliterated"
    else:
        hindi_name = ""
        hindi_name_source = ""

    extracted_fields = {
            "name": name or "",
            "first_name": first_name,
            "last_name": last_name,
            "hindi_name": hindi_name,
            "hindi_name_source": hindi_name_source,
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
        }
    field_confidence = _estimate_field_confidence(
        extracted_fields,
        word_confidences or [],
        overall_confidence,
    )
    if overall_confidence is not None and overall_confidence < 70:
        warnings.append(f"Overall OCR confidence is low ({overall_confidence}%) — please carefully verify every field.")
    return {
        "document_type": detected_type,
        "id_source": f"ocr_{detected_type}" if detected_type in ("aadhaar", "abha") else "manual",
        "extracted_fields": extracted_fields,
        "confidence": overall_confidence,
        "field_confidence": field_confidence,
        "requires_staff_review": True,
        "raw_text": _mask_raw_ocr_text(cleaned),
        "warnings": warnings,
    }