from typing import Any, Dict, Literal
from collections import Counter

from pydantic import BaseModel, Field
from fastapi import APIRouter, HTTPException

from backend.emr_adapter import emr_adapter

from backend.emr_sync import (
    enqueue_record,
    get_sync_queue,
    get_sync_record,
    get_sync_history,
    update_sync_status,
    delete_sync_record,
)


router = APIRouter(
    prefix="/api/emr",
    tags=["EMR Integration"],
)


class SyncQueueRequest(BaseModel):
    entity_type: Literal["patient", "visit"]
    entity_id: str = Field(min_length=1)
    payload: Dict[str, Any]


class SyncFailureRequest(BaseModel):
    error_message: str = Field(
        min_length=1,
        max_length=1000,
    )


@router.get("/status")
def get_emr_status():
    return emr_adapter.connection_status()


@router.get("/capabilities")
def get_emr_capabilities():
    return {
        "patient_mapping": True,
        "visit_mapping": True,
        "sync_queue": True,
        "automatic_queueing": True,
        "retry_support": True,
        "audit_history": True,
        "controlled_status_transitions": True,
        "live_patient_sync": False,
        "live_visit_sync": False,
        "provider": "Bahmni",
        "integration_stage": "Local Queue Management",
    }


@router.post("/queue")
def add_to_sync_queue(request: SyncQueueRequest):
    try:
        return enqueue_record(
            entity_type=request.entity_type,
            entity_id=request.entity_id,
            payload=request.payload,
        )
    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        )


@router.get("/queue")
def list_sync_queue():
    records = get_sync_queue()
    mapped_records = []

    for record in records:
        payload = record.get("payload", {})

        if record["entity_type"] == "patient":
            mapped_payload = emr_adapter.map_patient(payload)

        elif record["entity_type"] == "visit":
            mapped_payload = emr_adapter.map_visit(payload)

        else:
            mapped_payload = None

        mapped_records.append({
            **record,
            "mapped_payload": mapped_payload,
        })

    return {
        "total": len(mapped_records),
        "records": mapped_records,
    }


@router.get("/queue/summary")
def get_queue_summary():
    records = get_sync_queue()

    status_counts = Counter(
        record["status"] for record in records
    )

    type_counts = Counter(
        record["entity_type"] for record in records
    )

    return {
        "total_records": len(records),
        "pending": status_counts.get("pending", 0),
        "processing": status_counts.get("processing", 0),
        "synced": status_counts.get("synced", 0),
        "failed": status_counts.get("failed", 0),
        "requires_review": status_counts.get("requires_review", 0),
        "patient_records": type_counts.get("patient", 0),
        "visit_records": type_counts.get("visit", 0),
        "live_bahmni_connection": False,
    }


@router.get("/queue/{queue_id}")
def get_queue_record(queue_id: str):
    record = get_sync_record(queue_id)

    if record is None:
        raise HTTPException(
            status_code=404,
            detail="Queue record not found.",
        )

    if record["entity_type"] == "patient":
        mapped_payload = emr_adapter.map_patient(
            record["payload"]
        )

    elif record["entity_type"] == "visit":
        mapped_payload = emr_adapter.map_visit(
            record["payload"]
        )

    else:
        mapped_payload = None

    return {
        "record": record,
        "mapped_payload": mapped_payload,
    }


@router.get("/queue/{queue_id}/history")
def get_queue_record_history(queue_id: str):
    record = get_sync_record(queue_id)

    if record is None:
        raise HTTPException(
            status_code=404,
            detail="Queue record not found.",
        )

    history = get_sync_history(queue_id)

    return {
        "queue_id": queue_id,
        "total_events": len(history),
        "history": history,
    }


def change_queue_status(
    queue_id: str,
    expected_status: str,
    new_status: str,
    error_message: str | None = None,
):
    try:
        return update_sync_status(
            queue_id=queue_id,
            expected_status=expected_status,
            new_status=new_status,
            error_message=error_message,
        )

    except ValueError as error:
        message = str(error)

        if message == "Queue record not found.":
            raise HTTPException(
                status_code=404,
                detail=message,
            )

        raise HTTPException(
            status_code=409,
            detail=message,
        )


