import json as json_lib
import sqlite3
from pathlib import Path
from datetime import datetime as DateTime, timedelta as TimeDelta, timezone as UTC
from uuid import uuid4 as generate_uuid
from typing import Any, Dict, List, Optional


DATABASE_PATH = Path(__file__).resolve().parent / "sanjeevani.db"


def get_connection() -> sqlite3.Connection:
    connection = sqlite3.connect(str(DATABASE_PATH))
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def _now() -> str:
    return DateTime.now(UTC.utc).isoformat()


def initialize_sync_queue() -> None:
    connection = get_connection()

    try:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS emr_sync_queue (
                queue_id TEXT PRIMARY KEY,
                entity_type TEXT NOT NULL,
                entity_id TEXT NOT NULL,
                payload TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                error_message TEXT,
                retry_count INTEGER NOT NULL DEFAULT 0
            )
        """)

        columns = {
            row["name"]
            for row in connection.execute(
                "PRAGMA table_info(emr_sync_queue)"
            ).fetchall()
        }

        if "retry_count" not in columns:
            connection.execute("""
                ALTER TABLE emr_sync_queue
                ADD COLUMN retry_count INTEGER NOT NULL DEFAULT 0
            """)

        if "next_retry_at" not in columns:
            connection.execute("""
                ALTER TABLE emr_sync_queue
                ADD COLUMN next_retry_at TEXT
            """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS emr_sync_audit (
                audit_id TEXT PRIMARY KEY,
                queue_id TEXT NOT NULL,
                previous_status TEXT,
                new_status TEXT NOT NULL,
                action TEXT NOT NULL,
                error_message TEXT,
                changed_at TEXT NOT NULL,
                FOREIGN KEY (queue_id)
                    REFERENCES emr_sync_queue(queue_id)
                    ON DELETE CASCADE
            )
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_emr_queue_status
            ON emr_sync_queue(status)
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_emr_audit_queue
            ON emr_sync_audit(queue_id, changed_at)
        """)

        # Automatically audit newly created queue records.
        connection.execute("""
            CREATE TRIGGER IF NOT EXISTS audit_new_emr_queue_record
            AFTER INSERT ON emr_sync_queue
            BEGIN
                INSERT INTO emr_sync_audit (
                    audit_id,
                    queue_id,
                    previous_status,
                    new_status,
                    action,
                    changed_at
                )
                VALUES (
                    lower(hex(randomblob(16))),
                    NEW.queue_id,
                    NULL,
                    NEW.status,
                    'record_created',
                    NEW.created_at
                );
            END;
        """)

        # Import initial audit history for older queue records.
        connection.execute("""
            INSERT INTO emr_sync_audit (
                audit_id,
                queue_id,
                previous_status,
                new_status,
                action,
                changed_at
            )
            SELECT
                lower(hex(randomblob(16))),
                q.queue_id,
                NULL,
                q.status,
                'existing_record_imported',
                q.created_at
            FROM emr_sync_queue q
            WHERE NOT EXISTS (
                SELECT 1
                FROM emr_sync_audit a
                WHERE a.queue_id = q.queue_id
            )
        """)

        has_patients = connection.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='patients'"
        ).fetchone() is not None
        if has_patients:
            # Automatically queue newly registered patients (recreate to include identity fields).
            connection.execute("DROP TRIGGER IF EXISTS queue_new_patient")
            connection.execute("""
                CREATE TRIGGER queue_new_patient
                AFTER INSERT ON patients
                BEGIN
                    INSERT INTO emr_sync_queue (
                        queue_id,
                        entity_type,
                        entity_id,
                        payload,
                        status,
                        created_at,
                        updated_at
                    )
                    VALUES (
                        lower(hex(randomblob(16))),
                        'patient',
                        NEW.patient_id,
                        json_object(
                            'patient_id', NEW.patient_id,
                            'name', NEW.name,
                            'age', NEW.age,
                            'gender', NEW.gender,
                            'mobile', NEW.mobile,
                            'village', NEW.village,
                            'dob', NEW.dob,
                            'aadhaar_last4', NEW.aadhaar_last4,
                            'abha_id', NEW.abha_id,
                            'abha_address', NEW.abha_address,
                            'id_source', NEW.id_source,
                            'first_name', NEW.first_name,
                            'last_name', NEW.last_name,
                            'hindi_name', NEW.hindi_name,
                            'house_street', NEW.house_street,
                            'gram_panchayat', NEW.gram_panchayat,
                            'tehsil', NEW.tehsil,
                            'district', NEW.district,
                            'state', NEW.state,
                            'father_husband_name', NEW.father_husband_name,
                            'caste', NEW.caste,
                            'blood_group', NEW.blood_group,
                            'smart_card_holder', NEW.smart_card_holder,
                            'ayushman_id', NEW.ayushman_id
                        ),
                        'pending',
                        strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
                        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                    );
                END;
            """)

        has_visits = connection.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='visits'"
        ).fetchone() is not None
        if has_visits:
            # Automatically queue newly registered visits.
            connection.execute("""
                CREATE TRIGGER IF NOT EXISTS queue_new_visit
                AFTER INSERT ON visits
                BEGIN
                    INSERT INTO emr_sync_queue (
                        queue_id,
                        entity_type,
                        entity_id,
                        payload,
                        status,
                        created_at,
                        updated_at
                    )
                    VALUES (
                        lower(hex(randomblob(16))),
                        'visit',
                        NEW.visit_id,
                        json_object(
                            'visit_id', NEW.visit_id,
                            'patient_id', NEW.patient_id,
                            'symptoms', NEW.symptoms,
                            'temperature', NEW.temperature,
                            'systolic_bp', NEW.systolic_bp,
                            'diastolic_bp', NEW.diastolic_bp,
                            'pulse', NEW.pulse,
                            'spo2', NEW.spo2,
                            'weight', NEW.weight,
                            'status', NEW.status,
                            'created_at', NEW.created_at
                        ),
                        'pending',
                        strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
                        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                    );
                END;
            """)

        connection.commit()

    finally:
        connection.close()


