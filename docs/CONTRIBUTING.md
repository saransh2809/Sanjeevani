# Contributing to KiosksConnect

Thank you for contributing to KiosksConnect!

This document explains how developers can set up the project, work on features, test changes, and collaborate safely.

## 1. Project Overview

KiosksConnect is a healthcare kiosk and EMR integration prototype designed to support patient registration, patient lookup, visit management, and the future synchronization of healthcare records with Bahmni Open-Source EMR.

The project contains:

- A React + TypeScript frontend.
- A Python + FastAPI backend.
- A local SQLite database.
- An EMR integration adapter and synchronization queue.

Read `README.md` and `docs/ARCHITECTURE.md` before making major changes.

## 2. Development Setup

Follow the setup instructions in `README.md`.

Before starting development, make sure:

- Python and Node.js are installed.
- Backend dependencies are installed.
- Frontend dependencies are installed.
- The backend and frontend can run locally.
- Existing functionality works before you modify anything.

## 3. Recommended Development Workflow

### Step 1: Get the latest code

```bash
git pull origin main
```

### Step 2: Create a separate branch

Avoid making every change directly on `main`.

```bash
git checkout -b feature/your-feature-name
```

Examples:

```bash
git checkout -b feature/patient-search
git checkout -b fix/dashboard-layout
git checkout -b docs/update-api-guide
```

### Step 3: Make focused changes

- Keep changes related to one feature or bug in one branch.
- Avoid modifying unrelated files.
- Follow the existing project structure and naming conventions.
- Reuse existing components and API functions where possible.
- Do not remove working functionality without discussing it first.

### Step 4: Test your changes

For frontend changes:

```bash
npm run build
```

For backend changes, start the server and check the relevant API endpoints using the browser, Swagger UI, or an API client.

Swagger documentation:

`http://127.0.0.1:8000/docs`

Also test the relevant user workflow through the application.

### Step 5: Commit your changes

Use clear commit messages.

```bash
git add .
git commit -m "Add patient search improvements"
```

Other examples:

- `Fix patient registration validation`
- `Improve staff dashboard layout`
- `Update EMR integration documentation`
- `Add visit history functionality`

### Step 6: Push your branch

```bash
git push -u origin feature/your-feature-name
```

Then open a Pull Request to merge your branch into `main`.

## 4. Code Guidelines

### Frontend

- Use TypeScript wherever possible.
- Keep React components modular and reusable.
- Maintain consistent styling and responsive layouts.
- Preserve Hindi and English language support.
- Ensure light and dark themes remain readable.
- Handle API loading states and errors properly.

### Backend

- Use FastAPI conventions.
- Keep API routes and business logic organized.
- Validate incoming data.
- Return meaningful HTTP status codes and error messages.
- Avoid duplicating existing functionality.
- Keep database operations consistent with existing models.

## 5. Healthcare Data and Privacy

This project handles healthcare-related information, so privacy and security must be considered throughout development.

- Never commit real patient information.
- Use fictional data for testing and demonstrations.
- Never commit passwords, API keys, tokens, or credentials.
- Do not expose sensitive information in logs.
- Do not claim that records have been synchronized with Bahmni unless successful external synchronization has actually been verified.

## 6. Bahmni Integration

The Bahmni integration is an ongoing development area.

Before changing integration functionality, review the existing EMR adapter, API routes, and synchronization queue.

Keep the following distinction clear:

- Local patient and visit storage is handled by the application.
- EMR payload preview prepares data for integration.
- Queue processing manages local synchronization workflow.
- Actual Bahmni synchronization requires a working and verified external connection.

Do not treat a locally processed queue item as proof of successful Bahmni synchronization.

## 7. Before Submitting Changes

Check the following:

- [ ] The application starts successfully.
- [ ] Existing features still work.
- [ ] New functionality has been tested.
- [ ] No unnecessary files or dependencies were added.
- [ ] No credentials or real patient data are included.
- [ ] Documentation has been updated where necessary.
- [ ] The frontend production build succeeds, if frontend files were changed.

## 8. Collaboration

If you are unsure about an existing feature or architecture decision, discuss it with the other developer before making major changes.

Prefer small, understandable Pull Requests over large changes that modify several unrelated parts of the application.

## 9. Current Development Priorities

The project can be improved in the following areas:

1. Improve patient registration and lookup.
2. Improve the staff dashboard and visit workflows.
3. Strengthen backend validation and error handling.
4. Improve the EMR integration monitoring interface.
5. Complete and verify actual Bahmni synchronization.
6. Add automated tests.
7. Improve documentation and deployment readiness.

---

**Project:** KiosksConnect  
**Frontend:** React + TypeScript + Vite  
**Backend:** Python + FastAPI  
**Database:** SQLite  
**EMR Target:** Bahmni Open-Source EMR