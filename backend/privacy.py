"""Privacy helpers for sensitive identity fields.

Aadhaar numbers must not be stored in plaintext in the database.
Use keyed HMAC-SHA256 (`aadhaar_hmac`) for duplicate detection & lookup,
plus `aadhaar_last4` for masked display (`XXXX-XXXX-1234`).
"""

from __future__ import annotations

import hashlib
import hmac
import logging
import os
import re

logger = logging.getLogger("kiosksconnect.privacy")

_DEV_FALLBACK_SECRET = "kiosksconnect-dev-only-change-in-env"
_warned_fallback = False


def _get_hmac_secret() -> bytes:
    global _warned_fallback
    secret = os.getenv("AADHAAR_HMAC_SECRET", "").strip()
    if not secret:
        if not _warned_fallback:
            logger.warning(
                "AADHAAR_HMAC_SECRET is not set; using dev-only fallback secret. "
                "Set a strong random AADHAAR_HMAC_SECRET in .env before production."
            )
            _warned_fallback = True
        secret = _DEV_FALLBACK_SECRET
    return secret.encode("utf-8")


def compute_aadhaar_hmac(aadhaar_12_digits: str) -> str:
    """Return hex HMAC-SHA256 digest of a normalized 12-digit Aadhaar number."""
    digits = re.sub(r"\D", "", (aadhaar_12_digits or "").strip())
    if len(digits) != 12:
        raise ValueError("Aadhaar number must be exactly 12 digits.")
    return hmac.new(_get_hmac_secret(), digits.encode("ascii"), hashlib.sha256).hexdigest()


def mask_aadhaar(last4: str | None) -> str | None:
    d = re.sub(r"\D", "", (last4 or "").strip())
    return f"XXXX-XXXX-{d}" if len(d) == 4 else None
