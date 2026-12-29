"""Serial (RS-232) listener for analyzers that speak ASTM E1394 over a COM
port -- the common case for semi-automated benchtop analyzers such as the
Merilyzer CliniQuant micro, once its "PC"/"LIS" output port is connected to
this machine with a null-modem / USB-to-serial cable.

Run this script on a PC physically wired to the analyzer, with network access
to the KiosksConnect backend. It does NOT need to run on the same machine as
the backend.

    pip install -r requirements.txt
    set KIOSKSCONNECT_BACKEND_URL=http://<backend-host>:8000
    set ASTM_SERIAL_PORT=COM3
    python serial_astm_listener.py

Needs calibration against this specific analyzer before relying on it:
 1. Low-level framing (STX/ETX/checksum, ENQ/ACK handshake) follows the ASTM
    E1394 standard and should work as-is for most instruments.
 2. The exact field layout of the R (result) and O (order/specimen) records
    can vary slightly by vendor. RECORD_FIELD_POSITIONS below follows the
    standard positions; capture one real transmission from the analyzer
    (set LOG_RAW_FRAMES=1) and compare it against the parsing in
    `parse_order_record` / `parse_result_record` before trusting it in
    production.
"""

import logging
import os
import sys
import time

from common import IngestError, post_lab_results

try:
    import serial
except ImportError:
    print(
        "pyserial is required: pip install -r requirements.txt",
        file=sys.stderr,
    )
    raise


logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s: %(message)s")
logger = logging.getLogger("astm_listener")

SERIAL_PORT = os.environ.get("ASTM_SERIAL_PORT", "COM3")
BAUD_RATE = int(os.environ.get("ASTM_BAUD_RATE", "9600"))
SOURCE_MACHINE = os.environ.get("ASTM_SOURCE_MACHINE", "Unnamed ASTM Analyzer")
LOG_RAW_FRAMES = os.environ.get("LOG_RAW_FRAMES", "0") == "1"

ENQ, ACK, NAK, STX, ETX, ETB, EOT, CR, LF = (
    b"\x05", b"\x06", b"\x15", b"\x02", b"\x03", b"\x17", b"\x04", b"\x0d", b"\x0a",
)


def _checksum_ok(frame_body: bytes, checksum_hex: bytes) -> bool:
    total = sum(frame_body) % 256
    return f"{total:02X}".encode("ascii") == checksum_hex.upper()


def read_astm_message(ser: "serial.Serial") -> str | None:
    """Wait for ENQ, ACK it, read frames until EOT, return the joined text."""

    byte = ser.read(1)
    if byte != ENQ:
        return None
    ser.write(ACK)

    records_text = []

    while True:
        start = ser.read(1)
        if start == EOT:
            break
        if start != STX:
            continue

        buffer = bytearray()
        while True:
            chunk = ser.read(1)
            if chunk in (ETX, ETB):
                break
            if not chunk:
                break
            buffer += chunk

        checksum = ser.read(2)
        ser.read(2)  # trailing CR LF

        # Checksum covers everything between STX and the checksum field
        # (frame-sequence digit + text + ETX/ETB), but not STX itself.
        terminator = ETX if chunk == ETX else ETB
        if _checksum_ok(bytes(buffer) + terminator, checksum):
            ser.write(ACK)
        else:
            ser.write(NAK)
            continue

        text = bytes(buffer).decode("ascii", errors="replace")
        # Strip the leading frame-sequence digit (ASTM frames are numbered 0-7).
        if text and text[0].isdigit():
            text = text[1:]
        records_text.append(text)

    return "".join(records_text)


# Standard ASTM E1394 field positions (0-indexed after splitting on '|').
# O|seq|sample_id|...        <- specimen/sample ID is field 2
# R|seq|test_code^...|value|units|ref_range|abn_flag|...
def parse_order_record(fields: list[str]) -> str | None:
    if len(fields) > 2 and fields[2].strip():
        return fields[2].strip()
    return None


def parse_result_record(fields: list[str]) -> dict | None:
    if len(fields) < 4:
        return None

    test_component = fields[2] if len(fields) > 2 else ""
    # Component 1 (after the first ^) is usually the human-readable test
    # name; component 0 is the vendor's own test code.
    parts = test_component.split("^")
    test_code = parts[0].strip() if parts else test_component.strip()
    test_name = parts[1].strip() if len(parts) > 1 and parts[1].strip() else test_code

    value = fields[3].strip() if len(fields) > 3 else ""
    unit = fields[4].strip() if len(fields) > 4 else None
    reference_range = fields[5].strip() if len(fields) > 5 else None
    flag = fields[6].strip() if len(fields) > 6 else None

    if not test_code or not value:
        return None

    return {
        "test_code": test_code,
        "test_name": test_name,
        "value": value,
        "unit": unit or None,
        "reference_range": reference_range or None,
        "flag": flag or None,
    }


def handle_message(raw_text: str) -> None:
    if LOG_RAW_FRAMES:
        logger.info("Raw ASTM message: %r", raw_text)

    sample_id = None
    results = []

    for record in raw_text.split("\r"):
        if not record:
            continue
        fields = record.split("|")
        record_type = fields[0][:1] if fields and fields[0] else ""

        if record_type == "O":
            sample_id = parse_order_record(fields) or sample_id
        elif record_type == "R":
            result = parse_result_record(fields)
            if result:
                results.append(result)

    if sample_id is None:
        logger.warning("Message had no specimen/sample ID (O record); dropping %d result(s).", len(results))
        return

    if not results:
        logger.info("Message for sample '%s' had no result (R) records; nothing to send.", sample_id)
        return

    try:
        created = post_lab_results(sample_id, SOURCE_MACHINE, results)
        logger.info("Sent %d result(s) for sample '%s'.", len(created), sample_id)
    except IngestError as error:
        logger.error(str(error))


def main() -> None:
    logger.info("Opening %s at %d baud...", SERIAL_PORT, BAUD_RATE)

    while True:
        try:
            with serial.Serial(SERIAL_PORT, BAUD_RATE, timeout=5) as ser:
                logger.info("Listening for ASTM transmissions on %s.", SERIAL_PORT)
                while True:
                    message = read_astm_message(ser)
                    if message:
                        handle_message(message)
        except serial.SerialException as error:
            logger.error("Serial error (%s); retrying in 5s...", error)
            time.sleep(5)


if __name__ == "__main__":
    main()
