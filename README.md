# Sanjeevani

**Multilingual health-support interface** — an early-stage project exploring accessible, conversational healthcare support.

Sanjeevani is being developed around a simple idea: make it easier for people to communicate care-related questions through a conversational interface. The current repository contains the React frontend foundation; the chat API is designed to connect to a backend at `/api/chat`.

> **Project status:** Frontend foundation / prototype. This repository does not currently include the chat backend or a deployed service.

## Current frontend

- **Chat interface** built with React and TypeScript.
- **Message flow** with a dedicated chat hook and reusable message components.
- **Voice input** using the browser Speech Recognition API where supported.
- **File attachments** with local preview handling.
- **Backend integration point** through a POST request to `/api/chat`.
- **Responsive UI** styled with Tailwind CSS.

## Technology

| Layer | Technology |
|---|---|
| UI | React 19, TypeScript |
| Build tooling | Vite |
| Styling | Tailwind CSS |
| Linting | Oxlint |
| Chat API client | Fetch API |

## Run the frontend locally

**Prerequisites:** Node.js and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

To create a production build:

```bash
npm run build
npm run preview
```

## Backend contract

The frontend sends chat messages to:

```http
POST /api/chat
Content-Type: application/json
```

Request body:

```json
{
  "messages": []
}
```

The expected response includes a `reply` string:

```json
{
  "reply": "Response text"
}
```

The backend must be configured to serve or proxy this route for chat responses to work. The frontend currently reports an error if the endpoint is unavailable.

## Repository structure

```text
src/
├── api/          # Chat API client
├── components/   # Clinical shell, message list and input bar
├── hooks/        # Chat state and message handling
├── types/        # Shared TypeScript types
├── styles/       # UI styling
├── App.tsx
└── main.tsx
```

## Safety note

Sanjeevani is a prototype and is **not a medical device or substitute for professional medical advice, diagnosis, or treatment**. Do not use it for emergencies or clinical decision-making.

## Roadmap

- Connect and document the backend service.
- Define and test the supported language workflow.
- Add clear privacy and data-handling documentation before collecting real user information.
- Add automated tests and a reproducible end-to-end setup.

---

Built as an exploration of AI-enabled, accessible healthcare interfaces.
