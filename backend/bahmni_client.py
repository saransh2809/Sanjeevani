import os
import json
import base64
import http.cookiejar
import socket

from urllib.request import (
    Request,
    build_opener,
    HTTPCookieProcessor,
)
from urllib.parse import urlencode, quote, urlsplit
from urllib.error import HTTPError, URLError
from typing import Any, Optional


class BahmniConnectionError(Exception):
    """Raised when communication with Bahmni fails."""


class BahmniClient:
    """
    Connector for Bahmni's OpenMRS REST API.

    Credentials are loaded from environment variables.
    Authentication uses Basic Auth to establish a session.
    Subsequent requests use the managed session cookie.

    This client provides API communication foundations.
    It does not independently guarantee clinical data compatibility.
    """

    def __init__(self):
        self.base_url = os.getenv(
            "BAHMNI_BASE_URL", ""
        ).strip().rstrip("/")

        self.username = os.getenv(
            "BAHMNI_USERNAME", ""
        )

        self.password = os.getenv(
            "BAHMNI_PASSWORD", ""
        )

        self.api_path = os.getenv(
            "BAHMNI_API_PATH",
            "/openmrs/ws/rest/v1",
        ).strip("/")

        try:
            self.timeout = int(
                os.getenv("BAHMNI_TIMEOUT", "15")
            )
        except (TypeError, ValueError):
            self.timeout = 15

        self.timeout = max(1, min(self.timeout, 60))

        self.session_id: Optional[str] = None
        self.authenticated = False

        self.cookie_jar = http.cookiejar.CookieJar()

        self.opener = build_opener(
            HTTPCookieProcessor(self.cookie_jar)
        )

    @property
    def is_configured(self) -> bool:
        return bool(
            self.base_url
            and self.username
            and self.password
        )

    @property
    def api_url(self) -> str:
        return f"{self.base_url}/{self.api_path}"

    def _validate_base_url(self) -> None:
        """Validate the configured Bahmni server URL."""

        if not self.base_url:
            raise BahmniConnectionError(
                "Bahmni server URL is not configured."
            )

        try:
            parsed = urlsplit(self.base_url)
        except ValueError:
            raise BahmniConnectionError(
                "Bahmni server URL is invalid."
            ) from None

        if parsed.scheme not in ("http", "https"):
            raise BahmniConnectionError(
                "Bahmni URL must use HTTP or HTTPS."
            )

        if not parsed.hostname:
            raise BahmniConnectionError(
                "Bahmni server hostname is missing."
            )

        if parsed.username or parsed.password:
            raise BahmniConnectionError(
                "Credentials must not be included in the server URL."
            )

        if parsed.query or parsed.fragment:
            raise BahmniConnectionError(
                "Bahmni server URL cannot contain query parameters or fragments."
            )

        hostname = parsed.hostname.lower()

        local_hosts = {
            "localhost",
            "127.0.0.1",
            "::1",
        }

        if parsed.scheme == "http" and hostname not in local_hosts:
            raise BahmniConnectionError(
                "HTTPS is required for non-local Bahmni servers."
            )

    def _check_configuration(self) -> None:
        self._validate_base_url()

        if not self.username or not self.password:
            raise BahmniConnectionError(
                "Bahmni credentials are not configured."
            )

        if not self.api_path:
            raise BahmniConnectionError(
                "Bahmni API path is not configured."
            )

        if any(
            part in self.api_path.split("/")
            for part in (".", "..")
        ):
            raise BahmniConnectionError(
                "Bahmni API path contains an invalid segment."
            )

    def _reset_session(self) -> None:
        """Clear local authentication state and cookies."""

        self.session_id = None
        self.authenticated = False

        self.cookie_jar.clear()

    def _handle_http_error(
        self,
        error: HTTPError,
    ) -> None:
        """Convert HTTP errors into safe application errors."""

        status = error.code

        if status == 401:
            message = "Bahmni authentication failed."

        elif status == 403:
            message = "Bahmni access is forbidden."

        elif status == 404:
            message = "Bahmni API endpoint was not found."

        elif status == 409:
            message = "Bahmni reported a conflicting record."

        elif status == 400:
            message = "Bahmni rejected the request."

        elif status == 429:
            message = "Bahmni request limit was reached."

        elif status >= 500:
            message = "Bahmni server encountered an internal error."

        else:
            message = f"Bahmni returned HTTP {status}."

        if status == 401:
            self._reset_session()

        raise BahmniConnectionError(message) from None

    @staticmethod
    def _parse_json_response(response) -> Any:
        """Read and validate a JSON response."""

        try:
            raw = response.read()

            if not raw:
                return {}

            return json.loads(
                raw.decode("utf-8")
            )

        except (
            UnicodeDecodeError,
            json.JSONDecodeError,
        ):
            raise BahmniConnectionError(
                "Bahmni returned an invalid JSON response."
            ) from None

    def _authenticate(self) -> dict:
        """Establish an authenticated OpenMRS session."""

        self._check_configuration()

        self._reset_session()

        credentials = f"{self.username}:{self.password}"

        encoded = base64.b64encode(
            credentials.encode("utf-8")
        ).decode("ascii")

        request = Request(
            url=f"{self.api_url}/session",
            headers={
                "Authorization": f"Basic {encoded}",
                "Accept": "application/json",
            },
            method="GET",
        )

        try:
            with self.opener.open(
                request,
                timeout=self.timeout,
            ) as response:

                result = self._parse_json_response(
                    response
                )

                if not isinstance(result, dict):
                    raise BahmniConnectionError(
                        "Bahmni returned an unexpected session response."
                    )

                if not result.get("authenticated"):
                    self._reset_session()

                    raise BahmniConnectionError(
                        "Bahmni did not authenticate the session."
                    )

                self.session_id = result.get("sessionId")
                self.authenticated = True

                return result

        except HTTPError as error:
            self._handle_http_error(error)
            raise BahmniConnectionError("Bahmni authentication failed.") from None

        except (URLError, OSError, socket.timeout):
            self._reset_session()

            raise BahmniConnectionError(
                "Unable to reach the Bahmni server."
            ) from None

    @staticmethod
    def _validate_endpoint(endpoint: str) -> str:
        """Reject unsafe or malformed API endpoint paths."""

        if not isinstance(endpoint, str) or not endpoint:
            raise ValueError(
                "API endpoint must be a non-empty string."
            )

        if endpoint.startswith("//"):
            raise ValueError(
                "Invalid API endpoint."
            )

        if "://" in endpoint:
            raise ValueError(
                "Absolute URLs are not allowed as API endpoints."
            )

        if "\\" in endpoint:
            raise ValueError(
                "Invalid API endpoint path."
            )

        segments = endpoint.strip("/").split("/")

        if any(
            segment in (".", "..")
            for segment in segments
        ):
            raise ValueError(
                "API endpoint contains an invalid path segment."
            )

        return endpoint.lstrip("/")

    def _request(
        self,
        method: str,
        endpoint: str,
        params: Optional[dict] = None,
        payload: Optional[dict] = None,
    ) -> Any:
        """Send an authenticated request to OpenMRS."""

        self._check_configuration()

        if not isinstance(method, str) or not method.strip():
            raise ValueError(
                "HTTP method is required."
            )

        endpoint = self._validate_endpoint(endpoint)

        if payload is not None and not isinstance(payload, dict):
            raise ValueError(
                "Request payload must be a dictionary."
            )

        if not self.authenticated:
            self._authenticate()

        url = f"{self.api_url}/{endpoint}"

        if params:
            url += "?" + urlencode(params)

        headers = {
            "Accept": "application/json",
        }

        body = None

        if payload is not None:
            headers["Content-Type"] = "application/json"

            try:
                body = json.dumps(
                    payload,
                    ensure_ascii=False,
                ).encode("utf-8")

            except (TypeError, ValueError):
                raise ValueError(
                    "Request payload cannot be serialized to JSON."
                ) from None

        request = Request(
            url=url,
            data=body,
            headers=headers,
            method=method.upper(),
        )

        try:
            with self.opener.open(
                request,
                timeout=self.timeout,
            ) as response:

                return self._parse_json_response(
                    response
                )

        except HTTPError as error:
            self._handle_http_error(error)
            raise BahmniConnectionError("Bahmni authentication failed.") from None

        except (URLError, OSError, socket.timeout):
            self._reset_session()
            raise BahmniConnectionError(
                "Unable to reach the Bahmni server."
            ) from None

    def check_connection(self) -> dict:
        """Check Bahmni connectivity and authentication."""

        result = self._request(
            "GET",
            "session",
        )

        authenticated = (
            isinstance(result, dict)
            and bool(result.get("authenticated"))
        )

        return {
            "connected": authenticated,
            "service": "Bahmni OpenMRS",
            "authenticated": authenticated,
        }

    def search_patients(self, query: str) -> Any:
        """Search existing Bahmni patients."""

        if not isinstance(query, str) or not query.strip():
            raise ValueError(
                "Patient search query cannot be empty."
            )

        return self._request(
            "GET",
            "patient",
            params={
                "q": query.strip(),
                "v": "default",
            },
        )

    def get_patient(self, patient_uuid: str) -> Any:
        """Retrieve a Bahmni patient by UUID."""

        if not isinstance(patient_uuid, str) or not patient_uuid.strip():
            raise ValueError(
                "Patient UUID is required."
            )

        return self._request(
            "GET",
            f"patient/{quote(patient_uuid.strip(), safe='')}",
            params={
                "v": "full",
            },
        )

    def create_patient(
        self,
        patient_payload: dict,
    ) -> Any:
        """
        Create a patient using an OpenMRS-compatible payload.

        This method should only be used after verifying the
        target Bahmni instance's patient payload requirements.
        """

        if not isinstance(patient_payload, dict):
            raise ValueError(
                "Patient payload must be a dictionary."
            )

        if not patient_payload:
            raise ValueError(
                "Patient payload cannot be empty."
            )

        return self._request(
            "POST",
            "patient",
            payload=patient_payload,
        )

    def get_patient_encounters(
        self,
        patient_uuid: str,
    ) -> Any:
        """Retrieve encounters belonging to a patient."""

        if not isinstance(patient_uuid, str) or not patient_uuid.strip():
            raise ValueError(
                "Patient UUID is required."
            )

        return self._request(
            "GET",
            "encounter",
            params={
                "patient": patient_uuid.strip(),
                "v": "default",
            },
        )

    def generate_identifier(self, prefix: str) -> str:
        """
        Ask Bahmni's own ID generator for a new identifier matching the
        given prefix (e.g. "GAN" for Ganiyari), instead of inventing one
        locally — this is what keeps kiosk-registered patients in the same
        numbering sequence as patients registered directly at Ganiyari, and
        out of any other branch's sequence.

        Calls the same endpoint Bahmni's own registration UI uses
        (`bahmnicore/generateIdentifier?prefix=<PREFIX>`). Verify this path
        against the actual Ganiyari Bahmni server before relying on it.
        """
        if not isinstance(prefix, str) or not prefix.strip():
            raise ValueError("Identifier prefix is required.")

        result = self._request(
            "GET",
            "bahmnicore/generateIdentifier",
            params={"prefix": prefix.strip()},
        )

        if not isinstance(result, dict) or not result.get("identifier"):
            raise BahmniConnectionError(
                "Bahmni did not return a generated identifier."
            )

        return str(result["identifier"]).strip()

    def create_visit(self, visit_payload: dict) -> Any:
        """Create a visit using an OpenMRS REST v1 payload."""
        if not isinstance(visit_payload, dict) or not visit_payload:
            raise ValueError("Visit payload must be a non-empty dictionary.")
        return self._request("POST", "visit", payload=visit_payload)

    def create_encounter(self, encounter_payload: dict) -> Any:
        """Create an encounter with observations (vitals/symptoms) in OpenMRS."""
        if not isinstance(encounter_payload, dict) or not encounter_payload:
            raise ValueError("Encounter payload must be a non-empty dictionary.")
        return self._request("POST", "encounter", payload=encounter_payload)

    def logout(self) -> None:
        """End the local authenticated session."""

        self._reset_session()