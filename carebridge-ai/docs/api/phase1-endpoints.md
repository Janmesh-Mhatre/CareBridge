# Phase 1 API Endpoints

Base URL: `http://localhost:5000/api`

All protected endpoints require `Authorization: Bearer <access_token>`.

## Health
- `GET /health` — Returns `{ status: "ok", service: "carebridge-backend" }`.

## Authentication
- `POST /auth/register` — Registers a user and auto-generates a unique CareBridge ID (`CB-PAT-XXXX` for patients, `CB-DOC-XXXX` for doctors).
  - Body: `{ full_name, password, role? }`
  - Self-registration defaults to `patient`. Creating a `doctor` account requires header `x-doctor-provision-secret` matching `DOCTOR_PROVISION_SECRET`.
- `POST /auth/login` — Authenticates with `{ carebridge_id, password }` and returns `{ user, session }` (never exposing internal email). Returns a generic `401` on any invalid credential or unknown ID.
- `POST /auth/logout` *(Auth)* — Signs out the current session and records an audit log.
- `GET /auth/me` *(Auth)* — Validates token and returns `{ user }`.

## Profiles
- `GET /profiles/me` *(Auth)* — Returns the authenticated user's profile (`{ profile }`).
- `PATCH /profiles/me` *(Auth)* — Updates `{ full_name }`. Strict schema rejects attempts to modify `role` or other fields.

## Doctor Endpoints *(Auth + `doctor` role)*
- `GET /doctor/patients` — Lists patients with an `active` `doctor_patient_relationships` entry for the authenticated doctor.
- `GET /doctor/consultations` — Lists consultations belonging to the authenticated doctor.

## Patient Endpoints *(Auth + `patient` role)*
- `GET /patient/consultations` — Lists consultations belonging to the authenticated patient.
- `GET /patient/doctors` — Lists doctors with an `active` `doctor_patient_relationships` entry for the authenticated patient.

## Consultations *(Auth + `doctor` or `patient` role)*
- `GET /consultations/:id` — Validates `:id` as a UUID and returns the consultation only if the caller is the assigned doctor (with active relationship) or the patient.
