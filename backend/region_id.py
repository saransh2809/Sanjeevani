"""Region-aware patient identifier parsing and validation for JSS centres.

Preserves complete regional identifiers (e.g., GAN-1590, BAM-1590) and
explicitly rejects bare numeric IDs (e.g., 1590) to prevent cross-centre
identifier collisions.
"""

from __future__ import annotations

import json
import os
import re
from typing import Any, Dict, List, Optional

DEFAULT_CENTRES: List[Dict[str, Any]] = [
    {"centre_code": "GAN", "name": "Ganiyari", "id_prefix": "GAN", "role": "main_centre", "is_active": True},
    {"centre_code": "SHI", "name": "Shivtarai", "id_prefix": "SHI", "role": "sub_centre", "is_active": True},
    {"centre_code": "SEM", "name": "Semaria", "id_prefix": "SEM", "role": "sub_centre", "is_active": True},
    {"centre_code": "BAM", "name": "Bamhni", "id_prefix": "BAM", "role": "sub_centre", "is_active": True},
]

_REGIONAL_ID_RE = re.compile(r"^([A-Za-z]{2,6})[\s\-_/]?(\d{1,12})$")
_BARE_NUMERIC_RE = re.compile(r"^\d+$")


def list_centres() -> List[Dict[str, Any]]:
    """Return configured JSS healthcare centres (overrideable via JSS_CENTRES_JSON)."""
    raw = os.getenv("JSS_CENTRES_JSON", "").strip()
    if raw:
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, list) and parsed:
                return [
                    {
                        "centre_code": str(c["centre_code"]).upper().strip(),
                        "name": str(c.get("name", c["centre_code"])).strip(),
                        "id_prefix": str(c.get("id_prefix", c["centre_code"])).upper().strip(),
                        "role": str(c.get("role", "sub_centre")).strip(),
                        "is_active": bool(c.get("is_active", True)),
                        "bahmni_location_uuid": str(c.get("bahmni_location_uuid", "")).strip(),
                    }
                    for c in parsed
                    if isinstance(c, dict) and c.get("centre_code")
                ]
        except (ValueError, KeyError, TypeError):
            pass
    return [dict(c, bahmni_location_uuid="") for c in DEFAULT_CENTRES]


def get_centre_map() -> Dict[str, Dict[str, Any]]:
    return {c["id_prefix"].upper(): c for c in list_centres()}


def format_regional_identifier(centre_code: str, numeric_part: str | int) -> str:
    prefix = (centre_code or "").strip().upper()
    digits = re.sub(r"\D", "", str(numeric_part))
    if not prefix or not digits:
        raise ValueError("Both regional prefix and numeric identifier are required.")
    return f"{prefix}-{digits}"


def parse_regional_identifier(raw_id: str) -> Dict[str, Any]:
    """Parse and validate a regional JSS patient identifier.

    Rejects bare numeric strings (e.g., '1590') because numeric IDs overlap
    across Ganiyari, Shivtarai, Semaria, and Bamhni.
    """
    raw = (raw_id or "").strip()
    if not raw:
        return {
            "valid": False,
            "full_identifier": "",
            "region_prefix": None,
            "numeric_part": None,
            "centre_code": None,
            "centre_name": None,
            "error": "Patient identifier is empty.",
        }

    if _BARE_NUMERIC_RE.fullmatch(raw):
        return {
            "valid": False,
            "full_identifier": "",
            "region_prefix": None,
            "numeric_part": raw,
            "centre_code": None,
            "centre_name": None,
            "error": (
                f"Numeric ID '{raw}' alone is ambiguous across JSS centres. "
                "Include the regional prefix (e.g., GAN-1590 or BAM-1590)."
            ),
        }

    m = _REGIONAL_ID_RE.fullmatch(raw)
    if not m:
        return {
            "valid": False,
            "full_identifier": "",
            "region_prefix": None,
            "numeric_part": None,
            "centre_code": None,
            "centre_name": None,
            "error": f"Invalid regional identifier format: '{raw}'. Expected format like GAN-1590.",
        }

    prefix = m.group(1).upper()
    numeric_part = m.group(2)
    centre = get_centre_map().get(prefix)
    if not centre:
        valid_prefixes = ", ".join(sorted(get_centre_map().keys()))
        return {
            "valid": False,
            "full_identifier": "",
            "region_prefix": prefix,
            "numeric_part": numeric_part,
            "centre_code": None,
            "centre_name": None,
            "error": f"Unknown regional prefix '{prefix}'. Configured prefixes: {valid_prefixes}.",
        }

    return {
        "valid": True,
        "full_identifier": f"{prefix}-{numeric_part}",
        "region_prefix": prefix,
        "numeric_part": numeric_part,
        "centre_code": centre["centre_code"],
        "centre_name": centre["name"],
        "error": None,
    }


def extract_originating_centre(patient_id: str | None) -> Optional[str]:
    parsed = parse_regional_identifier(patient_id or "")
    return parsed["centre_code"] if parsed["valid"] else None
