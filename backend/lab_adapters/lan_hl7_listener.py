"""TCP/LAN listener for analyzers that speak HL7 over MLLP -- the common case
for networked analyzers such as the Erba H360, once its Communication/Network
settings screen is pointed at this machine's IP and port.

Run this script on a PC reachable from the analyzer's network, with network
access to the KiosksConnect backend (can be the same PC as the backend, or a
different one).

    set KIOSKSCONNECT_BACKEND_URL=http://<backend-host>:8000
    set HL7_LISTEN_PORT=6661
    python lan_hl7_listener.py

Needs calibration against this specific analyzer before relying on it:
 1. MLLP framing (VT ... FS CR) and the ACK sent back follow the HL7
    standard and should work as-is for most instruments.
 2. Which segment carries the sample/specimen ID varies by vendor -- some
    put it in OBR-3 (filler order number), others in SPM-2, others reuse
    PID-3 (patient ID). SAMPLE_ID_SEGMENT_FIELD below is a first guess, not
    a certainty; capture one real message (set LOG_RAW_MESSAGES=1) and
    check it against `extract_sample_id` before trusting it in production.
"""

import logging
import os
import socketserver

from common import IngestError, post_lab_results


logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s: %(message)s")
logger = logging.getLogger("hl7_listener")

LISTEN_HOST = os.environ.get("HL7_LISTEN_HOST", "0.0.0.0")
LISTEN_PORT = int(os.environ.get("HL7_LISTEN_PORT", "6661"))
SOURCE_MACHINE = os.environ.get("HL7_SOURCE_MACHINE", "Unnamed HL7 Analyzer")
LOG_RAW_MESSAGES = os.environ.get("LOG_RAW_MESSAGES", "0") == "1"

VT = b"\x0b"
FS = b"\x1c"
CR = b"\x0d"


def parse_segments(message_text: str) -> list[list[str]]:
    return [
        segment.split("|")
        for segment in message_text.split("\r")
        if segment.strip()
    ]


def extract_sample_id(segments: list[list[str]]) -> str | None:
    for segment in segments:
        if segment and segment[0] == "OBR" and len(segment) > 3 and segment[3].strip():
            # OBR-3: Filler Order Number -- usually the lab's own sample/
            # accession ID, which is what should match our visit_id barcode.
            return segment[3].split("^")[0].strip()
    for segment in segments:
        if segment and segment[0] == "SPM" and len(segment) > 2 and segment[2].strip():
            return segment[2].split("^")[0].strip()
    return None


def extract_results(segments: list[list[str]]) -> list[dict]:
    results = []
    for segment in segments:
        if not segment or segment[0] != "OBX" or len(segment) < 6:
            continue

        identifier = segment[3] if len(segment) > 3 else ""
        parts = identifier.split("^")
        test_code = parts[0].strip() if parts else identifier.strip()
        test_name = parts[1].strip() if len(parts) > 1 and parts[1].strip() else test_code

        value = segment[5].strip() if len(segment) > 5 else ""
        unit = segment[6].strip() if len(segment) > 6 else None
        reference_range = segment[7].strip() if len(segment) > 7 else None
        flag = segment[8].strip() if len(segment) > 8 else None

        if not test_code or not value:
            continue

        results.append(
            {
                "test_code": test_code,
                "test_name": test_name,
                "value": value,
                "unit": unit or None,
                "reference_range": reference_range or None,
                "flag": flag or None,
            }
        )
    return results


def build_ack(segments: list[list[str]]) -> bytes:
    msh = next((s for s in segments if s and s[0] == "MSH"), None)
    control_id = msh[9] if msh and len(msh) > 9 else "0"
    field_sep = "|"
    encoding_chars = msh[1] if msh and len(msh) > 1 else "^~\\&"

    ack_text = (
        f"MSH{field_sep}{encoding_chars}{field_sep}KIOSKSCONNECT{field_sep}"
        f"{field_sep}{field_sep}{field_sep}{field_sep}ACK{field_sep}"
        f"{control_id}{field_sep}P{field_sep}2.3\r"
        f"MSA{field_sep}AA{field_sep}{control_id}\r"
    )
    return VT + ack_text.encode("ascii", errors="replace") + FS + CR


def handle_message(raw_bytes: bytes) -> bytes:
    message_text = raw_bytes.decode("ascii", errors="replace")

    if LOG_RAW_MESSAGES:
        logger.info("Raw HL7 message: %r", message_text)

    segments = parse_segments(message_text)
    sample_id = extract_sample_id(segments)
    results = extract_results(segments)

    if sample_id and results:
        try:
            created = post_lab_results(sample_id, SOURCE_MACHINE, results)
            logger.info("Sent %d result(s) for sample '%s'.", len(created), sample_id)
        except IngestError as error:
            logger.error(str(error))
    elif not sample_id:
        logger.warning("Message had no recognizable sample ID; dropping %d result(s).", len(results))
    else:
        logger.info("Message for sample '%s' had no OBX results; nothing to send.", sample_id)

    return build_ack(segments)


class MLLPHandler(socketserver.BaseRequestHandler):
    def handle(self) -> None:
        buffer = b""
        while True:
            chunk = self.request.recv(4096)
            if not chunk:
                break
            buffer += chunk

            while VT in buffer and FS in buffer:
                start = buffer.index(VT) + 1
                end = buffer.index(FS)
                message = buffer[start:end]
                buffer = buffer[end + len(FS):].lstrip(CR)

                ack = handle_message(message)
                self.request.sendall(ack)


def main() -> None:
    with socketserver.ThreadingTCPServer((LISTEN_HOST, LISTEN_PORT), MLLPHandler) as server:
        logger.info("Listening for HL7/MLLP connections on %s:%d.", LISTEN_HOST, LISTEN_PORT)
        server.serve_forever()


if __name__ == "__main__":
    main()
