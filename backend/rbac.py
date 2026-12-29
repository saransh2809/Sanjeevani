"""Phase 4: Role-based access control (RBAC) and redacted audit logging.

Uses only Python stdlib (`hashlib.scrypt`, `hmac`, `secrets`, `sqlite3`).
Audit logs automatically redact Aadhaar digits, passwords, tokens, secrets,
and raw image/document payloads.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import re
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional
from uuid import uuid4

Role = Literal["registration_staff", "supervisor", "admin"]
VALID_ROLES = {"registration_staff", "supervisor", "admin"}
_SESSION_TTL_HOURS = 8
_SENSITIVE_KEYS = ("aadhaar", "password", "passwd", "token", "secret", "authorization", "raw_payload", "image")
_AADHAAR_DIGIT_RE = re.compile(r"(?<!\d)\d{4}[\s\-]?\d{4}[\s\-]?\d{4}(?!\d)")

DATABASE_PATH = Path(__file__).resolve().parent / "sanjeevani.db"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _conn(db_path: Optional[Path] = None) -> sqlite3.Connection:
    c = sqlite3.connect(db_path or DATABASE_PATH)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys = ON")
    return c


def initialize_security_tables(db_path: Optional[Path] = None) -> None:
    with _conn(db_path) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS staff_users (
                user_id TEXT PRIMARY KEY,
                username TEXT NOT NULL UNIQUE,
                full_name TEXT NOT NULL,
                role TEXT NOT NULL,
                centre_code TEXT,
                password_hash TEXT NOT NULL,
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS staff_sessions (
                token_hash TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES staff_users(user_id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS audit_events (
                event_id TEXT PRIMARY KEY,
                actor_id TEXT,
                role TEXT,
                action TEXT NOT NULL,
                entity_type TEXT,
                entity_id TEXT,
                centre_code TEXT,
                outcome TEXT NOT NULL,
                details_json TEXT,
                created_at TEXT NOT NULL
            )
            """
        )


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("ascii"), n=2**14, r=8, p=1)
    return f"scrypt${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, salt, expected_hex = stored_hash.split("$", 2)
        if algo != "scrypt":
            return False
        dk = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("ascii"), n=2**14, r=8, p=1)
        return hmac.compare_digest(dk.hex(), expected_hex)
    except Exception:
        return False


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def redact_value(value: Any) -> Any:
    if isinstance(value, dict):
        out: Dict[str, Any] = {}
        for k, v in value.items():
            if any(sk in str(k).lower() for sk in _SENSITIVE_KEYS):
                out[k] = "[REDACTED]"
            else:
                out[k] = redact_value(v)
        return out
    if isinstance(value, list):
        return [redact_value(v) for v in value]
    if isinstance(value, str):
        return _AADHAAR_DIGIT_RE.sub("[REDACTED-AADHAAR]", value)
    return value


