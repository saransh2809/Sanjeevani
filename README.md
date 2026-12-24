# KiosksConnect
### Connecting Community Healthcare Kiosks with Bahmni Open-Source EMR

KiosksConnect is a healthcare technology prototype designed to simplify patient registration, patient information collection, visit management and integration with electronic medical records in community and rural healthcare settings.

The project aims to provide an accessible patient-facing kiosk and a staff dashboard, supported by a local backend and an extensible integration layer for Bahmni Open-Source EMR.

**Repository:** https://github.com/pushpanjalisahu684-alt/KiosksConnect

---

## 1. Project Overview

KiosksConnect explores how digital healthcare kiosks can support more organized patient information collection and reduce repetitive manual registration work.

The application currently includes:

- Patient kiosk interface.
- New patient registration.
- Existing patient lookup.
- Staff dashboard.
- Patient visit management.
- Local SQLite database.
- EMR integration monitoring.
- Patient and visit data mapping.
- Local EMR synchronization queue.
- Hindi and English interface support.
- Accessibility and theme controls.

This is a development prototype, not a production-ready hospital information system.

## 2. Technology Stack

| Component | Technology |
|---|---|
| Frontend | React |
| Programming Language | TypeScript |
| Build Tool | Vite |
| Backend | Python |
| Backend Framework | FastAPI |
| Database | SQLite |
| API Communication | REST / JSON |
| EMR Integration Target | Bahmni |
| Version Control | Git and GitHub |

## 3. System Architecture

```text
Patient / Healthcare Staff
          |
          v
React + TypeScript Frontend
          |
          v
FastAPI Backend
          |
          v
SQLite Database
          |
          v
EMR Adapter
          |
          v
Synchronization Queue
          |
          v
Future Bahmni EMR Connection
```

### Main modules

**Frontend**
- `src/App.tsx` — application navigation and main layout.
- `src/components/ClinicalShell.tsx` — patient kiosk workflow.
- `src/components/KioskHome.tsx` — kiosk home screen.
- `src/components/NewPatient.tsx` — patient registration.
- `src/components/StaffDashboard.tsx` — staff operations.
- `src/components/EMRIntegrationCentre.tsx` — EMR monitoring.
- `src/components/EMRQueue.tsx` — synchronization queue interface.
- `src/styles/` — application styling.

**Backend**
- `backend/main.py` — FastAPI application and core API routes.
- `backend/bahmni_client.py` — Bahmni communication client.
- `backend/emr_adapter.py` — patient and visit data mapping.
- `backend/emr_routes.py` — EMR integration endpoints.
- `backend/emr_sync.py` — synchronization queue and audit operations.
- `backend/sanjeevani.db` — local SQLite database, if present.

## 4. Current Features

| Feature | Status |
|---|---|
| Patient kiosk interface | Implemented |
| Patient registration | Implemented |
| Existing patient lookup | Implemented |
| Staff dashboard | Implemented |
| Visit management | Implemented |
| Local SQLite storage | Implemented |
| FastAPI backend | Implemented |
| Patient and visit mapping | Foundation implemented |
| EMR payload preview | Implemented |
| Local synchronization queue | Implemented |
| EMR monitoring interface | Implemented |
| Hindi / English interface | Implemented |
| Live Bahmni connection | Pending verification |
| External EMR synchronization | Pending implementation and verification |

## 5. Getting Started

### Prerequisites

Install:

- Git
- Python 3.10 or later
- Node.js and npm
- Visual Studio Code (recommended)

### Step 1: Clone the repository

```bash
git clone https://github.com/pushpanjalisahu684-alt/KiosksConnect.git
cd KiosksConnect
```

### Step 2: Set up the backend

Create a virtual environment:

```bash
python -m venv .venv
```

Activate it on Windows:

```powershell
.venv\Scripts\Activate.ps1
```

Activate it on macOS/Linux:

```bash
source .venv/bin/activate
```

Install backend dependencies:

```bash
pip install -r backend/requirements.txt
```

Start the backend from the project root:

```bash
python -m uvicorn backend.main:app --reload --port 8000
```

Backend:

```text
http://127.0.0.1:8000
```

API documentation:

```text
http://127.0.0.1:8000/docs
```

### Step 3: Set up the frontend

Open a second terminal in the project root:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open the local Vite address displayed in the terminal.

Keep both backend and frontend servers running.

## 6. Environment Configuration

The repository contains `.env.example`.

Review it before configuring the Bahmni connection.

Example:

```env
BAHMNI_BASE_URL=http://localhost:8080
BAHMNI_USERNAME=
BAHMNI_PASSWORD=
BAHMNI_ENABLED=false
```

Important:

- Do not commit `.env`.
- Never commit passwords, API keys or access tokens.
- Keep `BAHMNI_ENABLED=false` until a suitable test instance and valid configuration are available.
- Do not use real patient information for development.

## 7. Important API Endpoints

### Patient APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/patients` | Register a patient |
| GET | `/api/patients/lookup` | Look up a patient |

### Visit APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/visits` | Create a visit |
| GET | `/api/visits/patient/{patient_id}` | Retrieve visit history |
| PATCH | `/api/visits/{visit_id}/status` | Update visit status |

### EMR APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/emr/status` | Check integration status |
| GET | `/api/emr/capabilities` | View integration capabilities |
| GET | `/api/emr/queue` | View queued records |
| GET | `/api/emr/queue/summary` | View queue summary |
| POST | `/api/emr/process` | Process eligible queue records |
| POST | `/api/emr/retry` | Retry eligible failed records |

Refer to the running FastAPI documentation at `/docs` for the actual request and response schemas.

## 8. Current Integration Limitations

The current implementation provides an integration foundation, not a verified production connection to Bahmni.

Before enabling live synchronization, contributors must:

1. Obtain access to a Bahmni test instance.
2. Verify authentication.
3. Confirm supported Bahmni APIs and data formats.
4. Validate patient and visit mappings.
5. Implement and verify external synchronization.
6. Handle duplicate records and network failures.
7. Test synchronization and audit logging.
8. Review security and privacy requirements.

Do not mark external synchronization as complete until it has been successfully tested against a real test instance.

## 9. Development Roadmap

### Priority 1 — Stabilization
- Review the existing frontend and backend.
- Resolve remaining integration issues.
- Validate registration and patient lookup.
- Verify visit creation and history.
- Improve error handling.
- Add automated tests.

### Priority 2 — Bahmni Integration
- Set up a Bahmni test environment.
- Verify API authentication.
- Validate patient mapping.
- Implement patient synchronization.
- Implement visit synchronization.
- Improve retry and audit mechanisms.

### Priority 3 — Security and Accessibility
- Implement staff authentication.
- Introduce role-based access control.
- Improve privacy protections.
- Review accessibility.
- Improve multilingual support.

### Priority 4 — Reliability
- Add automated frontend and backend tests.
- Test offline and network failure scenarios.
- Improve duplicate patient detection.
- Document deployment and recovery procedures.

## 10. Privacy and Safety

Healthcare information is sensitive.

Development guidelines:

- Use synthetic patient records.
- Never upload real patient records to public repositories.
- Never commit credentials.
- Validate incoming API requests.
- Protect local database files.
- Implement appropriate authentication and authorization before production use.

KiosksConnect is intended for healthcare information collection and integration research. It does not independently diagnose patients or replace healthcare professionals.

## 11. Contributing

New contributors should read [CONTRIBUTING.md](CONTRIBUTING.md) before making changes.

Please understand the existing architecture, preserve working functionality and document significant changes.

---

**Project:** KiosksConnect  
**Integration Target:** Bahmni Open-Source EMR  
**Frontend:** React + TypeScript  
**Backend:** Python + FastAPI  
**Database:** SQLite  

*Connecting community healthcare to digital health records.*