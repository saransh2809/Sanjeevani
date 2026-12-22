# KiosksConnect

### Linking Healthcare Kiosks to Bahmni Open-Source EMR

**Connecting Community Healthcare to Digital Health Records.**

## About the Project

KiosksConnect is a healthcare kiosk application designed to simplify patient registration, information collection, and visit management in community and rural healthcare settings.

The project provides a patient-facing kiosk interface and a staff dashboard, with a backend integration foundation designed for future connection to Bahmni Open-Source EMR.

## Key Features

- Patient registration and unique patient identification.
- Existing patient lookup using mobile numbers.
- Patient-friendly kiosk interface.
- Hindi and English language support.
- Staff dashboard for patient and visit management.
- Recording of basic patient vitals and reported symptoms.
- Patient visit history.
- EMR data mapping adapter.
- Local EMR synchronization queue.
- EMR payload preview.
- Queue status management and retry functionality.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript |
| Styling | CSS, Tailwind CSS |
| Build Tool | Vite |
| Backend | Python, FastAPI |
| Database | SQLite |
| API Communication | REST API, JSON |
| Target EMR | Bahmni Open-Source EMR |

## Project Structure

```text
KiosksConnect/
│
├── backend/
│   ├── main.py
│   ├── emr_adapter.py
│   ├── emr_sync.py
│   ├── emr_routes.py
│   └── requirements.txt
│
├── src/
│   ├── components/
│   ├── i18n/
│   ├── hooks/
│   └── api/
│
├── docs/
│   ├── BAHMNI_INTEGRATION.md
│   └── KiosksConnect_Bahmni_Integration.docx
│
├── public/
├── package.json
├── index.html
└── README.md
```

## Installation and Setup

### Prerequisites

- Python 3.10 or later.
- Node.js and npm.
- Visual Studio Code.

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd KiosksConnect
```

### 2. Install Frontend Dependencies

```bash
npm install
```

### 3. Set Up the Python Environment

```bash
python -m venv .venv
```

Activate the environment on Windows:

```bash
.venv\Scripts\activate
```

### 4. Install Backend Dependencies

```bash
pip install -r backend/requirements.txt
```

### 5. Start the Backend

From the project root:

```bash
uvicorn backend.main:app --reload
```

Backend API:

`http://127.0.0.1:8000`

API documentation:

`http://127.0.0.1:8000/docs`

### 6. Start the Frontend

Open another terminal in the project root:

```bash
npm run dev
```

Frontend:

`http://localhost:5173`

## Bahmni EMR Integration

KiosksConnect includes an integration foundation containing:

- Patient data mapping.
- Visit data mapping.
- EMR configuration management.
- Local synchronization queue.
- Payload preview.
- Queue status management.

**Integration Status:** The current implementation provides local EMR integration preparation and queue management. A live Bahmni connection and external record synchronization have not yet been established.

## Documentation

Detailed technical documentation is available in the `docs` folder.

- `BAHMNI_INTEGRATION.md`
- `KiosksConnect_Bahmni_Integration.docx`

## Future Scope

- Live Bahmni API integration.
- Secure patient record synchronization.
- Staff authentication and role-based access.
- Audit logging.
- Improved offline functionality.
- Additional language support.
- Integration testing with a Bahmni environment.

## Important Note

This project is a healthcare software prototype. Patient information and measurements must be reviewed by qualified healthcare personnel. It is not intended to independently diagnose medical conditions.

---

**KiosksConnect**  
*Connecting Community Healthcare to Digital Health Records.*