@router.post("/queue/{queue_id}/process")
def start_processing(queue_id: str):
    return change_queue_status(
        queue_id=queue_id,
        expected_status="pending",
        new_status="processing",
    )


@router.post("/queue/{queue_id}/complete")
def complete_processing(queue_id: str):
    raise HTTPException(
        status_code=403,
        detail=(
            "Live Bahmni synchronization is not implemented. "
            "A record cannot be marked synced without "
            "external confirmation."
        ),
    )


@router.post("/queue/{queue_id}/fail")
def fail_processing(
    queue_id: str,
    request: SyncFailureRequest,
):
    return change_queue_status(
        queue_id=queue_id,
        expected_status="processing",
        new_status="failed",
        error_message=request.error_message,
    )


@router.post("/queue/{queue_id}/retry")
def retry_failed_record(queue_id: str):
    return change_queue_status(
        queue_id=queue_id,
        expected_status="failed",
        new_status="pending",
    )


@router.delete("/queue/{queue_id}")
def delete_queue_record(queue_id: str):
    try:
        return delete_sync_record(queue_id)
    except ValueError as error:
        message = str(error)
        if message == "Queue record not found.":
            raise HTTPException(status_code=404, detail=message)
        raise HTTPException(status_code=409, detail=message)


@router.get("/config-check")
def check_emr_write_config():
    """Report Bahmni write-readiness and missing `.env` UUID keys (no secrets exposed)."""
    import os
    from backend.bahmni_config import (
        load_bahmni_write_config,
        missing_patient_config_keys,
        missing_visit_config_keys,
    )

    cfg = load_bahmni_write_config()
    enabled = os.getenv("BAHMNI_ENABLED", "false").strip().lower() == "true"
    has_creds = bool(
        os.getenv("BAHMNI_BASE_URL", "").strip()
        and os.getenv("BAHMNI_USERNAME", "").strip()
        and os.getenv("BAHMNI_PASSWORD", "")
    )
    missing_patient = missing_patient_config_keys(cfg)
    missing_visit = missing_visit_config_keys(cfg)

    return {
        "bahmni_enabled": enabled,
        "credentials_configured": has_creds,
        "ready_for_patient_sync": enabled and has_creds and not missing_patient,
        "ready_for_visit_sync": enabled and has_creds and not missing_visit,
        "missing_patient_keys": missing_patient,
        "missing_visit_keys": missing_visit,
    }


