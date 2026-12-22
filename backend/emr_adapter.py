"""
SANJEEVANI EMR Integration Adapter

Provides a standardized interface for converting SANJEEVANI
patient and visit records into neutral EMR-compatible payloads.

This is an integration foundation, not a live Bahmni connection.
Actual API communication requires a Bahmni server and its
specific API configuration.
"""

from typing import Any, Dict, Optional
from dataclasses import dataclass
from datetime import datetime, timezone
import os


MAPPING_VERSION = "1.0"


@dataclass
class EMRConfig:
    base_url: str
    username: Optional[str] = None
    password: Optional[str] = None
    enabled: bool = False


def load_emr_config() -> EMRConfig:
    return EMRConfig(
        base_url=os.getenv(
            "BAHMNI_BASE_URL", ""
        ).rstrip("/"),
        username=os.getenv("BAHMNI_USERNAME"),
        password=os.getenv("BAHMNI_PASSWORD"),
        enabled=os.getenv(
            "BAHMNI_ENABLED", "false"
        ).lower() == "true",
    )


class EMRAdapter:
    """Base adapter for standardized EMR data mapping."""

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
        """Normalize empty strings into None."""
        if isinstance(value, str):
            cleaned = value.strip()
            return cleaned if cleaned else None

        return value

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
            "mapped_at": datetime.now(
                timezone.utc
            ).isoformat(),
        }

    @classmethod
    def map_patient(
        cls,
        patient: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Convert a SANJEEVANI patient into a neutral EMR payload."""

        patient_id = cls._clean_value(
            patient.get("patient_id")
        )

        name = cls._clean_value(
            patient.get("name")
        )

        return {
            "metadata": cls._mapping_metadata(
                "patient",
                patient_id,
            ),
            "patient": {
                "identifier": patient_id,
                "name": name,
                "age": patient.get("age"),
                "gender": cls._clean_value(
                    patient.get("gender")
                ),
                "telecom": {
                    "mobile": cls._clean_value(
                        patient.get("mobile")
                    ),
                },
                "address": {
                    "village": cls._clean_value(
                        patient.get("village")
                    ),
                },
            },
            "validation": {
                "valid_identifier": bool(patient_id),
                "valid_name": bool(name),
                "ready_for_external_sync": False,
            },
        }

    @classmethod
    def map_visit(
        cls,
        visit: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Convert a SANJEEVANI visit into a neutral EMR payload."""

        visit_id = cls._clean_value(
            visit.get("visit_id")
        )

        patient_id = cls._clean_value(
            visit.get("patient_id")
        )

        return {
            "metadata": cls._mapping_metadata(
                "visit",
                visit_id,
            ),
            "visit": {
                "identifier": visit_id,
                "patient_identifier": patient_id,
                "clinical_information": {
                    "symptoms": cls._clean_value(
                        visit.get("symptoms")
                    ),
                    "temperature": visit.get("temperature"),
                    "blood_pressure": {
                        "systolic": visit.get("systolic_bp"),
                        "diastolic": visit.get("diastolic_bp"),
                    },
                    "pulse": visit.get("pulse"),
                    "spo2": visit.get("spo2"),
                    "weight": visit.get("weight"),
                },
                "status": cls._clean_value(
                    visit.get("status")
                ),
                "created_at": cls._clean_value(
                    visit.get("created_at")
                ),
            },
            "validation": {
                "valid_visit_identifier": bool(visit_id),
                "valid_patient_identifier": bool(patient_id),
                "ready_for_external_sync": False,
            },
        }

    def connection_status(self) -> Dict[str, Any]:
        """Report configuration without contacting Bahmni."""

        if not self.config.enabled:
            return {
                "provider": "Bahmni",
                "configured": False,
                "connected": False,
                "mapping_available": True,
                "mapping_version": MAPPING_VERSION,
                "message": "Bahmni integration is disabled.",
            }

        if not self.is_configured():
            return {
                "provider": "Bahmni",
                "configured": False,
                "connected": False,
                "mapping_available": True,
                "mapping_version": MAPPING_VERSION,
                "message": "Bahmni configuration is incomplete.",
            }

        return {
            "provider": "Bahmni",
            "configured": True,
            "connected": False,
            "mapping_available": True,
            "mapping_version": MAPPING_VERSION,
            "message": (
                "Configuration is ready. "
                "Live connection has not been implemented."
            ),
        }


emr_adapter = EMRAdapter(load_emr_config())