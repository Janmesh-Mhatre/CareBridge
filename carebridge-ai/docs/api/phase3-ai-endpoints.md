# Phase 3 AI Consultation Engine Endpoints

All AI draft endpoints require `Authorization: Bearer <access_token>` and `doctor` role.

- `POST /api/ai/generate-summary` — Generates a structured AI consultation draft via Groq from `{ consultation_id, main_concern?, consultation_notes?, observations?, instructions?, next_steps? }`, validates JSON output, and saves it as `approval_status: "draft"`.
- `GET /api/ai/drafts` — Lists all AI consultation drafts belonging to the authenticated doctor.
- `GET /api/consultations/:id/draft` — Retrieves the AI draft for consultation `:id` (doctor-only).
- `PUT /api/consultations/:id/draft` — Updates the AI draft with clinician edits, records `last_edited_by` / `last_edited_at`, and preserves original `consultations.consultation_notes`.
- `POST /api/consultations/:id/approve` — Approves and publishes the draft (`approval_status: "approved"`, `approved_by`, `approved_at`), marks `consultations.patient_visible = true`, and creates patient-visible `follow_ups` from `proposed_followups` if none exist yet.
- `POST /api/consultations/:id/reject` — Rejects the draft (`approval_status: "rejected"`, optional `rejection_reason`); rejected content is never exposed to patients.

Patient portal (`GET /api/patient/consultations`) includes `approved_summary` ONLY when `approval_status = 'approved'`.