@router.post("/queue/{queue_id}/sync")
def sync_queue_record_to_bahmni(queue_id: str):
    """Attempt to sync a single queue record to Bahmni.

    Never fakes a synced status: refuses with HTTP 503 if Bahmni is disabled
    or required server credentials / UUIDs are missing.
    """
    import os
    from backend.bahmni_client import BahmniClient, BahmniConnectionError
    from backend.bahmni_config import (
        build_openmrs_patient_payload,
        load_bahmni_write_config,
        missing_patient_config_keys,
        missing_visit_config_keys,
    )

    record = get_sync_record(queue_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Queue record not found.")

    if record["status"] == "synced":
        raise HTTPException(status_code=409, detail="Queue record is already synced.")

    enabled = os.getenv("BAHMNI_ENABLED", "false").strip().lower() == "true"
    if not enabled:
        raise HTTPException(
            status_code=503,
            detail="Bahmni sync is disabled (set BAHMNI_ENABLED=true in .env when testing on campus).",
        )

    client = BahmniClient()
    if not client.is_configured:
        raise HTTPException(
            status_code=503,
            detail="Bahmni URL or credentials are missing in .env.",
        )

    cfg = load_bahmni_write_config()
    if record["entity_type"] == "patient":
        missing = missing_patient_config_keys(cfg)
        if missing:
            raise HTTPException(
                status_code=503,
                detail=f"Missing required patient UUID env vars: {', '.join(missing)}",
            )
        if record["status"] == "failed":
            update_sync_status(queue_id, expected_status="failed", new_status="pending")
            update_sync_status(queue_id, expected_status="pending", new_status="processing")
        elif record["status"] == "pending":
            update_sync_status(queue_id, expected_status="pending", new_status="processing")

        # Ask Bahmni's own ID generator for the real identifier instead of
        # reusing the kiosk's local K-GAN-... id: this is what keeps a
        # patient registered offline from ever colliding with a patient
        # already registered at Ganiyari (or any other branch) directly in
        # Bahmni, and keeps them in Ganiyari's own GAN sequence.
        identifier_prefix = os.getenv("BAHMNI_IDENTIFIER_PREFIX", "GAN").strip() or "GAN"
        try:
            bahmni_identifier = client.generate_identifier(identifier_prefix)
        except BahmniConnectionError as err:
            update_sync_status(
                queue_id,
                expected_status="processing",
                new_status="failed",
                error_message=f"Could not obtain a Bahmni patient identifier: {err}",
            )
            raise HTTPException(status_code=503, detail=f"Could not obtain a Bahmni patient identifier: {err}") from None

        payload = build_openmrs_patient_payload(record["payload"], cfg, identifier_value=bahmni_identifier)
        try:
            response = client.create_patient(payload)
        except BahmniConnectionError as err:
            update_sync_status(
                queue_id,
                expected_status="processing",
                new_status="failed",
                error_message=str(err),
            )
            raise HTTPException(status_code=503, detail=str(err)) from None

        from backend.emr_sync import get_connection as get_db_connection
        with get_db_connection() as conn:
            conn.execute(
                "UPDATE patients SET emr_identifier = ? WHERE patient_id = ?",
                (bahmni_identifier, record["entity_id"]),
            )

        updated = update_sync_status(queue_id, expected_status="processing", new_status="synced")
        return {
            "status": "synced",
            "record": updated,
            "bahmni_response": response,
            "emr_identifier": bahmni_identifier,
        }

    missing = missing_visit_config_keys(cfg)
    if missing:
        raise HTTPException(
            status_code=503,
            detail=f"Missing required visit UUID env vars: {', '.join(missing)}",
        )
    raise HTTPException(
        status_code=501,
        detail="Live visit sync requires mapping local patient_id to Bahmni patient UUID; verify at Ganiyari first.",
    )


class ReviewFlagRequest(BaseModel):
    reason: str = Field(min_length=1, max_length=1000)


@router.post("/queue/{queue_id}/review")
def flag_record_for_review(queue_id: str, request: ReviewFlagRequest):
    rec = get_sync_record(queue_id)
    if rec is None:
        raise HTTPException(status_code=404, detail="Queue record not found.")
    return change_queue_status(
        queue_id=queue_id,
        expected_status=rec["status"],
        new_status="requires_review",
        error_message=request.reason,
    )


@router.post("/queue/{queue_id}/resolve-review")
def resolve_record_review(queue_id: str):
    return change_queue_status(
        queue_id=queue_id,
        expected_status="requires_review",
        new_status="pending",
    )


@router.post("/queue/run-pending")
def run_pending_batch(limit: int = 10):
    """Safely process pending queue items when Bahmni is enabled & configured.

    Never marks records synced when Bahmni is disabled or unreachable.
    """
    import os
    enabled = os.getenv("BAHMNI_ENABLED", "false").strip().lower() == "true"
    if not enabled:
        pending_count = sum(1 for rec in get_sync_queue() if rec["status"] == "pending")
        return {
            "bahmni_enabled": False,
            "attempted": 0,
            "synced": 0,
            "failed": 0,
            "pending_remaining": pending_count,
            "message": "Bahmni integration is disabled. Pending records remain safely queued for retry.",
        }

    records = [rec for rec in get_sync_queue() if rec["status"] == "pending"][: max(1, min(limit, 50))]
    synced = 0
    failed = 0
    for rec in records:
        try:
            sync_queue_record_to_bahmni(rec["queue_id"])
            synced += 1
        except HTTPException:
            failed += 1
    return {
        "bahmni_enabled": True,
        "attempted": len(records),
        "synced": synced,
        "failed": failed,
        "pending_remaining": sum(1 for rec in get_sync_queue() if rec["status"] == "pending"),
        "message": f"Processed {len(records)} pending record(s).",
    }
