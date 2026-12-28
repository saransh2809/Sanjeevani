"""
SANJEEVANI EMR Integration Adapter

Standardized patient and visit mapping with clinical
payload validation.

This is an integration foundation, not a live Bahmni connection.
"""

from typing import Any, Dict, Optional, List
from dataclasses import dataclass
from datetime import datetime, timezone
import os
import math
import re


MAPPING_VERSION = "1.1"


@dataclass
class EMRConfig:
    base_url: str
    username: Optional[str] = None
    password: Optional[str] = None
    enabled: bool = False


def load_emr_config() -> EMRConfig:
    return EMRConfig(
        base_url=os.getenv("BAHMNI_BASE_URL", "").rstrip("/"),
        username=os.getenv("BAHMNI_USERNAME"),
        password=os.getenv("BAHMNI_PASSWORD"),
        enabled=os.getenv("BAHMNI_ENABLED", "false").lower() == "true",
    )


class EMRAdapter:

    def __init__(self, config: EMRConfig):
        self.config = config

    def is_configured(self) -> bool:
        return bool(
            self.config.enabled
            and self.config.base_url
            and self.config.username
            and self.config.password
        )

    @staticmethod
    def _clean_value(value: Any) -> Any:
        if isinstance(value, str):
            value = value.strip()
            return value if value else None
        return value

    @staticmethod
    def _is_number(value: Any) -> bool:
        return (
            isinstance(value, (int, float))
            and not isinstance(value, bool)
            and math.isfinite(value)
        )

    @staticmethod
    def _mapping_metadata(
        entity_type: str,
        entity_id: Any,
    ) -> Dict[str, Any]:
        return {
            "source_system": "SANJEEVANI",
            "target_system": "Bahmni",
            "entity_type": entity_type,
            "source_identifier": entity_id,
            "mapping_version": MAPPING_VERSION,
            "mapped_at": datetime.now(timezone.utc).isoformat(),
        }

    @classmethod
    def map_patient(cls, patient: Dict[str, Any]) -> Dict[str, Any]:

        patient_id = cls._clean_value(patient.get("patient_id"))
        name = cls._clean_value(patient.get("name"))
        age = patient.get("age")
        gender = cls._clean_value(patient.get("gender"))
        mobile = cls._clean_value(patient.get("mobile"))
        village = cls._clean_value(patient.get("village"))
        dob = cls._clean_value(patient.get("dob"))
        aadhaar_last4 = cls._clean_value(patient.get("aadhaar_last4"))
        abha_id = cls._clean_value(patient.get("abha_id"))
        abha_address = cls._clean_value(patient.get("abha_address"))
        id_source = cls._clean_value(patient.get("id_source")) or "manual"

        missing_fields: List[str] = []
        invalid_fields: List[str] = []

        fields = {
            "patient_id": patient_id,
            "name": name,
            "age": age,
            "gender": gender,
            "mobile": mobile,
            "village": village,
        }

        for field, value in fields.items():
            if value is None:
                missing_fields.append(field)

        if age is not None:
            if (
                isinstance(age, bool)
                or not isinstance(age, int)
                or not 1 <= age <= 120
            ):
                invalid_fields.append("age")

        if gender is not None:
            if gender not in ("male", "female", "other"):
                invalid_fields.append("gender")

        if mobile is not None:
            if not isinstance(mobile, str) or not re.fullmatch(
                r"[6-9]\d{9}", mobile
            ):
                invalid_fields.append("mobile")

        source_record_valid = not missing_fields and not invalid_fields

        return {
            "metadata": cls._mapping_metadata("patient", patient_id),
            "patient": {
                "identifier": patient_id,
                "name": name,
                "age": age,
                "gender": gender,
                "telecom": {
                    "mobile": mobile,
                },
                "address": {
                    "village": village,
                },
                "dob": dob,
                "aadhaar_masked": f"XXXX-XXXX-{aadhaar_last4}" if aadhaar_last4 else None,
                "abha_id": abha_id,
                "abha_address": abha_address,
                "id_source": id_source,
            },
            "validation": {
                "valid_identifier": bool(patient_id),
                "valid_name": bool(name),
                "source_record_valid": source_record_valid,
                "missing_fields": missing_fields,
                "invalid_fields": invalid_fields,
                "ready_for_external_sync": False,
                "external_api_validation": "not_verified",
            },
        }

    @classmethod
    def map_visit(cls, visit: Dict[str, Any]) -> Dict[str, Any]:

        visit_id = cls._clean_value(visit.get("visit_id"))
        patient_id = cls._clean_value(visit.get("patient_id"))
        symptoms = cls._clean_value(visit.get("symptoms"))
        status = cls._clean_value(visit.get("status"))
        created_at = cls._clean_value(visit.get("created_at"))

        missing_fields: List[str] = []
        invalid_fields: List[str] = []

        required_fields = {
            "visit_id": visit_id,
            "patient_id": patient_id,
            "symptoms": symptoms,
        }

        for field, value in required_fields.items():
            if value is None:
                missing_fields.append(field)

        measurements = {
            "temperature": (25, 45),
            "systolic_bp": (40, 300),
            "diastolic_bp": (20, 200),
            "pulse": (20, 250),
            "spo2": (50, 100),
            "weight": (0, 500),
        }

        for field, limits in measurements.items():
            value = visit.get(field)

            if value is None:
                continue

            if not cls._is_number(value):
                invalid_fields.append(field)
                continue

            minimum, maximum = limits

            if field == "weight":
                if not minimum < value <= maximum:
                    invalid_fields.append(field)
            elif not minimum <= value <= maximum:
                invalid_fields.append(field)

            if field in ("systolic_bp", "diastolic_bp", "pulse"):
                if not isinstance(value, int):
                    invalid_fields.append(field)

        if status is not None:
            if status not in (
                "pending",
                "in_progress",
                "completed",
                "referred",
            ):
                invalid_fields.append("status")

        if created_at is not None:
            try:
                datetime.fromisoformat(
                    created_at.replace("Z", "+00:00")
                )
            except (ValueError, AttributeError):
                invalid_fields.append("created_at")

        source_record_valid = not missing_fields and not invalid_fields

        return {
            "metadata": cls._mapping_metadata("visit", visit_id),
            "visit": {
                "identifier": visit_id,
                "patient_identifier": patient_id,
                "clinical_information": {
                    "symptoms": symptoms,
                    "temperature": visit.get("temperature"),
                    "blood_pressure": {
                        "systolic": visit.get("systolic_bp"),
                        "diastolic": visit.get("diastolic_bp"),
                    },
                    "pulse": visit.get("pulse"),
                    "spo2": visit.get("spo2"),
                    "weight": visit.get("weight"),
                },
                "status": status,
                "created_at": created_at,
            },
            "validation": {
                "valid_visit_identifier": bool(visit_id),
                "valid_patient_identifier": bool(patient_id),
                "source_record_valid": source_record_valid,
                "missing_fields": missing_fields,
                "invalid_fields": invalid_fields,
                "ready_for_external_sync": False,
                "external_api_validation": "not_verified",
            },
        }

    def connection_status(self) -> Dict[str, Any]:

        if not self.config.enabled:
            message = "Bahmni integration is disabled."
            configured = False

        elif not self.is_configured():
            message = "Bahmni configuration is incomplete."
            configured = False

        else:
            message = (
                "Configuration is ready. "
                "Live connection has not been verified."
            )
            configured = True

        return {
            "provider": "Bahmni",
            "configured": configured,
            "connected": False,
            "mapping_available": True,
            "mapping_version": MAPPING_VERSION,
            "message": message,
        }


emr_adapter = EMRAdapter(load_emr_config())