# Phase 1 Authentication & Security Architecture

## Authentication Flow

1. **CareBridge ID Generation & Registration (`POST /api/auth/register`)**:
   - Request body is validated with Zod (`full_name`, `password` >= 8 chars).
   - By default, `role` is forced to `patient`.
   - Doctor registration is blocked (`403 DOCTOR_PROVISION_REQUIRED`) unless a valid `x-doctor-provision-secret` header is supplied and matches `DOCTOR_PROVISION_SECRET` using constant-time comparison (`timingSafeEqual`).
   - Backend generates a permanent, unique CareBridge ID (`CB-PAT-XXXX` or `CB-DOC-XXXX`) and maps it to an internal Supabase Auth identity (`<carebridge_id>@auth.carebridge.local`) that is never exposed to users.
   - User is created in Supabase Auth via `supabaseAdmin.auth.admin.createUser`, followed by inserting a matching row in `public.profiles`.
2. **CareBridge ID Login (`POST /api/auth/login`)**:
   - Accepts `{ carebridge_id, password }`.
   - Backend looks up the internal auth email for `carebridge_id` in `public.profiles` via `supabaseAdmin`.
   - Credentials are verified via Supabase Auth (`signInWithPassword`).
   - Returns a generic `401 Invalid CareBridge ID or password` on any failure so CareBridge ID existence is never leaked.
   - Returns `{ user: { id, carebridge_id, full_name, role }, session }` containing the Supabase JWT `access_token`.
3. **Session Validation (`requireAuth` middleware)**:
   - Extracts `Authorization: Bearer <token>`.
   - Validates the JWT via `createSupabaseUserClient(token).auth.getUser(token)`.
   - Fetches the user's `profiles` row and attaches `req.user` (`id`, `email`, `role`, `fullName`) and `req.accessToken`.
4. **Role-Based Access Control (`requireRole` middleware + Supabase RLS)**:
   - Backend routes enforce role checks via `requireRole('doctor')` or `requireRole('patient')`.
   - Data queries use `createSupabaseUserClient(req.accessToken)` so PostgreSQL Row Level Security (RLS) policies enforce isolation at the database layer as well.

## Security Controls

- **No service-role key on frontend**: `SUPABASE_SERVICE_ROLE_KEY` is strictly server-side (`backend/src/config/supabase.ts`).
- **Role escalation prevention**: Protected at three layers — Zod `.strict()` on profile updates, `authService` provisioning secret check, and PostgreSQL trigger `trg_profiles_prevent_role_change`.
- **Safe logging**: `backend/src/utils/logger.ts` redacts sensitive keys (`password`, `token`, `authorization`, `consultation_notes`, `email`, etc.) before writing structured JSON logs.
- **HTTP hardening**: `helmet`, restricted `cors` origin (`FRONTEND_URL`), JSON body limit (`100kb`), and `express-rate-limit` on `/api` and `/api/auth`.
