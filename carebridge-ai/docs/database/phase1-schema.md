# Phase 1 Database Schema & Row Level Security

Migration file: `supabase/migrations/20261210000001_phase1_schema.sql`

## Tables

### 1. `public.profiles`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | `PRIMARY KEY`, references `auth.users(id) ON DELETE CASCADE` |
| `carebridge_id` | `TEXT` | `NOT NULL`, `UNIQUE`, `CHECK (carebridge_id ~ '^CB-(DOC|PAT)-[0-9]{4,}$')` |
| `full_name` | `TEXT` | `NOT NULL`, non-empty |
| `email` | `TEXT` | `NOT NULL`, `UNIQUE` (internal Supabase Auth mapping only; never exposed by profile APIs) |
| `role` | `TEXT` | `NOT NULL`, `CHECK (role IN ('doctor', 'patient'))` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` (auto-updated by trigger) |

Security trigger: `trg_profiles_prevent_immutable_changes` blocks any modification to `role` or `carebridge_id` unless `auth.role() = 'service_role'`.

### 2. `public.doctor_patient_relationships`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `doctor_id` | `UUID` | `NOT NULL`, references `public.profiles(id) ON DELETE CASCADE` |
| `patient_id` | `UUID` | `NOT NULL`, references `public.profiles(id) ON DELETE CASCADE` |
| `relationship_status` | `TEXT` | `NOT NULL DEFAULT 'active'`, `CHECK (relationship_status IN ('active', 'inactive', 'pending'))` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

Constraints: `UNIQUE (doctor_id, patient_id)`, `CHECK (doctor_id <> patient_id)`.

### 3. `public.consultations`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `doctor_id` | `UUID` | `NOT NULL`, references `public.profiles(id) ON DELETE CASCADE` |
| `patient_id` | `UUID` | `NOT NULL`, references `public.profiles(id) ON DELETE CASCADE` |
| `consultation_date` | `TIMESTAMPTZ` | `NOT NULL` |
| `consultation_notes` | `TEXT` | `NOT NULL DEFAULT ''` |
| `consultation_status` | `TEXT` | `NOT NULL DEFAULT 'scheduled'`, `CHECK (consultation_status IN ('scheduled', 'completed', 'cancelled'))` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` (auto-updated by trigger) |

### 4. `public.audit_logs`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `actor_id` | `UUID` | references `public.profiles(id) ON DELETE SET NULL` |
| `action` | `TEXT` | `NOT NULL` |
| `resource_type` | `TEXT` | `NOT NULL` |
| `resource_id` | `UUID` | nullable |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

## Row Level Security (RLS) Policies

RLS is enabled on all 4 tables:
- **`profiles`**: Users can `SELECT`/`UPDATE` their own row; doctors can `SELECT` actively linked patients; patients can `SELECT` actively linked doctors. `INSERT`/`DELETE` require `service_role`.
- **`doctor_patient_relationships`**: Doctors and patients can `SELECT` only rows where they are `doctor_id` or `patient_id`. Mutations require `service_role`.
- **`consultations`**: Doctors can `SELECT`/`INSERT`/`UPDATE` consultations only where `doctor_id = auth.uid()` and an `active` relationship exists with `patient_id`. Patients can `SELECT` only where `patient_id = auth.uid()`.
- **`audit_logs`**: Users can `SELECT` only their own audit entries (`actor_id = auth.uid()`). Inserts are performed server-side via `service_role`.
