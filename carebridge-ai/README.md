# CareBridge AI

AI-powered post-consultation healthcare communication and follow-up coordination platform.

## Current stage: UI only

`frontend/` contains the complete user interface (React + TypeScript + Vite) running on synthetic mock data.
Nothing else is implemented yet: no backend, authentication, database, AI or Atlassian integration.
Other folders follow the file management plan and hold `.gitkeep` placeholders.

```bash
cd frontend
npm install
npm run dev
```

Sign in with any ID and password. Pick **Doctor** for the doctor workspace or **Patient** for the patient portal (demo patient is P-1042).
Role selection in the UI is for demonstration only; the backend must verify roles when it is built.

UI state changes (approving, publishing, replying, marking done) live in component memory and reset on reload.

Original product documents are in `docs/product/`.
