# KiosksConnect – API Reference

This document describes the backend REST API used by KiosksConnect.

The backend is built using Python and FastAPI. The frontend communicates with it through HTTP requests using JSON.

> **Important:** This is a developer-facing endpoint overview. For the exact request schemas, required fields, response models, and validation rules, use the running FastAPI Swagger documentation.

---

## 1. Base URL

Local development backend:

```text
http://127.0.0.1:8000
```

Interactive API documentation:

```text
http://127.0.0.1:8000/docs
```

---

## 2. Patient APIs

These endpoints support patient registration and lookup.

### Register a Patient

**Endpoint:**

```http
POST /api/patients
```

**Purpose:**

Creates a new patient record in the local application database.

**Example request:**

```json
{
  "name": "Demo Patient",
  "age": 30,
  "gender": "other",
  "mobile": "9000000001",
  "village": "Demo Village"
}
```

**Expected behaviour:**

- Receives patient information.
- Validates the submitted data.
- Creates a patient record.
- Returns the created patient information, including the generated patient ID.

Use fictional information when testing.

### Look Up a Patient

**Endpoint:**

```http
GET /api/patients/lookup
```

**Purpose:**

Finds an existing patient using the supported lookup information, such as a mobile number.

**Expected behaviour:**

- Receives lookup information.
- Searches the local patient database.
- Returns the matching patient if found.

Check Swagger for the exact query parameter name and response format.

---

## 3. Visit APIs

These endpoints manage patient visits.

### Create a Visit

**Endpoint:**

```http
POST /api/visits
```

**Purpose:**

Creates a visit associated with a patient.

Visit information may include clinical observations such as:

- Symptoms
- Temperature
- Blood pressure
- Pulse
- Oxygen saturation (SpO₂)
- Weight

The exact accepted fields are defined by the backend request model.

### Get Patient Visit History

**Endpoint:**

```http
GET /api/visits/patient/{patient_id}
```

**Purpose:**

Retrieves visits associated with a particular patient.

**Path parameter:**

| Parameter | Description |
|---|---|
| `patient_id` | Unique patient identifier |

### Update Visit Status

**Endpoint:**

```http
PATCH /api/visits/{visit_id}/status
```

**Purpose:**

Updates the status of an existing visit.

**Path parameter:**

| Parameter | Description |
|---|---|
| `visit_id` | Unique visit identifier |

Refer to Swagger for supported status values and request body structure.

---

## 4. EMR Integration APIs

These endpoints support the application's integration layer for Bahmni Open-Source EMR.

### Get EMR Integration Status

**Endpoint:**

```http
GET /api/emr/status
```

**Purpose:**

Returns information about the current EMR integration status.

This endpoint helps the frontend display integration monitoring information.

### Get EMR Capabilities

**Endpoint:**

```http
GET /api/emr/capabilities
```

**Purpose:**

Provides information about the integration capabilities exposed by the backend.

### Preview EMR Payload

**Endpoint:**

```http
POST /api/emr/preview
```

**Purpose:**

Prepares or previews the data intended for EMR integration.

This allows developers to inspect the integration payload without assuming that it has been transmitted to Bahmni.

---

## 5. EMR Synchronization Queue APIs

The synchronization queue manages records waiting for integration processing.

### Add an Item to the Queue

**Endpoint:**

```http
POST /api/emr/queue
```

**Purpose:**

Adds an integration item to the local synchronization queue.

### Get Queue Items

**Endpoint:**

```http
GET /api/emr/queue
```

**Purpose:**

Retrieves queued integration items.

### Get Queue Summary

**Endpoint:**

```http
GET /api/emr/queue/summary
```

**Purpose:**

Returns a summary of synchronization queue information.

### Process a Queue Item

**Endpoint:**

```http
POST /api/emr/queue/{id}/process
```

**Purpose:**

Initiates the backend's processing workflow for a queue item.

**Important:** Local processing does not automatically mean that Bahmni has received or saved the record.

### Mark a Queue Item as Failed

**Endpoint:**

```http
POST /api/emr/queue/{id}/fail
```

**Purpose:**

Handles a queue item that has encountered a processing failure.

### Retry a Queue Item

**Endpoint:**

```http
POST /api/emr/queue/{id}/retry
```

**Purpose:**

Requests another processing attempt for a failed or eligible queue item.

---

## 6. Endpoint Summary

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/patients` | Register patient |
| GET | `/api/patients/lookup` | Find patient |
| POST | `/api/visits` | Create visit |
| GET | `/api/visits/patient/{patient_id}` | Get visit history |
| PATCH | `/api/visits/{visit_id}/status` | Update visit status |
| GET | `/api/emr/status` | Check EMR status |
| GET | `/api/emr/capabilities` | Get integration capabilities |
| POST | `/api/emr/preview` | Preview EMR payload |
| POST | `/api/emr/queue` | Add queue item |
| GET | `/api/emr/queue` | Get queue items |
| GET | `/api/emr/queue/summary` | Get queue summary |
| POST | `/api/emr/queue/{id}/process` | Process queue item |
| POST | `/api/emr/queue/{id}/fail` | Mark item as failed |
| POST | `/api/emr/queue/{id}/retry` | Retry queue item |

---

## 7. Testing the APIs

Start the FastAPI backend and open:

```text
http://127.0.0.1:8000/docs
```

Swagger UI allows developers to:

1. Explore available endpoints.
2. View request and response schemas.
3. Submit test requests.
4. Inspect HTTP status codes.
5. Identify validation or backend errors.

Use fictional patient records during testing.

---

## 8. Important Integration Notes

KiosksConnect currently maintains its own local patient and visit records.

The EMR integration layer is intended to support communication with Bahmni.

Keep these operations separate:

- Local database storage
- EMR payload generation
- Local synchronization queue processing
- Actual external Bahmni synchronization

A successful API response from the local backend must not be treated as confirmation of external EMR synchronization.

Actual synchronization should only be reported as successful after the external Bahmni system confirms the operation.

---

## 9. Related Documentation

- `README.md` – Project overview and setup.
- `CONTRIBUTING.md` – Development and collaboration guidelines.
- `docs/ARCHITECTURE.md` – System architecture and component responsibilities.

**Backend technology:** FastAPI  
**Communication:** REST API / JSON  
**Local database:** SQLite  
**Integration target:** Bahmni Open-Source EMR