def log_audit_event(
    action: str,
    outcome: str = "ok",
    actor_id: Optional[str] = None,
    role: Optional[str] = None,
    entity_type: Optional[str] = None,
    entity_id: Optional[str] = None,
    centre_code: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    event_id = str(uuid4())
    created_at = _now_iso()
    safe_details = redact_value(details) if details else None
    details_json = json.dumps(safe_details) if safe_details is not None else None
    with _conn(db_path) as conn:
        conn.execute(
            """
            INSERT INTO audit_events (
                event_id, actor_id, role, action, entity_type,
                entity_id, centre_code, outcome, details_json, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                event_id,
                actor_id,
                role,
                action,
                entity_type,
                entity_id,
                (centre_code or "").upper() or None,
                outcome,
                details_json,
                created_at,
            ),
        )
    return {
        "event_id": event_id,
        "actor_id": actor_id,
        "role": role,
        "action": action,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "centre_code": centre_code,
        "outcome": outcome,
        "details": safe_details,
        "created_at": created_at,
    }


def list_audit_events(
    limit: int = 50,
    centre_code: Optional[str] = None,
    action: Optional[str] = None,
    db_path: Optional[Path] = None,
) -> List[Dict[str, Any]]:
    clauses: List[str] = []
    params: List[Any] = []
    if centre_code:
        clauses.append("centre_code = ?")
        params.append(centre_code.strip().upper())
    if action:
        clauses.append("action = ?")
        params.append(action.strip())
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    params.append(max(1, min(limit, 200)))
    with _conn(db_path) as conn:
        rows = conn.execute(
            f"SELECT * FROM audit_events {where} ORDER BY created_at DESC LIMIT ?",
            params,
        ).fetchall()
    out: List[Dict[str, Any]] = []
    for r in rows:
        d = dict(r)
        raw_j = d.pop("details_json", None)
        d["details"] = json.loads(raw_j) if raw_j else None
        out.append(d)
    return out


def count_staff_users(db_path: Optional[Path] = None) -> int:
    with _conn(db_path) as conn:
        row = conn.execute("SELECT COUNT(*) AS n FROM staff_users").fetchone()
    return int(row["n"]) if row else 0


def create_staff_user(
    username: str,
    full_name: str,
    password: str,
    role: str = "registration_staff",
    centre_code: Optional[str] = None,
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    uname = (username or "").strip().lower()
    if not re.fullmatch(r"[a-z0-9._\-]{3,40}", uname):
        raise ValueError("Username must be 3-40 chars (lowercase letters, digits, ., _, -).")
    if len(password or "") < 8:
        raise ValueError("Password must be at least 8 characters.")
    norm_role = (role or "").strip().lower()
    if norm_role not in VALID_ROLES:
        raise ValueError(f"Invalid role. Choose from: {', '.join(sorted(VALID_ROLES))}.")
    user_id = str(uuid4())
    created_at = _now_iso()
    pw_hash = hash_password(password)
    with _conn(db_path) as conn:
        try:
            conn.execute(
                """
                INSERT INTO staff_users (user_id, username, full_name, role, centre_code, password_hash, is_active, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 1, ?)
                """,
                (user_id, uname, full_name.strip(), norm_role, (centre_code or "").upper() or None, pw_hash, created_at),
            )
        except sqlite3.IntegrityError:
            raise ValueError(f"Username '{uname}' already exists.") from None
    return {
        "user_id": user_id,
        "username": uname,
        "full_name": full_name.strip(),
        "role": norm_role,
        "centre_code": (centre_code or "").upper() or None,
        "is_active": True,
        "created_at": created_at,
    }


def authenticate_staff(username: str, password: str, db_path: Optional[Path] = None) -> Optional[Dict[str, Any]]:
    uname = (username or "").strip().lower()
    with _conn(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM staff_users WHERE username = ? AND is_active = 1",
            (uname,),
        ).fetchone()
    if row is None or not verify_password(password, row["password_hash"]):
        return None
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    expires = now + timedelta(hours=_SESSION_TTL_HOURS)
    with _conn(db_path) as conn:
        conn.execute(
            "INSERT INTO staff_sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
            (_hash_token(token), row["user_id"], now.isoformat(), expires.isoformat()),
        )
    return {
        "token": token,
        "expires_at": expires.isoformat(),
        "user": {
            "user_id": row["user_id"],
            "username": row["username"],
            "full_name": row["full_name"],
            "role": row["role"],
            "centre_code": row["centre_code"],
        },
    }


def get_session_user(token: str, db_path: Optional[Path] = None) -> Optional[Dict[str, Any]]:
    if not token:
        return None
    th = _hash_token(token.strip())
    with _conn(db_path) as conn:
        row = conn.execute(
            """
            SELECT u.user_id, u.username, u.full_name, u.role, u.centre_code, s.expires_at
            FROM staff_sessions s
            JOIN staff_users u ON u.user_id = s.user_id
            WHERE s.token_hash = ? AND u.is_active = 1
            """,
            (th,),
        ).fetchone()
        if row is None:
            return None
        try:
            exp = datetime.fromisoformat(row["expires_at"])
        except ValueError:
            return None
        if exp <= datetime.now(timezone.utc):
            conn.execute("DELETE FROM staff_sessions WHERE token_hash = ?", (th,))
            return None
    return {
        "user_id": row["user_id"],
        "username": row["username"],
        "full_name": row["full_name"],
        "role": row["role"],
        "centre_code": row["centre_code"],
    }


def revoke_session(token: str, db_path: Optional[Path] = None) -> None:
    if not token:
        return
    with _conn(db_path) as conn:
        conn.execute("DELETE FROM staff_sessions WHERE token_hash = ?", (_hash_token(token.strip()),))
