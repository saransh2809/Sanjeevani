# KiosksConnect
## Linking Healthcare Kiosks to Bahmni Open-Source EMR

### 1. Project Overview

KiosksConnect is a community healthcare kiosk integration prototype designed to connect rural healthcare service points with digital health record management systems.

The project provides a unified interface for patients and healthcare staff to manage basic patient information and prepare healthcare records for integration with Bahmni Open-Source EMR.

### 2. Objectives

- Improve access to digital healthcare services in rural communities.
- Simplify patient registration and record lookup.
- Support healthcare staff in managing patient visits.
- Develop an integration layer for Bahmni EMR.
- Reduce manual handling of healthcare information.
- Provide multilingual and accessible kiosk interfaces.

### 3. Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js |
| Programming Language | TypeScript |
| Build Tool | Vite |
| Styling | Tailwind CSS |
| Backend | Python FastAPI |
| Database | SQLite |
| EMR Integration | Bahmni / OpenMRS integration architecture |
| Version Control | Git and GitHub |

### 4. System Architecture

The application follows a frontend-backend architecture.

**Patient Interface**
- Patient registration
- Existing patient lookup
- Healthcare information
- Language selection
- Accessibility controls

**Staff Interface**
- Staff dashboard
- Patient record management
- Visit management
- EMR synchronization monitoring

**Backend**
- FastAPI REST API
- Patient and visit management
- SQLite database
- EMR integration routes
- Synchronization queue

**Integration Layer**
- Patient data mapping
- Visit data mapping
- EMR configuration
- Synchronization queue management
- Integration status monitoring

### 5. Major Modules

#### 5.1 Patient Registration
Allows patients to submit basic demographic information through the kiosk interface.

#### 5.2 Patient Lookup
Allows existing patient records to be searched using a registered mobile number.

#### 5.3 Staff Dashboard
Provides healthcare staff with an interface to manage patient records and monitor healthcare activities.

#### 5.4 EMR Integration
Provides an integration foundation for transferring structured patient and visit information into a compatible EMR system.

#### 5.5 Synchronization Queue
Maintains records awaiting synchronization and supports queue monitoring, retry and status management.

#### 5.6 Accessibility
Includes font-size controls, high-contrast mode and browser-based voice assistance.

### 6. Bahmni Integration Workflow

The proposed integration workflow is:

1. Patient information is collected through the kiosk.
2. Information is submitted to the FastAPI backend.
3. Patient information is stored in the local database.
4. The EMR integration layer maps the information into a structured format.
5. The synchronization queue maintains records awaiting transfer.
6. Records can be processed when a compatible Bahmni integration endpoint is configured.
7. Synchronization results can be monitored.

### 7. API Overview

The backend provides the following API groups:

| Endpoint | Purpose |
|---|---|
| `/api/health` | Backend health check |
| `/api/patients` | Patient registration |
| `/api/patients/lookup` | Patient lookup |
| `/api/visits` | Visit management |
| `/api/emr/status` | EMR integration status |
| `/api/emr/capabilities` | Integration capabilities |
| `/api/emr/preview` | Preview mapped EMR data |
| `/api/emr/queue` | View synchronization queue |
| `/api/emr/queue/summary` | Queue statistics |

### 8. Installation and Execution

**Prerequisites**
- Python
- Node.js and npm
- Visual Studio Code

**Backend Setup**

```bash
.venv\Scripts\activate
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload
```

Backend address:

`http://127.0.0.1:8000`

**Frontend Setup**

```bash
npm install
npm run dev
```

Frontend address:

`http://localhost:5173`

**Production Build**

```bash
npm run build
```

### 9. Integration Limitations

The current implementation provides a local EMR integration foundation.

A live Bahmni connection has not yet been verified. Actual synchronization requires:

- A running Bahmni instance.
- Valid authentication credentials.
- Configured API endpoints.
- Verified patient and visit mappings.
- Testing against the target EMR environment.

The local synchronization queue must not be interpreted as confirmation that records have reached a live Bahmni server.

### 10. Future Scope

- Live Bahmni API integration.
- Secure authentication and role-based access.
- Improved patient identity matching.
- Offline-first kiosk functionality.
- Multilingual voice interaction.
- Appointment scheduling integration.
- Integration with additional healthcare information systems.
- Enhanced security and audit logging.

### 11. Conclusion

KiosksConnect demonstrates a modular approach to connecting community healthcare kiosks with digital health record systems.

By combining patient-facing interfaces, staff management tools and an EMR integration foundation, the project aims to support more accessible and organized healthcare information management in rural communities.