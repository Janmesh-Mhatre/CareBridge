# Phase 4 Patient-Doctor Communication Endpoints

- `POST /api/requests` *(Patient)* — Creates a new question (`status: "new"`), stores the initial message, and records initial status history.
- `GET /api/requests/my` *(Patient)* — Lists the authenticated patient's requests with latest message preview.
- `GET /api/doctor/requests?status=&q=` *(Doctor)* — Lists incoming requests for authorized patients with status filtering, search, and assignable doctors list.
- `GET /api/requests/:id` *(Doctor or Patient)* — Returns request metadata and chronological conversation messages.
- `POST /api/requests/:id/messages` *(Doctor or Patient)* — Appends a message (`doctor` reply sets status to `"answered"`; `patient` follow-up on `"answered"`/`"resolved"` reopens status to `"new"`).
- `PATCH /api/requests/:id/status` *(Doctor)* — Updates request status (`new`, `in_progress`, `answered`, `resolved`) and records status history.
- `PATCH /api/requests/:id/assign` *(Doctor)* — Assigns request ownership to an authorized doctor (`assigned_to`).
