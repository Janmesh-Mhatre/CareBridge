# CareBridge AI

AI-powered post-consultation healthcare communication and follow-up coordination platform.

## Current Stage: Phase 1 — Backend and Database Foundation

Phase 1 adds the Node.js + Express + TypeScript backend, Supabase PostgreSQL schema with Row Level Security (RLS), Supabase Auth integration, role-based access control (`doctor` and `patient`), and frontend authentication/session wiring while preserving the Phase 0 UI.

## Repository Structure

- `frontend/` — React + TypeScript + Vite web application
- `backend/` — Node.js + Express + TypeScript REST API
- `supabase/migrations/` — PostgreSQL schema and RLS policies
- `supabase/seed.sql` — Synthetic seed template
- `tests/backend/` — Backend API, auth, validation, and RBAC isolation tests
- `docs/` — Architecture, API, database, and product documentation

## Quick Start

### 1. Configure Supabase

1. Create a Supabase project.
2. Run the migration in `supabase/migrations/20261210000001_phase1_schema.sql` in the Supabase SQL Editor (or via `supabase db push`).
3. Copy `backend/.env.example` to `backend/.env` and fill in:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-side only — never expose to the frontend)
   - `DOCTOR_PROVISION_SECRET` (minimum 16 characters, used to authorize doctor account creation)

### 2. Run the Backend

```bash
cd backend
npm install
npm run dev
```

The backend runs on `http://localhost:5000` by default.

### 3. Run the Frontend

Copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_BASE_URL=http://localhost:5000/api` (optional; defaults to `http://localhost:5000/api`).

```bash
cd frontend
npm install
npm run dev
```

The frontend runs on `http://localhost:5173`.

### 4. Run Tests & Typechecks

```bash
cd backend
npm run typecheck
npm test

cd ../frontend
npm run build
```

## Documentation

- [Database Schema & RLS](docs/database/phase1-schema.md)
- [Phase 1 API Endpoints](docs/api/phase1-endpoints.md)
- [Authentication & Security Architecture](docs/architecture/phase1-auth-and-security.md)
