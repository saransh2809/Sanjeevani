# Lab machine adapters

Bridges between a diagnostic analyzer and the backend's one shared endpoint,
`POST /api/lab-results/ingest`. Each adapter understands one analyzer's native
output and normalizes it into that endpoint's shape; the backend only ever
has to understand one format, no matter how many more machines get added.

Every adapter ultimately calls `post_lab_results(sample_id, source_machine,
results)` in `common.py`. `sample_id` must equal the `visit_id` of the visit
the sample belongs to -- that's the value that should be written or printed
as the barcode on the sample tube at intake, so a scan at the analyzer routes
results back to the right patient automatically.

## Which adapter for which machine

Based on what we've looked at so far:

| Machine | Likely adapter | Confirm first |
|---|---|---|
| Merilyzer CliniQuant micro | `serial_astm_listener.py` | Does it have an RS-232/COM port on the back (separate from the printer)? |
| Erba H360 | `lan_hl7_listener.py` (or `serial_astm_listener.py` if no LAN) | Check its Communication/Network settings screen for an IP/port field, or the back panel for RS-232 |
| Mispa-series analyzer + companion PC | `file_watcher.py` | Can the companion software export results to CSV, and to which folder? |
| Any further machine | one of the three above, or a new adapter if its output doesn't fit | Same three questions: data port? network/HL7 menu? companion PC export? |

None of these are fully wired up yet -- each has a clearly marked
calibration step at the top of its file (exact field positions for ASTM/HL7,
or column names for the CSV export) that needs a real sample transmission or
export file from that specific machine to confirm. Until then, treat them as
working skeletons: the framing/protocol-level code (ASTM checksums, MLLP
handshakes, CSV file handling) is complete and correct, but the
machine-specific field mapping is a first guess.

## Running one

Each script is independent, reads its configuration from environment
variables, and is meant to run on whichever PC is physically closest to that
machine (not necessarily the same PC as the KiosksConnect backend):

```
pip install -r requirements.txt

set KIOSKSCONNECT_BACKEND_URL=http://<backend-host>:8000

REM serial_astm_listener.py
set ASTM_SERIAL_PORT=COM3
set ASTM_SOURCE_MACHINE=Merilyzer CliniQuant micro
python serial_astm_listener.py

REM lan_hl7_listener.py
set HL7_LISTEN_PORT=6661
set HL7_SOURCE_MACHINE=Erba H360
python lan_hl7_listener.py

REM file_watcher.py
set WATCH_FOLDER=C:\MispaExports
set FILE_SOURCE_MACHINE=Mispa Analyzer
python file_watcher.py
```

Each one logs what it sends and any error the backend returns (most often: an
unknown `sample_id`, meaning the barcode doesn't match any visit -- check it
was written/printed correctly at intake).

## Testing one adapter without real hardware

Create a visit through the normal app first, note its `visit_id`, then POST a
fake result batch straight at the backend to confirm the whole pipeline (not
the adapter) works end to end:

```
curl -X POST http://localhost:8000/api/lab-results/ingest \
  -H "Content-Type: application/json" \
  -d "{\"sample_id\": \"<visit_id>\", \"source_machine\": \"Test\", \"results\": [{\"test_code\": \"HGB\", \"test_name\": \"Hemoglobin\", \"value\": \"9.2\", \"unit\": \"g/dL\", \"flag\": \"L\"}]}"
```

The result should immediately show up under that patient's visit history.
