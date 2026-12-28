"""Configurable Bahmni / OpenMRS UUID mapping loaded from environment variables.

Fill these values in `.env` after confirming them on the Ganiyari Bahmni server.
Never hardcode hospital-specific UUIDs inside source code.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Any, Dict, List, Optional


@dataclass(frozen=True)
class BahmniWriteConfig:
    identifier_type_uuid: str
    location_uuid: str
    visit_type_uuid: str
    encounter_type_uuid: str
    phone_attribute_uuid: str
    concept_temp_uuid: str
    concept_systolic_bp_uuid: str
    concept_diastolic_bp_uuid: str
    concept_pulse_uuid: str
    concept_spo2_uuid: str
    concept_weight_uuid: str
    concept_symptoms_uuid: str
    abha_attribute_uuid: str = ""
    aadhaar_last4_attribute_uuid: str = ""


def _env(key: str) -> str:
    return os.getenv(key, "").strip()


def load_bahmni_write_config() -> BahmniWriteConfig:
    return BahmniWriteConfig(
        identifier_type_uuid=_env("BAHMNI_IDENTIFIER_TYPE_UUID"),
        location_uuid=_env("BAHMNI_LOCATION_UUID"),
        visit_type_uuid=_env("BAHMNI_VISIT_TYPE_UUID"),
        encounter_type_uuid=_env("BAHMNI_ENCOUNTER_TYPE_UUID"),
        phone_attribute_uuid=_env("BAHMNI_PHONE_ATTRIBUTE_UUID"),
        abha_attribute_uuid=_env("BAHMNI_ABHA_ATTRIBUTE_UUID"),
        aadhaar_last4_attribute_uuid=_env("BAHMNI_AADHAAR_LAST4_ATTRIBUTE_UUID"),
        concept_temp_uuid=_env("BAHMNI_CONCEPT_TEMP_UUID"),
        concept_systolic_bp_uuid=_env("BAHMNI_CONCEPT_SYS_BP_UUID"),
        concept_diastolic_bp_uuid=_env("BAHMNI_CONCEPT_DIA_BP_UUID"),
        concept_pulse_uuid=_env("BAHMNI_CONCEPT_PULSE_UUID"),
        concept_spo2_uuid=_env("BAHMNI_CONCEPT_SPO2_UUID"),
        concept_weight_uuid=_env("BAHMNI_CONCEPT_WEIGHT_UUID"),
        concept_symptoms_uuid=_env("BAHMNI_CONCEPT_SYMPTOMS_UUID"),
    )


def missing_patient_config_keys(cfg: BahmniWriteConfig) -> List[str]:
    missing: List[str] = []
    if not cfg.identifier_type_uuid:
        missing.append("BAHMNI_IDENTIFIER_TYPE_UUID")
    if not cfg.location_uuid:
        missing.append("BAHMNI_LOCATION_UUID")
    return missing


def missing_visit_config_keys(cfg: BahmniWriteConfig) -> List[str]:
    missing: List[str] = []
    if not cfg.location_uuid:
        missing.append("BAHMNI_LOCATION_UUID")
    if not cfg.visit_type_uuid:
        missing.append("BAHMNI_VISIT_TYPE_UUID")
    if not cfg.encounter_type_uuid:
        missing.append("BAHMNI_ENCOUNTER_TYPE_UUID")
    return missing


def _gender_code(gender: str) -> str:
    g = (gender or "").strip().lower()
    if g == "male":
        return "M"
    if g == "female":
        return "F"
    return "O"


def _split_name(full_name: str) -> Dict[str, str]:
    parts = [p for p in (full_name or "").strip().split() if p]
    if not parts:
        return {"givenName": "Unknown", "familyName": "Unknown"}
    if len(parts) == 1:
        return {"givenName": parts[0], "familyName": parts[0]}
    return {"givenName": parts[0], "familyName": " ".join(parts[1:])}


def build_openmrs_patient_payload(
    patient: Dict[str, Any],
    cfg: BahmniWriteConfig,
    identifier_value: Optional[str] = None,
) -> Dict[str, Any]:
    """Build an OpenMRS REST v1 patient payload from a local patient dict."""
    person: Dict[str, Any] = {
        "names": [_split_name(str(patient.get("name", "")))],
        "gender": _gender_code(str(patient.get("gender", ""))),
        "age": int(patient["age"]) if patient.get("age") is not None else None,
        "addresses": [{"cityVillage": str(patient.get("village", "")).strip()}],
    }

    attributes: List[Dict[str, str]] = []
    mobile = str(patient.get("mobile", "")).strip()
    if mobile and cfg.phone_attribute_uuid:
        attributes.append({"attributeType": cfg.phone_attribute_uuid, "value": mobile})
    abha_id = str(patient.get("abha_id", "") or "").strip()
    if abha_id and cfg.abha_attribute_uuid:
        attributes.append({"attributeType": cfg.abha_attribute_uuid, "value": abha_id})
    last4 = str(patient.get("aadhaar_last4", "") or "").strip()
    if last4 and cfg.aadhaar_last4_attribute_uuid:
        attributes.append({"attributeType": cfg.aadhaar_last4_attribute_uuid, "value": f"XXXX-XXXX-{last4}"})
    if attributes:
        person["attributes"] = attributes

    identifier = identifier_value or str(patient.get("patient_id", "")).strip()
    return {
        "person": person,
        "identifiers": [
            {
                "identifier": identifier,
                "identifierType": cfg.identifier_type_uuid,
                "location": cfg.location_uuid,
                "preferred": True,
            }
        ],
    }


def build_openmrs_visit_payload(
    patient_uuid: str,
    cfg: BahmniWriteConfig,
    start_datetime: Optional[str] = None,
) -> Dict[str, Any]:
    payload: Dict[str, Any] = {
        "patient": patient_uuid,
        "visitType": cfg.visit_type_uuid,
        "location": cfg.location_uuid,
    }
    if start_datetime:
        payload["startDatetime"] = start_datetime
    return payload


def build_openmrs_encounter_payload(
    patient_uuid: str,
    visit_uuid: str,
    visit: Dict[str, Any],
    cfg: BahmniWriteConfig,
) -> Dict[str, Any]:
    obs: List[Dict[str, Any]] = []
    field_map = [
        ("temperature", cfg.concept_temp_uuid),
        ("systolic_bp", cfg.concept_systolic_bp_uuid),
        ("diastolic_bp", cfg.concept_diastolic_bp_uuid),
        ("pulse", cfg.concept_pulse_uuid),
        ("spo2", cfg.concept_spo2_uuid),
        ("weight", cfg.concept_weight_uuid),
        ("symptoms", cfg.concept_symptoms_uuid),
    ]
    for field, concept_uuid in field_map:
        value = visit.get(field)
        if value is not None and value != "" and concept_uuid:
            obs.append({"concept": concept_uuid, "value": value})

    return {
        "patient": patient_uuid,
        "visit": visit_uuid,
        "encounterType": cfg.encounter_type_uuid,
        "location": cfg.location_uuid,
        "obs": obs,
    }