def enqueue_record(
    entity_type: str,
    entity_id: str,
    payload: Dict[str, Any],
) -> Dict[str, Any]:

    if entity_type not in ("patient", "visit"):
        raise ValueError("Entity type must be patient or visit.")

    if not isinstance(entity_id, str) or not entity_id.strip():
        raise ValueError("Entity ID cannot be empty.")

    if not isinstance(payload, dict):
        raise ValueError("Payload must be a dictionary.")

    entity_id = entity_id.strip()

    try:
        serialized_payload = json_lib.dumps(payload)
    except (TypeError, ValueError) as error:
        raise ValueError(
            "Payload must contain JSON-serializable values."
        ) from error

    connection = get_connection()

    try:
        # Serialize the check-and-insert operation to avoid race duplicates.
        connection.execute("BEGIN IMMEDIATE")

        existing = connection.execute(
            """
            SELECT
                queue_id,
                entity_type,
                entity_id,
                status,
                retry_count,
                created_at
            FROM emr_sync_queue
            WHERE entity_type = ?
              AND entity_id = ?
            ORDER BY created_at DESC
            LIMIT 1
            """,
            (entity_type, entity_id),
        ).fetchone()

        if existing is not None:
            connection.commit()

            return {
                "success": True,
                "already_queued": True,
                "queue_id": existing["queue_id"],
                "entity_type": existing["entity_type"],
                "entity_id": existing["entity_id"],
                "status": existing["status"],
                "retry_count": existing["retry_count"],
                "created_at": existing["created_at"],
                "message": (
                    "This record already exists in the EMR "
                    "synchronization queue. Existing record returned."
                ),
            }

        queue_id = str(generate_uuid())
        now = _now()

        connection.execute(
            """
            INSERT INTO emr_sync_queue (
                queue_id,
                entity_type,
                entity_id,
                payload,
                status,
                created_at,
                updated_at,
                retry_count
            )
            VALUES (?, ?, ?, ?, 'pending', ?, ?, 0)
            """,
            (
                queue_id,
                entity_type,
                entity_id,
                serialized_payload,
                now,
                now,
            ),
        )

        connection.commit()

        return {
            "success": True,
            "already_queued": False,
            "queue_id": queue_id,
            "entity_type": entity_type,
            "entity_id": entity_id,
            "status": "pending",
            "retry_count": 0,
            "created_at": now,
            "message": (
                "Record added to the EMR synchronization queue."
            ),
        }

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


def get_sync_queue() -> List[Dict[str, Any]]:
    connection = get_connection()

    try:
        rows = connection.execute("""
            SELECT *
            FROM emr_sync_queue
            ORDER BY created_at DESC
        """).fetchall()

        records = []

        for row in rows:
            record = dict(row)

            try:
                record["payload"] = json_lib.loads(record["payload"])
            except (ValueError, TypeError):
                record["payload"] = {}

            records.append(record)

        return records

    finally:
        connection.close()


def get_sync_record(queue_id: str) -> Optional[Dict[str, Any]]:
    connection = get_connection()

    try:
        row = connection.execute(
            """
            SELECT *
            FROM emr_sync_queue
            WHERE queue_id = ?
            """,
            (queue_id,),
        ).fetchone()

        if row is None:
            return None

        record = dict(row)

        try:
            record["payload"] = json_lib.loads(record["payload"])
        except (ValueError, TypeError):
            record["payload"] = {}

        return record

    finally:
        connection.close()


