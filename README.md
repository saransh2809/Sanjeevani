# KiosksConnect
### Connecting Community Healthcare Kiosks with Digital Health Records

KiosksConnect is a healthcare technology project designed to simplify patient registration, information collection, and healthcare record management in community and rural healthcare settings.

The project aims to connect healthcare kiosks with **Bahmni Open-Source Electronic Medical Records (EMR)** through a structured frontend, backend, and synchronization architecture.

It provides a patient-facing kiosk interface, a staff dashboard, local patient and visit management, and an EMR integration foundation.

---

## Overview

In many community healthcare settings, patient information is collected and maintained through disconnected systems or manual processes.

KiosksConnect explores how digital healthcare kiosks can make this process more organized by connecting patient-facing interfaces with a centralized backend and an Electronic Medical Record system.

The application currently supports local patient registration, patient lookup, visit management, and EMR synchronization queue management.

**Primary integration target:** Bahmni Open-Source EMR.

---

## Key Features

### 1. Patient Kiosk Interface
- Patient registration interface.
- Existing patient lookup.
- Basic patient information collection.
- Accessible interface for community healthcare environments.
- Hindi and English interface support.

### 2. Patient Management
- Register new patients.
- Generate unique patient identifiers.
- Store patient information locally.
- Search existing patients using mobile numbers.

### 3. Staff Dashboard
- Search and review patient records.
- View patient information.
- Create patient visits.
- Review previous visits.
- Record basic clinical observations.
- Update visit status.

### 4. Visit Management

The application supports structured collection of basic visit information, including:

- Reported symptoms.
- Temperature.
- Systolic blood pressure.
- Diastolic blood pressure.
- Pulse.
- Oxygen saturation (SpO₂).
- Weight.
- Visit status.
- Visit date and time.

These features support information collection and healthcare record management. The application does not independently provide a medical diagnosis.

### 5. EMR Integration Foundation

KiosksConnect includes an integration layer designed for future communication with Bahmni.

Current capabilities include:

- EMR configuration management.
- Patient data mapping.
- Visit data mapping.
- EMR payload preview.
- Integration status endpoints.
- Local synchronization queue.
- Queue status management.
- Retry handling for failed queue records.

**Important:** The integration foundation is implemented, but a successful live connection and data synchronization with a Bahmni server have not yet been verified.

---

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React |
| Language | TypeScript |
| Build Tool | Vite |
| Styling | CSS / Tailwind CSS |
| Backend | Python |
| Backend Framework | FastAPI |
| Database | SQLite |
| API Communication | REST API / JSON |
| EMR Integration Target | Bahmni |
| Development Environment | Visual Studio Code |
| Version Control | Git / GitHub |

---

## System Architecture

```text
             PATIENT / HEALTHCARE STAFF
                         |
                         v
              REACT + TYPESCRIPT
                  FRONTEND
                         |
                         v
                  FASTAPI
                   BACKEND
                         |
             +-----------+-----------+
             |                       |
             v                       v
       PATIENT APIs              VISIT APIs
             |                       |
             +-----------+-----------+
                         |
                         v
                   SQLITE DB
                         |
                         v
                 EMR ADAPTER
                         |
                         v
               SYNC QUEUE MANAGER
                         |
                         v
               BAHMNI INTEGRATION
                  (PENDING LIVE
                  VERIFICATION)
```

### Architecture Explanation

**Frontend:** Provides the patient kiosk, staff dashboard, patient forms, and EMR monitoring interface.

**Backend:** Handles patient registration, lookup, visit creation, database operations, and EMR-related endpoints.

**Database:** SQLite provides local storage for patient, visit, and synchronization records.

**EMR Adapter:** Prepares application records in structured formats intended for external EMR integration.

**Synchronization Queue:** Organizes records awaiting synchronization and tracks their local processing status.

---

## Project Structure

```text
KiosksConnect/
│
├── backend/
│   ├── main.py
│   ├── emr_adapter.py
│   ├── emr_routes.py
│   ├── emr_sync.py
│   └── requirements.txt
│
├── src/
│   ├── api/
│   ├── components/
│   │   ├── ClinicalShell.tsx
│   │   ├── StaffDashboard.tsx
│   │   ├── NewPatient.tsx
│   │   ├── EMRStatus.tsx
│   │   └── EMRQueue.tsx
│   │
│   ├── hooks/
│   ├── i18n/
│   ├── styles/
│   ├── App.tsx
│   └── main.tsx
│
├── docs/
│
├── .env.example
├── .gitignore
├── package.json
├── index.html
├── tsconfig.json
├── vite.config.ts
└── README.md
```

