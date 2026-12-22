import json as json_lib
import sqlite3
from pathlib import Path
from datetime import datetime as DateTime, timezone as UTC
from uuid import uuid4 as generate_uuid
from typing import Any, Dict, List


DATABASE_PATH = Path(__file__).resolve().parent / "sanjeevani.db"


def get_connection() -> sqlite3.Connection:
    connection = sqlite3.connect(str(DATABASE_PATH))
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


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
                error_message TEXT
            )
        """)

        # Automatically queue every newly registered patient.
        connection.execute("""
            CREATE TRIGGER IF NOT EXISTS queue_new_patient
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
                        'village', NEW.village
                    ),
                    'pending',
                    strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
                    strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                );
            END;
        """)

        # Automatically queue every newly registered visit.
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

    queue_id = str(generate_uuid())
    now = DateTime.now(UTC.utc).isoformat()

    connection = get_connection()

    try:
        connection.execute(
            """
            INSERT INTO emr_sync_queue (
                queue_id,
                entity_type,
                entity_id,
                payload,
                status,
                created_at,
                updated_at
            )
            VALUES (?, ?, ?, ?, 'pending', ?, ?)
            """,
            (
                queue_id,
                entity_type,
                entity_id,
                json_lib.dumps(payload),
                now,
                now,
            ),
        )

        connection.commit()

    finally:
        connection.close()

    return {
        "queue_id": queue_id,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "status": "pending",
        "message": "Record added to the EMR synchronization queue.",
    }


def get_sync_queue() -> List[Dict[str, Any]]:
    connection = get_connection()

    try:
        rows = connection.execute(
            """
            SELECT *
            FROM emr_sync_queue
            ORDER BY created_at DESC
            """
        ).fetchall()

        records = []

        for row in rows:
            record = dict(row)
            record["payload"] = json_lib.loads(record["payload"])
            records.append(record)

        return records

    finally:
        connection.close()


initialize_sync_queue()