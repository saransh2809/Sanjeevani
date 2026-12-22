# KiosksConnect – Bahmni EMR Integration Guide

## 1. Introduction

KiosksConnect is designed to support the integration of healthcare kiosks with Bahmni Open-Source EMR.

The purpose of this integration is to make patient and visit information collected through the kiosk available to healthcare professionals through an Electronic Medical Record (EMR) system.

Bahmni is the intended external EMR platform.

This document explains the current integration architecture, existing backend components, configuration, and remaining development work.

## 2. Integration Architecture

The intended data flow is:

```text
        Patient / Healthcare Staff
                   |
                   v
           KiosksConnect UI
          (React + TypeScript)
                   |
                   v
             FastAPI Backend
                   |
          +--------+--------+
          |                 |
          v                 v
     SQLite Database    EMR Adapter
                            |
                            v
                    Payload Preparation
                            |
                            v
                    Synchronization Queue
                            |
                            v
                     Bahmni EMR
```

**Important:** The diagram represents the intended integration architecture. Actual external communication with Bahmni must be configured and verified separately.

## 3. Existing Integration Components

The backend documentation identifies the following components:

### `backend/emr_adapter.py`

Responsible for the EMR adapter layer.

Its intended responsibilities include:

- Preparing application data for EMR integration.
- Mapping internal patient and visit information.
- Supporting integration payload generation.

### `backend/emr_routes.py`

Provides API routes related to EMR integration.

These include status, capabilities, payload preview, and synchronization queue operations.

### `backend/emr_sync.py`

Supports the synchronization workflow and queue-related operations.

Developers should inspect the current implementation before extending or replacing its behaviour.

### `backend/main.py`

Initializes the FastAPI application and connects the backend routes.

The exact responsibilities and imports should be verified against the current source code.

## 4. Integration API Endpoints

The backend exposes the following documented integration endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/emr/status` | Integration status |
| GET | `/api/emr/capabilities` | Available integration capabilities |
| POST | `/api/emr/preview` | Preview integration payload |
| POST | `/api/emr/queue` | Add an item to the queue |
| GET | `/api/emr/queue` | Retrieve queue items |
| GET | `/api/emr/queue/summary` | Retrieve queue summary |
| POST | `/api/emr/queue/{id}/process` | Process a queue item |
| POST | `/api/emr/queue/{id}/fail` | Mark an item as failed |
| POST | `/api/emr/queue/{id}/retry` | Retry an eligible item |

Refer to FastAPI Swagger documentation for the exact request and response schemas.

## 5. Environment Configuration

The integration is designed to use environment variables for connection settings.

Example configuration:

```env
BAHMNI_BASE_URL=http://localhost:8080
BAHMNI_USERNAME=
BAHMNI_PASSWORD=
BAHMNI_ENABLED=false
```

These values are examples for local development.

Before attempting an external connection:

1. Confirm that a Bahmni instance is available.
2. Obtain the correct instance URL.
3. Configure the required authentication details.
4. Verify the supported Bahmni API endpoints.
5. Confirm that the configured account has the necessary permissions.
6. Test the connection using non-production data.

Never commit actual usernames, passwords, access tokens, or other secrets.

## 6. Patient Data Mapping

KiosksConnect maintains its own patient records.

The integration layer needs to map these records to the patient representation supported by the target Bahmni installation.

Potential mapping fields include:

| KiosksConnect information | Integration consideration |
|---|---|
| Patient ID | External patient identifier mapping |
| Name | Patient name |
| Age | Demographic information |
| Gender | Bahmni-supported gender representation |
| Mobile | Contact information |
| Village | Address/location information |

The final mapping must follow the actual Bahmni API contract and the configuration of the target installation.

Do not assume that a locally generated patient ID is automatically a valid Bahmni patient identifier.

## 7. Visit and Clinical Data Mapping

KiosksConnect supports visit-related information and clinical observations.

Potential integration fields include:

- Symptoms
- Temperature
- Blood pressure
- Pulse
- SpO₂
- Weight

These values must be mapped to the appropriate Bahmni concepts, encounter types, observation formats, and units.

Before implementing this mapping, verify the concept definitions and API requirements in the target Bahmni instance.

## 8. Synchronization Queue

The queue is intended to manage records waiting for integration processing.

Its workflow includes:

1. Adding an integration item.
2. Retrieving queued items.
3. Processing an eligible item.
4. Recording a failure when processing fails.
5. Retrying an eligible failed item.

The application may expose local queue states such as pending, processing, failed, or completed. Verify the actual status names against the backend implementation.

**Important distinction:**

- A record saved in SQLite is locally stored.
- A record added to the queue is awaiting integration processing.
- A record processed locally is not necessarily stored in Bahmni.
- External synchronization should only be marked successful after the Bahmni system confirms the operation.

## 9. Current Integration Status

The project contains an EMR integration layer, API endpoints, payload preview functionality, and a local synchronization queue.

However, a fully verified live Bahmni connection and successful external patient/visit synchronization have not yet been established.

The following items remain to be verified or completed:

- [ ] Confirm the target Bahmni instance and API version.
- [ ] Configure authentication.
- [ ] Verify connectivity from FastAPI to Bahmni.
- [ ] Implement or verify patient creation and lookup against Bahmni.
- [ ] Implement or verify visit and clinical observation mapping.
- [ ] Implement external synchronization requests.
- [ ] Handle authentication failures and API errors.
- [ ] Add retry and duplicate-prevention safeguards.
- [ ] Confirm successful synchronization using Bahmni responses.
- [ ] Test the complete workflow using fictional data.

## 10. Recommended Development Approach

Developers continuing this integration should work in the following order:

**Phase 1 – Connection**

- Set up a test Bahmni instance.
- Verify network connectivity.
- Confirm authentication.
- Identify supported API endpoints.

**Phase 2 – Patient Integration**

- Map patient demographics.
- Implement patient lookup.
- Implement patient creation where required.
- Store the relationship between local and external patient identifiers.

**Phase 3 – Visit Integration**

- Map visits and clinical observations.
- Validate units and concept identifiers.
- Test encounter creation against the target instance.

**Phase 4 – Reliable Synchronization**

- Connect queue processing to actual external API requests.
- Handle errors and timeouts.
- Prevent duplicate submissions.
- Record external identifiers and confirmation responses.
- Implement safe retry behaviour.

**Phase 5 – End-to-End Testing**

- Register a fictional patient.
- Create a visit.
- Submit the integration request.
- Verify the patient and visit in Bahmni.
- Confirm that the local synchronization status reflects the actual result.

## 11. Security and Privacy

Healthcare information must be handled carefully.

- Use fictional patient information during development.
- Never upload real patient records to public repositories.
- Store credentials in environment variables or an appropriate secrets manager.
- Do not expose credentials in frontend code.
- Avoid logging sensitive patient information.
- Use HTTPS and appropriate access controls in deployed environments.
- Follow applicable healthcare data protection requirements.

## 12. Useful Resources

- Bahmni official website: https://www.bahmni.org/
- Bahmni documentation: https://bahmni.atlassian.net/wiki/
- KiosksConnect API documentation: `http://127.0.0.1:8000/docs`

---

**Project:** KiosksConnect  
**Integration Target:** Bahmni Open-Source EMR  
**Integration Type:** REST API-based integration  
**Current Stage:** Integration development and verification