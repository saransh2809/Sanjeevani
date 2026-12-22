import os
import json
import base64
import http.cookiejar

from urllib.request import Request, build_opener, HTTPCookieProcessor
from urllib.parse import urlencode, quote
from urllib.error import HTTPError, URLError


class BahmniConnectionError(Exception):
    """Raised when communication with Bahmni fails."""


class BahmniClient:
    """
    Connector for Bahmni's OpenMRS REST API.

    Credentials are loaded from environment variables.
    Authentication uses Basic Auth to establish a session.
    Subsequent requests use the JSESSIONID cookie.
    """

    def __init__(self):
        self.base_url = os.getenv(
            "BAHMNI_BASE_URL", ""
        ).rstrip("/")

        self.username = os.getenv("BAHMNI_USERNAME", "")
        self.password = os.getenv("BAHMNI_PASSWORD", "")

        self.api_path = os.getenv(
            "BAHMNI_API_PATH",
            "/openmrs/ws/rest/v1"
        ).strip("/")

        self.timeout = int(os.getenv("BAHMNI_TIMEOUT", "15"))

        self.session_id = None
        self.authenticated = False

        self.cookie_jar = http.cookiejar.CookieJar()

        self.opener = build_opener(
            HTTPCookieProcessor(self.cookie_jar)
        )

    @property
    def is_configured(self):
        return bool(
            self.base_url
            and self.username
            and self.password
        )

    @property
    def api_url(self):
        return f"{self.base_url}/{self.api_path}"

    def _check_configuration(self):
        if not self.base_url:
            raise BahmniConnectionError(
                "Bahmni server URL is not configured."
            )

        if not self.username or not self.password:
            raise BahmniConnectionError(
                "Bahmni credentials are not configured."
            )

    def _handle_http_error(self, error):
        if error.code == 401:
            message = "Bahmni authentication failed."
        elif error.code == 403:
            message = "Bahmni access is forbidden."
        elif error.code == 404:
            message = "Bahmni API endpoint was not found."
        elif error.code == 409:
            message = "Bahmni reported a conflicting record."
        else:
            message = f"Bahmni returned HTTP {error.code}."

        raise BahmniConnectionError(message) from None

    def _authenticate(self):
        """Establish an authenticated OpenMRS session."""

        self._check_configuration()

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
                timeout=self.timeout
            ) as response:
                result = json.loads(
                    response.read().decode("utf-8")
                )

                if not result.get("authenticated"):
                    raise BahmniConnectionError(
                        "Bahmni did not authenticate the session."
                    )

                self.session_id = result.get("sessionId")
                self.authenticated = True

                return result

        except HTTPError as error:
            self._handle_http_error(error)

        except URLError:
            raise BahmniConnectionError(
                "Unable to reach the Bahmni server."
            ) from None

        except TimeoutError:
            raise BahmniConnectionError(
                "Bahmni connection timed out."
            ) from None

        except json.JSONDecodeError:
            raise BahmniConnectionError(
                "Bahmni returned an invalid session response."
            ) from None

    def _request(
        self,
        method,
        endpoint,
        params=None,
        payload=None
    ):
        """Send an authenticated request to OpenMRS."""

        self._check_configuration()

        if not self.authenticated:
            self._authenticate()

        url = f"{self.api_url}/{endpoint.lstrip('/')}"

        if params:
            url += "?" + urlencode(params)

        headers = {
            "Accept": "application/json",
        }

        if self.session_id:
            headers["Cookie"] = (
                f"JSESSIONID={self.session_id}"
            )

        body = None

        if payload is not None:
            headers["Content-Type"] = "application/json"
            body = json.dumps(payload).encode("utf-8")

        request = Request(
            url=url,
            data=body,
            headers=headers,
            method=method.upper(),
        )

        try:
            with self.opener.open(
                request,
                timeout=self.timeout
            ) as response:
                response_body = response.read().decode("utf-8")

                if not response_body:
                    return {}

                return json.loads(response_body)

        except HTTPError as error:
            self._handle_http_error(error)

        except URLError:
            raise BahmniConnectionError(
                "Unable to reach the Bahmni server."
            ) from None

        except TimeoutError:
            raise BahmniConnectionError(
                "Bahmni connection timed out."
            ) from None

        except json.JSONDecodeError:
            raise BahmniConnectionError(
                "Bahmni returned an invalid JSON response."
            ) from None

    def check_connection(self):
        """Check Bahmni connectivity and authentication."""

        result = self._request("GET", "session")

        return {
            "connected": bool(result.get("authenticated")),
            "service": "Bahmni OpenMRS",
            "authenticated": result.get("authenticated", False),
        }

    def search_patients(self, query):
        """Search existing Bahmni patients."""

        if not query or not query.strip():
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

    def get_patient(self, patient_uuid):
        """Retrieve a Bahmni patient by UUID."""

        if not patient_uuid:
            raise ValueError("Patient UUID is required.")

        return self._request(
            "GET",
            f"patient/{quote(patient_uuid, safe='')}",
            params={"v": "full"},
        )

    def create_patient(self, patient_payload):
        """Create a patient using an OpenMRS-compatible payload."""

        if not isinstance(patient_payload, dict):
            raise ValueError(
                "Patient payload must be a dictionary."
            )

        return self._request(
            "POST",
            "patient",
            payload=patient_payload,
        )

    def get_patient_encounters(self, patient_uuid):
        """Retrieve encounters belonging to a patient."""

        if not patient_uuid:
            raise ValueError("Patient UUID is required.")

        return self._request(
            "GET",
            "encounter",
            params={
                "patient": patient_uuid,
                "v": "default",
            },
        )