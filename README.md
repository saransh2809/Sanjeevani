# KiosksConnect

### Connecting Community Healthcare to Digital Health Records

KiosksConnect is a rural healthcare kiosk and EMR integration prototype designed to bridge the gap between community healthcare services and digital health record management systems.

It provides a patient-friendly kiosk interface and a staff dashboard, supported by a FastAPI backend and an integration foundation for Bahmni Open-Source EMR.

---

## Project Overview

The project aims to make basic healthcare information management more accessible, organized and digitally connected, particularly in rural and underserved communities.

### Key Features

**Patient Kiosk**
- New patient registration.
- Existing patient lookup.
- English and Hindi language support.
- Healthcare awareness information.
- Government healthcare scheme information.
- Nearby healthcare information.
- Appointment support interface.

**Staff Dashboard**
- Patient management.
- Patient visit management.
- EMR synchronization monitoring.
- Queue status overview.
- Recent EMR activity.

**Accessibility**
- Adjustable font sizes.
- High-contrast mode.
- Browser-based voice assistance.
- Responsive interface.

**EMR Integration Foundation**
- Patient data mapping.
- Visit data mapping.
- EMR integration status.
- Synchronization queue.
- Retry and queue management.

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React.js |
| Language | TypeScript |
| Build Tool | Vite |
| Styling | Tailwind CSS |
| Backend | Python FastAPI |
| Database | SQLite |
| EMR | Bahmni / OpenMRS integration architecture |
| Version Control | Git and GitHub |

---

## Architecture

```text
              KiosksConnect
                    |
             React + TypeScript
                    |
          ----------------------
          |                    |
      Patient Kiosk       Staff Dashboard
          |                    |
          -------- FastAPI -----
                    |
                  SQLite
                    |
             EMR Adapter
                    |
            Sync Queue
                    |
             Bahmni EMR
```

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
│   ├── components/
│   ├── hooks/
│   ├── i18n/
│   ├── App.tsx
│   ├── App.css
│   └── index.css
│
├── docs/
│   └── BAHMNI_INTEGRATION.md
│
├── public/
├── .env.example
├── .gitignore
├── package.json
├── vite.config.ts
└── README.md
```

---

## Installation and Setup

### Prerequisites

- Python 3.10+
- Node.js
- npm
- Visual Studio Code

### 1. Clone Repository

```bash
git clone https://github.com/pushpanjalisahu684-alt/KiosksConnect.git
cd KiosksConnect
```

### 2. Backend Setup

```bash
python -m venv .venv
```

Activate the virtual environment:

```bash
.venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r backend/requirements.txt
```

Start backend:

```bash
uvicorn backend.main:app --reload
```

Backend runs at:

`http://127.0.0.1:8000`

### 3. Frontend Setup

Open another terminal:

```bash
npm install
npm run dev
```

Frontend runs at:

`http://localhost:5173`

### 4. Production Build

```bash
npm run build
```

---

## Bahmni Integration

KiosksConnect includes a local EMR integration foundation with patient and visit data mapping, integration status monitoring and synchronization queue management.

**Current implementation status:** Live Bahmni connectivity has not yet been verified. A running Bahmni instance, authentication configuration and validated API endpoints are required for actual record synchronization.

See `docs/BAHMNI_INTEGRATION.md` for further details.

---

## Future Scope

- Live Bahmni API integration.
- Secure staff authentication and role management.
- Offline-first kiosk functionality.
- Improved multilingual voice assistance.
- Appointment scheduling integration.
- Enhanced healthcare data security and audit logging.

---

## Project Goal

To support accessible, organized and digitally connected community healthcare through an integrated kiosk-based approach.

**KiosksConnect – Connecting Community Healthcare to Digital Health Records.**