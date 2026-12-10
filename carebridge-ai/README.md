# CareBridge AI

AI-powered post-consultation healthcare communication and follow-up coordination platform.

## Current Stage: Phase 1 — Backend and Database Foundation

Phase 1 adds the Node.js + Express + TypeScript backend, Supabase PostgreSQL schema with Row Level Security (RLS), CareBridge ID authentication mapped to Supabase Auth, role-based access control (`doctor` and `patient`), and frontend authentication/session wiring while preserving the Phase 0 UI.

## Quick Start

### 1. Configure Supabase

1. Create a Supabase project.
2. Run the migration in `supabase/migrations/20261210000001_phase1_schema.sql` in the Supabase SQL Editor.
3. Copy `backend/.env.example` to `backend/.env` and fill in:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-side only — never expose to the frontend)
   - `DOCTOR_PROVISION_SECRET` (minimum 16 characters, used to authorize doctor account creation)

### 2. Seed Synthetic Development Accounts (Development Only)

The seed script is idempotent, uses the Supabase Auth Admin API, and refuses to run when `NODE_ENV=production`:

```bash
cd backend
npm install
npm run seed:dev
```

#### Development-Only Synthetic Test Credentials

> **Warning:** Temporary synthetic testing credentials for local development only. Do not use in production.

| Role | CareBridge ID | Name | Temporary Password |
| --- | --- | --- | --- |
| Doctor | `CB-DOC-1001` | Dr. Aarav Sharma | `Doc@1001` |
| Doctor | `CB-DOC-1002` | Dr. Meera Patel | `Doc@1002` |
| Patient | `CB-PAT-2001` | Rahul Verma | `Pat@2001` |
| Patient | `CB-PAT-2002` | Ananya Desai | `Pat@2002` |

### 3. Run the Backend

```bash
cd backend
npm run dev
```

The backend runs on `http://localhost:5000` by default.

### 4. Run the Frontend

Copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_BASE_URL=http://localhost:5000/api` (optional; defaults to `http://localhost:5000/api`).

```bash
cd frontend
npm install
npm run dev
```

The frontend runs on `http://localhost:5173`. Sign in using any CareBridge ID and password above.

### 5. Run Tests & Typechecks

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