def get_sync_history(queue_id: str) -> List[Dict[str, Any]]:
    connection = get_connection()

    try:
        rows = connection.execute(
            """
            SELECT
                audit_id,
                queue_id,
                previous_status,
                new_status,
                action,
                error_message,
                changed_at
            FROM emr_sync_audit
            WHERE queue_id = ?
            ORDER BY changed_at ASC, rowid ASC
            """,
            (queue_id,),
        ).fetchall()

        return [dict(row) for row in rows]

    finally:
        connection.close()


def update_sync_status(
    queue_id: str,
    expected_status: str,
    new_status: str,
    error_message: Optional[str] = None,
) -> Dict[str, Any]:

    allowed_transitions = {
        "pending": {"processing", "requires_review"},
        "processing": {"failed", "synced", "requires_review"},
        "failed": {"pending", "requires_review"},
        "requires_review": {"pending"},
    }

    if new_status not in allowed_transitions.get(expected_status, set()):
        raise ValueError(
            f"Invalid status transition: {expected_status} to {new_status}."
        )

    if error_message is not None:
        error_message = str(error_message).strip() or None

    now = _now()
    connection = get_connection()

    try:
        connection.execute("BEGIN IMMEDIATE")

        record = connection.execute(
            """
            SELECT status, retry_count
            FROM emr_sync_queue
            WHERE queue_id = ?
            """,
            (queue_id,),
        ).fetchone()

        if record is None:
            raise ValueError("Queue record not found.")

        if record["status"] != expected_status:
            raise ValueError(
                f"Cannot change record from "
                f"{record['status']} to {new_status}."
            )

        retry_count = record["retry_count"]

        next_retry_at: Optional[str] = None
        if expected_status == "failed" and new_status == "pending":
            retry_count += 1
        if new_status == "failed":
            delay_seconds = min(3600, 30 * (2 ** min(retry_count, 7)))
            next_retry_at = (DateTime.now(UTC.utc) + TimeDelta(seconds=delay_seconds)).isoformat()

        connection.execute(
            """
            UPDATE emr_sync_queue
            SET status = ?,
                error_message = ?,
                updated_at = ?,
                retry_count = ?,
                next_retry_at = ?
            WHERE queue_id = ?
              AND status = ?
            """,
            (
                new_status,
                error_message,
                now,
                retry_count,
                next_retry_at,
                queue_id,
                expected_status,
            ),
        )

        action = {
            "processing": "processing_started",
            "failed": "processing_failed",
            "pending": "review_resolved" if expected_status == "requires_review" else "retry_requested",
            "requires_review": "flagged_for_review",
            "synced": "sync_confirmed",
        }[new_status]

        connection.execute(
            """
            INSERT INTO emr_sync_audit (
                audit_id,
                queue_id,
                previous_status,
                new_status,
                action,
                error_message,
                changed_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(generate_uuid()),
                queue_id,
                expected_status,
                new_status,
                action,
                error_message,
                now,
            ),
        )

        connection.commit()

        return {
            "success": True,
            "queue_id": queue_id,
            "previous_status": expected_status,
            "status": new_status,
            "retry_count": retry_count,
            "updated_at": now,
        }

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


initialize_sync_queue()

def delete_sync_record(queue_id: str) -> Dict[str, Any]:
    """Delete a non-synced record from emr_sync_queue (audit history cascades)."""
    connection = get_connection()
    try:
        connection.execute("BEGIN IMMEDIATE")
        row = connection.execute(
            """
            SELECT queue_id, entity_type, entity_id, status
            FROM emr_sync_queue
            WHERE queue_id = ?
            """,
            (queue_id,),
        ).fetchone()
        if row is None:
            raise ValueError("Queue record not found.")
        if row["status"] == "synced":
            raise ValueError("Synced records cannot be deleted.")

        connection.execute(
            "DELETE FROM emr_sync_audit WHERE queue_id = ?",
            (queue_id,),
        )
        connection.execute(
            "DELETE FROM emr_sync_queue WHERE queue_id = ?",
            (queue_id,),
        )
        connection.commit()
        return {
            "success": True,
            "queue_id": row["queue_id"],
            "entity_type": row["entity_type"],
            "entity_id": row["entity_id"],
            "previous_status": row["status"],
            "message": "Queue record deleted.",
        }
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def compute_backoff_seconds(retry_count: int) -> int:
    return min(3600, 30 * (2 ** min(max(retry_count, 0), 7)))
