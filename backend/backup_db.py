"""Safe online SQLite backup utility for KiosksConnect (Sanjeevani).

Usage:
    python backend/backup_db.py
    python backend/backup_db.py --dest ./backups --keep 14
"""

from __future__ import annotations

import argparse
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

DEFAULT_DB = Path(__file__).resolve().parent / "sanjeevani.db"
DEFAULT_DEST = Path(__file__).resolve().parent / "backups"


def backup_sqlite(db_path: Path = DEFAULT_DB, dest_dir: Path = DEFAULT_DEST, keep: int = 14) -> Path:
    if not db_path.exists():
        raise FileNotFoundError(f"Database file not found: {db_path}")

    dest_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    backup_path = dest_dir / f"{db_path.stem}-{stamp}.db"

    src = sqlite3.connect(str(db_path))
    dst = sqlite3.connect(str(backup_path))
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()

    if keep > 0:
        existing = sorted(dest_dir.glob(f"{db_path.stem}-*.db"), key=lambda p: p.stat().st_mtime, reverse=True)
        for old in existing[keep:]:
            old.unlink(missing_ok=True)

    return backup_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Create a consistent online backup of sanjeevani.db")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB, help="Source SQLite database path")
    parser.add_argument("--dest", type=Path, default=DEFAULT_DEST, help="Destination backup directory")
    parser.add_argument("--keep", type=int, default=14, help="Number of newest backups to retain (0 = keep all)")
    args = parser.parse_args()

    out = backup_sqlite(args.db, args.dest, args.keep)
    print(f"Backup created: {out} ({out.stat().st_size} bytes)")


if __name__ == "__main__":
    main()