*Note: This is the documented core structure. Additional files and components may exist in the repository.*

---

## Getting Started

Follow these instructions to run the project locally.

### Prerequisites

Install the following:

- Node.js and npm.
- Python 3.10 or later.
- Git.
- Visual Studio Code (recommended).

### 1. Clone the Repository

```bash
git clone <REPOSITORY_URL>
```

```bash
cd KiosksConnect
```

### 2. Start the Backend

Open a terminal:

```bash
cd backend
```

Create a virtual environment:

**Windows:**

```bash
python -m venv .venv
```

Activate it:

```bash
.venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Start the FastAPI server:

```bash
uvicorn main:app --reload --port 8000
```

Backend address:

```text
http://127.0.0.1:8000
```

Interactive API documentation:

```text
http://127.0.0.1:8000/docs
```

### 3. Start the Frontend

Open a second terminal in the project root:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open the local Vite URL displayed in your terminal, normally:

```text
http://localhost:5173
```

Keep both frontend and backend terminals running while developing.

---

## Backend API Overview

The backend exposes REST API endpoints.

### Patient APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/patients` | Register a patient |
| GET | `/api/patients/lookup` | Search patient by mobile number |

### Visit APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/visits` | Create a visit |
| GET | `/api/visits/patient/{patient_id}` | Retrieve patient visit history |
| PATCH | `/api/visits/{visit_id}/status` | Update visit status |

### EMR APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/emr/status` | Check integration status |
| GET | `/api/emr/capabilities` | View integration capabilities |
| POST | `/api/emr/preview` | Preview mapped EMR payload |
| POST | `/api/emr/queue` | Add a record to the queue |
| GET | `/api/emr/queue` | Retrieve queue records |
| GET | `/api/emr/queue/summary` | Retrieve queue summary |
| POST | `/api/emr/queue/{id}/process` | Move a record to processing |
| POST | `/api/emr/queue/{id}/fail` | Mark a record as failed |
| POST | `/api/emr/queue/{id}/retry` | Retry a failed record |

---

## Current Development Status

| Module | Status |
|---|---|
| React Frontend | Implemented |
| Patient Registration | Implemented |
| Patient Lookup | Implemented |
| Staff Dashboard | Implemented |
| Visit Management | Implemented |
| SQLite Database | Implemented |
| FastAPI Backend | Implemented |
| EMR Adapter | Foundation implemented |
| EMR Payload Preview | Implemented |
| Local Synchronization Queue | Implemented |
| EMR Monitoring Interface | Implemented |
| Hindi / English Interface | Implemented |
| Live Bahmni Connection | Pending verification |
| External EMR Synchronization | Pending implementation and verification |

---

## Development Roadmap

The following improvements are planned:

1. Establish a working connection with a Bahmni test instance.
2. Verify Bahmni authentication and supported APIs.
3. Implement actual patient synchronization.
4. Implement visit synchronization.
5. Improve duplicate patient detection.
6. Add robust error handling and synchronization logs.
7. Implement secure staff authentication.
8. Introduce role-based access control.
9. Improve offline-first functionality.
10. Add automated backend and frontend tests.
11. Improve accessibility and multilingual support.
12. Perform integration and security testing.

---

## Development Guidelines

For contributors:

- Understand the existing architecture before modifying code.
- Keep frontend and backend responsibilities separate.
- Reuse existing components wherever possible.
- Do not hardcode credentials or API keys.
- Test backend endpoints after modifying API logic.
- Test frontend-backend communication after integration changes.
- Document new API endpoints.
- Do not claim live EMR synchronization without successful verification.
- Use synthetic patient information for development and testing.

---

## Privacy and Security

Healthcare information is sensitive.

This project is currently a development prototype and should not be treated as a production-ready clinical information system.

Development should follow these principles:

- Never commit passwords, tokens, or API credentials.
- Avoid uploading real patient information.
- Use synthetic data for development.
- Implement appropriate authentication and authorization before production use.
- Protect patient information and database files.
- Validate all incoming API requests.

---

## Project Vision

KiosksConnect aims to provide a structured bridge between community healthcare kiosks and digital healthcare record systems.

By combining accessible patient interfaces, organized backend services, and an extensible EMR integration layer, the project explores how digital infrastructure can support more connected community healthcare.

---

**Project:** KiosksConnect  
**Integration Target:** Bahmni Open-Source EMR  
**Frontend:** React + TypeScript  
**Backend:** Python + FastAPI  
**Database:** SQLite  

*Built as a healthcare technology and EMR integration prototype.*