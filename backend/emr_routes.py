from typing import Any, Dict, Literal
from collections import Counter
from datetime import datetime, timezone

from pydantic import BaseModel, Field
from fastapi import APIRouter, HTTPException

from backend.emr_adapter import emr_adapter
from backend.emr_sync import (
    enqueue_record,
    get_sync_queue,
    get_connection,
)

router = APIRouter(prefix="/api/emr", tags=["EMR Integration"])


class SyncQueueRequest(BaseModel):
    entity_type: Literal["patient", "visit"]
    entity_id: str = Field(min_length=1)
    payload: Dict[str, Any]


class SyncFailureRequest(BaseModel):
    error_message: str = Field(min_length=1, max_length=1000)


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
        raise HTTPException(status_code=400, detail=str(error))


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
        "patient_records": type_counts.get("patient", 0),
        "visit_records": type_counts.get("visit", 0),
        "live_bahmni_connection": False,
    }


def update_queue_status(
    queue_id: str,
    expected_status: str,
    new_status: str,
    error_message: str | None = None,
):
    connection = get_connection()

    try:
        cursor = connection.execute(
            """
            UPDATE emr_sync_queue
            SET status = ?,
                error_message = ?,
                updated_at = ?
            WHERE queue_id = ?
              AND status = ?
            """,
            (
                new_status,
                error_message,
                datetime.now(timezone.utc).isoformat(),
                queue_id,
                expected_status,
            ),
        )

        connection.commit()

        if cursor.rowcount == 0:
            record = connection.execute(
                """
                SELECT status FROM emr_sync_queue
                WHERE queue_id = ?
                """,
                (queue_id,),
            ).fetchone()

            if record is None:
                raise HTTPException(
                    status_code=404,
                    detail="Queue record not found.",
                )

            raise HTTPException(
                status_code=409,
                detail=(
                    f"Cannot change record from "
                    f"{record['status']} to {new_status}."
                ),
            )

        return {
            "success": True,
            "queue_id": queue_id,
            "status": new_status,
        }

    finally:
        connection.close()


@router.post("/queue/{queue_id}/process")
def start_processing(queue_id: str):
    return update_queue_status(
        queue_id,
        expected_status="pending",
        new_status="processing",
    )


@router.post("/queue/{queue_id}/complete")
def complete_processing(queue_id: str):
    raise HTTPException(
        status_code=403,
        detail=(
            "Live Bahmni synchronization is not implemented. "
            "A record cannot be marked synced without external confirmation."
        ),
    )


@router.post("/queue/{queue_id}/fail")
def fail_processing(
    queue_id: str,
    request: SyncFailureRequest,
):
    return update_queue_status(
        queue_id,
        expected_status="processing",
        new_status="failed",
        error_message=request.error_message,
    )


@router.post("/queue/{queue_id}/retry")
def retry_failed_record(queue_id: str):
    return update_queue_status(
        queue_id,
        expected_status="failed",
        new_status="pending",
    )