"""Phase 5: Pluggable adapter for the existing JSS patient-registration application.

IMPORTANT:
- Never invents JSS API endpoints or database schemas.
- Default mode (`unconfigured`) honestly reports that the external JSS API is not yet confirmed.
- `mock` mode (`JSS_ADAPTER_MODE=mock`) simulates the existing JSS web app for testing
  multi-centre ID generation (`GAN-1590`, `BAM-1590`, etc.) and collision-safe search.
- `http` mode is guarded behind `JSS_API_BASE_URL` + `JSS_API_PATHS_CONFIRMED=true`.
"""

from __future__ import annotations

import os
from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional

from backend.region_id import format_regional_identifier, get_centre_map, parse_regional_identifier


class JSSAdapterError(RuntimeError):
    """Raised when the external JSS registration adapter cannot fulfill a request."""


class JSSRegistrationAdapter(ABC):
    @abstractmethod
    def status(self) -> Dict[str, Any]:
        raise NotImplementedError

    @abstractmethod
    def search_patients(
        self,
        regional_id: Optional[str] = None,
        name: Optional[str] = None,
        mobile: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        raise NotImplementedError

    @abstractmethod
    def get_patient(self, regional_id: str) -> Optional[Dict[str, Any]]:
        raise NotImplementedError

    @abstractmethod
    def register_patient(self, payload: Dict[str, Any], originating_centre: str) -> Dict[str, Any]:
        raise NotImplementedError


class UnconfiguredJSSAdapter(JSSRegistrationAdapter):
    def status(self) -> Dict[str, Any]:
        return {
            "mode": "unconfigured",
            "configured": False,
            "message": (
                "Existing JSS registration API details are not yet confirmed. "
                "Set JSS_ADAPTER_MODE=mock for synthetic testing, or configure "
                "JSS_API_BASE_URL once IT provides official API documentation."
            ),
        }

    def search_patients(self, regional_id=None, name=None, mobile=None):
        raise JSSAdapterError("JSS registration API is not configured yet.")

    def get_patient(self, regional_id: str):
        raise JSSAdapterError("JSS registration API is not configured yet.")

    def register_patient(self, payload: Dict[str, Any], originating_centre: str):
        raise JSSAdapterError("JSS registration API is not configured yet.")


class SyntheticMockJSSAdapter(JSSRegistrationAdapter):
    """In-memory mock of the existing JSS web app for safe multi-centre testing."""

    def __init__(self, initial_sequence: int = 1589):
        self._records: Dict[str, Dict[str, Any]] = {}
        self._seq: Dict[str, int] = {code: initial_sequence for code in get_centre_map()}

    def status(self) -> Dict[str, Any]:
        return {
            "mode": "mock",
            "configured": True,
            "record_count": len(self._records),
            "message": "Synthetic mock JSS adapter active (development/testing only).",
        }

    def search_patients(self, regional_id=None, name=None, mobile=None) -> List[Dict[str, Any]]:
        if regional_id:
            parsed = parse_regional_identifier(regional_id)
            if not parsed["valid"]:
                raise JSSAdapterError(parsed["error"])
            rec = self._records.get(parsed["full_identifier"])
            return [dict(rec)] if rec else []

        results: List[Dict[str, Any]] = []
        q_name = (name or "").strip().lower()
        q_mobile = (mobile or "").strip()
        for rec in self._records.values():
            if q_name and q_name not in str(rec.get("name", "")).lower():
                continue
            if q_mobile and str(rec.get("mobile", "")) != q_mobile:
                continue
            results.append(dict(rec))
        return results

    def get_patient(self, regional_id: str) -> Optional[Dict[str, Any]]:
        parsed = parse_regional_identifier(regional_id)
        if not parsed["valid"]:
            raise JSSAdapterError(parsed["error"])
        rec = self._records.get(parsed["full_identifier"])
        return dict(rec) if rec else None

    def register_patient(self, payload: Dict[str, Any], originating_centre: str) -> Dict[str, Any]:
        centre_code = (originating_centre or "").strip().upper()
        centres = get_centre_map()
        if centre_code not in centres:
            raise JSSAdapterError(f"Unknown originating centre '{centre_code}'.")

        # Allow explicit sequence override in synthetic tests only when unused
        requested_num = payload.get("mock_numeric_id")
        if requested_num is not None:
            num = int(requested_num)
        else:
            self._seq[centre_code] = self._seq.get(centre_code, 1589) + 1
            num = self._seq[centre_code]

        full_id = format_regional_identifier(centre_code, num)
        if full_id in self._records:
            raise JSSAdapterError(f"Regional identifier '{full_id}' already exists.")

        record = {
            "regional_id": full_id,
            "region_prefix": centre_code,
            "numeric_part": str(num),
            "originating_centre": centre_code,
            "centre_name": centres[centre_code]["name"],
            "name": str(payload.get("name", "")).strip(),
            "dob": payload.get("dob"),
            "age": payload.get("age"),
            "gender": payload.get("gender"),
            "village": str(payload.get("village", "")).strip(),
            "mobile": str(payload.get("mobile", "")).strip(),
            "source": "mock_jss_app",
        }
        self._records[full_id] = record
        return dict(record)


class HttpJSSAdapter(JSSRegistrationAdapter):
    """Guardrail stub for future authorised JSS REST API integration."""

    def __init__(self, base_url: str):
        self.base_url = base_url.rstrip("/")
        self.paths_confirmed = os.getenv("JSS_API_PATHS_CONFIRMED", "false").strip().lower() == "true"

    def status(self) -> Dict[str, Any]:
        return {
            "mode": "http",
            "configured": bool(self.base_url) and self.paths_confirmed,
            "base_url": self.base_url,
            "paths_confirmed": self.paths_confirmed,
            "message": (
                "JSS HTTP endpoint configured."
                if self.paths_confirmed
                else "JSS_API_BASE_URL is set, but JSS_API_PATHS_CONFIRMED is false — awaiting official API docs."
            ),
        }

    def _require_confirmed(self) -> None:
        if not self.paths_confirmed:
            raise JSSAdapterError(
                "JSS REST API paths are not yet confirmed. Never invent endpoints — "
                "set JSS_API_PATHS_CONFIRMED=true after IT confirms official paths."
            )
        raise JSSAdapterError("HTTP JSS adapter call mapping must be finalized against confirmed JSS API docs.")

    def search_patients(self, regional_id=None, name=None, mobile=None):
        self._require_confirmed()

    def get_patient(self, regional_id: str):
        self._require_confirmed()

    def register_patient(self, payload: Dict[str, Any], originating_centre: str):
        self._require_confirmed()


_MOCK_SINGLETON: Optional[SyntheticMockJSSAdapter] = None


def get_jss_adapter() -> JSSRegistrationAdapter:
    global _MOCK_SINGLETON
    mode = os.getenv("JSS_ADAPTER_MODE", "").strip().lower()
    base_url = os.getenv("JSS_API_BASE_URL", "").strip()
    if mode == "mock":
        if _MOCK_SINGLETON is None:
            _MOCK_SINGLETON = SyntheticMockJSSAdapter()
        return _MOCK_SINGLETON
    if base_url:
        return HttpJSSAdapter(base_url)
    return UnconfiguredJSSAdapter()
