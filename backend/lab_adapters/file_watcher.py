"""Folder watcher for analyzers whose results only reach a companion PC's own
software (not this backend directly) -- the Mispa-series analyzer with its
own result-management PC is the case this was written for.

Use this when that software can export each run as a CSV (many Indian lab
software packages have an "Export" or "Save as CSV" option). Point it at
whatever folder the software exports into; this script picks up each new
file, forwards its rows to the backend, and moves the file into a
"processed" subfolder so a restart never re-sends it.

Run this script on the companion PC itself (or anywhere with filesystem
access to its export folder), with network access to the KiosksConnect
backend.

    set KIOSKSCONNECT_BACKEND_URL=http://<backend-host>:8000
    set WATCH_FOLDER=C:\\MispaExports
    python file_watcher.py

Needs calibration against this specific software's export before relying on
it:
 1. The exact column names/order are unknown until we see a real exported
    file. COLUMN_* constants below are a first guess at common names; set
    them (as environment variables) to match the real header row, or edit
    `parse_csv_row` directly once you have a sample export in hand.
 2. If the software can only export to Excel (.xlsx) rather than CSV, this
    script needs `openpyxl` and a small change to `iter_new_files`/
    `parse_result_file` -- flag this back and we'll adjust it once we know.
"""

import csv
import logging
import os
import shutil
import time
from pathlib import Path

from common import IngestError, post_lab_results


logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s: %(message)s")
logger = logging.getLogger("file_watcher")

WATCH_FOLDER = Path(os.environ.get("WATCH_FOLDER", "./watch"))
PROCESSED_SUBFOLDER = "processed"
FAILED_SUBFOLDER = "failed"
POLL_INTERVAL_SECONDS = float(os.environ.get("POLL_INTERVAL_SECONDS", "5"))
SOURCE_MACHINE = os.environ.get("FILE_SOURCE_MACHINE", "Unnamed Analyzer (file export)")

# First-guess column names; override via environment variables once a real
# exported file shows the actual header row.
COLUMN_SAMPLE_ID = os.environ.get("COLUMN_SAMPLE_ID", "SampleID")
COLUMN_TEST_CODE = os.environ.get("COLUMN_TEST_CODE", "TestCode")
COLUMN_TEST_NAME = os.environ.get("COLUMN_TEST_NAME", "TestName")
COLUMN_VALUE = os.environ.get("COLUMN_VALUE", "Result")
COLUMN_UNIT = os.environ.get("COLUMN_UNIT", "Unit")
COLUMN_REFERENCE_RANGE = os.environ.get("COLUMN_REFERENCE_RANGE", "ReferenceRange")
COLUMN_FLAG = os.environ.get("COLUMN_FLAG", "Flag")


def parse_csv_row(row: dict) -> tuple[str | None, dict | None]:
    sample_id = (row.get(COLUMN_SAMPLE_ID) or "").strip() or None
    test_code = (row.get(COLUMN_TEST_CODE) or row.get(COLUMN_TEST_NAME) or "").strip()
    value = (row.get(COLUMN_VALUE) or "").strip()

    if not test_code or not value:
        return sample_id, None

    result = {
        "test_code": test_code,
        "test_name": (row.get(COLUMN_TEST_NAME) or test_code).strip(),
        "value": value,
        "unit": (row.get(COLUMN_UNIT) or "").strip() or None,
        "reference_range": (row.get(COLUMN_REFERENCE_RANGE) or "").strip() or None,
        "flag": (row.get(COLUMN_FLAG) or "").strip() or None,
    }
    return sample_id, result


def parse_result_file(path: Path) -> dict[str, list[dict]]:
    """Group a file's rows by sample ID (a file may contain one run or many)."""

    by_sample: dict[str, list[dict]] = {}

    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            sample_id, result = parse_csv_row(row)
            if sample_id and result:
                by_sample.setdefault(sample_id, []).append(result)

    return by_sample


def iter_new_files():
    for path in sorted(WATCH_FOLDER.glob("*.csv")):
        if path.is_file():
            yield path


def process_file(path: Path) -> None:
    logger.info("Processing %s", path.name)

    try:
        by_sample = parse_result_file(path)
    except Exception:
        logger.exception("Could not parse %s; moving to %s/.", path.name, FAILED_SUBFOLDER)
        _move_to(path, FAILED_SUBFOLDER)
        return

    if not by_sample:
        logger.warning("%s had no usable rows (check COLUMN_* settings); moving to %s/.", path.name, FAILED_SUBFOLDER)
        _move_to(path, FAILED_SUBFOLDER)
        return

    all_ok = True
    for sample_id, results in by_sample.items():
        try:
            created = post_lab_results(sample_id, SOURCE_MACHINE, results)
            logger.info("Sent %d result(s) for sample '%s'.", len(created), sample_id)
        except IngestError as error:
            all_ok = False
            logger.error(str(error))

    _move_to(path, PROCESSED_SUBFOLDER if all_ok else FAILED_SUBFOLDER)


def _move_to(path: Path, subfolder: str) -> None:
    destination_dir = WATCH_FOLDER / subfolder
    destination_dir.mkdir(exist_ok=True)
    shutil.move(str(path), str(destination_dir / path.name))


def main() -> None:
    WATCH_FOLDER.mkdir(parents=True, exist_ok=True)
    logger.info("Watching %s for new export files...", WATCH_FOLDER.resolve())

    while True:
        for path in iter_new_files():
            process_file(path)
        time.sleep(POLL_INTERVAL_SECONDS)


if __name__ == "__main__":
    main()
