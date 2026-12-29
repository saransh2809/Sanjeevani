"""Shared helper for every machine adapter: post normalized results to the
KiosksConnect backend's /api/lab-results/ingest endpoint.

Each adapter (serial, LAN/HL7, file-watcher) is responsible for understanding
its own analyzer's native protocol or export format; once it has parsed a
result set into plain dicts, it hands them to `post_lab_results` here so every
adapter talks to the backend the same way.
"""

import json
import os
import urllib.error
import urllib.request


BACKEND_URL = os.environ.get("KIOSKSCONNECT_BACKEND_URL", "http://localhost:8000")


class IngestError(Exception):
    """Raised when the backend rejects or fails to accept a result batch."""


def post_lab_results(
    sample_id: str,
    source_machine: str,
    results: list[dict],
    observed_at: str | None = None,
    raw_payload: str | None = None,
    backend_url: str | None = None,
) -> list[dict]:
    """POST one result batch for one sample to the backend.

    `results` is a list of dicts shaped like:
        {"test_code": "HGB", "test_name": "Hemoglobin", "value": "9.2",
         "unit": "g/dL", "flag": "L", "reference_range": "12-16"}

    Raises IngestError with the backend's own message on any failure
    (including an unknown sample_id, which usually means the barcode on the
    tube doesn't match any visit_id -- check it was written/printed correctly
    at intake).
    """

    url = (backend_url or BACKEND_URL).rstrip("/") + "/api/lab-results/ingest"

    body = json.dumps(
        {
            "sample_id": sample_id,
            "source_machine": source_machine,
            "observed_at": observed_at,
            "raw_payload": raw_payload,
            "results": results,
        }
    ).encode("utf-8")

    request = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        detail = error.read().decode("utf-8", errors="replace")
        raise IngestError(f"Backend rejected results for sample '{sample_id}': {detail}") from error
    except urllib.error.URLError as error:
        raise IngestError(f"Could not reach backend at {url}: {error.reason}") from error
