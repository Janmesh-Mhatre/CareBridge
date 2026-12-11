-- CareBridge AI — Phase 1: Initial Database Schema and Row Level Security (RLS)
-- Entities: profiles, doctor_patient_relationships, consultations, audit_logs

-- Enable UUID generation if not already enabled
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. Helper function for automatic updated_at timestamps
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 2. Tables
-- ============================================================================

-- A. Profiles (references Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  carebridge_id TEXT NOT NULL UNIQUE CHECK (carebridge_id ~ '^CB-(DOC|PAT)-[0-9]{4,}$'),
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 1),
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('doctor', 'patient')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_carebridge_id ON public.profiles(carebridge_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Prevent non-service-role users from changing their role or carebridge_id
CREATE OR REPLACE FUNCTION public.prevent_immutable_profile_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Only an authorized administrator can change user roles.';
  END IF;
  IF NEW.carebridge_id IS DISTINCT FROM OLD.carebridge_id AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'CareBridge ID is permanent and cannot be modified.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_prevent_immutable_changes
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_immutable_profile_changes();

-- B. Doctor-Patient Relationships
CREATE TABLE IF NOT EXISTS public.doctor_patient_relationships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  relationship_status TEXT NOT NULL DEFAULT 'active' CHECK (relationship_status IN ('active', 'inactive', 'pending')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_doctor_patient UNIQUE (doctor_id, patient_id),
  CONSTRAINT chk_distinct_doctor_patient CHECK (doctor_id <> patient_id)
);

CREATE INDEX IF NOT EXISTS idx_dpr_doctor_id ON public.doctor_patient_relationships(doctor_id);
CREATE INDEX IF NOT EXISTS idx_dpr_patient_id ON public.doctor_patient_relationships(patient_id);
CREATE INDEX IF NOT EXISTS idx_dpr_status ON public.doctor_patient_relationships(relationship_status);

-- C. Consultations
CREATE TABLE IF NOT EXISTS public.consultations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  consultation_date TIMESTAMPTZ NOT NULL,
  consultation_notes TEXT NOT NULL DEFAULT '',
  consultation_status TEXT NOT NULL DEFAULT 'scheduled' CHECK (consultation_status IN ('scheduled', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_consultation_distinct_parties CHECK (doctor_id <> patient_id)
);

CREATE INDEX IF NOT EXISTS idx_consultations_doctor_id ON public.consultations(doctor_id);
CREATE INDEX IF NOT EXISTS idx_consultations_patient_id ON public.consultations(patient_id);
CREATE INDEX IF NOT EXISTS idx_consultations_date ON public.consultations(consultation_date);

CREATE TRIGGER trg_consultations_updated_at
  BEFORE UPDATE ON public.consultations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- D. Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (char_length(trim(action)) >= 1),
  resource_type TEXT NOT NULL CHECK (char_length(trim(resource_type)) >= 1),
  resource_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON public.audit_logs(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

-- ============================================================================
-- 3. Row Level Security (RLS)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctor_patient_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles Policies
CREATE POLICY "profiles_select_own"
  ON public.profiles
  FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "profiles_select_doctor_patients"
  ON public.profiles
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = profiles.id
        AND dpr.relationship_status = 'active'
    )
  );

CREATE POLICY "profiles_select_patient_doctors"
  ON public.profiles
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.patient_id = auth.uid()
        AND dpr.doctor_id = profiles.id
        AND dpr.relationship_status = 'active'
    )
  );

CREATE POLICY "profiles_update_own"
  ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Note: INSERT/DELETE on profiles is restricted to service_role (backend provisioning)
-- so users cannot self-assign an unrestricted doctor role.

-- Doctor-Patient Relationships Policies
CREATE POLICY "dpr_select_doctor"
  ON public.doctor_patient_relationships
  FOR SELECT
  USING (doctor_id = auth.uid());

CREATE POLICY "dpr_select_patient"
  ON public.doctor_patient_relationships
  FOR SELECT
  USING (patient_id = auth.uid());

-- Note: INSERT/UPDATE/DELETE on doctor_patient_relationships is restricted to service_role.

-- Consultations Policies
CREATE POLICY "consultations_select_doctor"
  ON public.consultations
  FOR SELECT
  USING (
    doctor_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = consultations.patient_id
        AND dpr.relationship_status = 'active'
    )
  );

CREATE POLICY "consultations_select_patient"
  ON public.consultations
  FOR SELECT
  USING (patient_id = auth.uid());

CREATE POLICY "consultations_insert_doctor"
  ON public.consultations
  FOR INSERT
  WITH CHECK (
    doctor_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = consultations.patient_id
        AND dpr.relationship_status = 'active'
    )
  );

CREATE POLICY "consultations_update_doctor"
  ON public.consultations
  FOR UPDATE
  USING (
    doctor_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = consultations.patient_id
        AND dpr.relationship_status = 'active'
    )
  )
  WITH CHECK (
    doctor_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = consultations.patient_id
        AND dpr.relationship_status = 'active'
    )
  );

-- Audit Logs Policies
CREATE POLICY "audit_logs_select_own"
  ON public.audit_logs
  FOR SELECT
  USING (actor_id = auth.uid());

-- Note: INSERT on audit_logs is performed server-side via service_role.

-- ============================================================================
-- 4. Table Privileges
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.profiles, public.doctor_patient_relationships, public.consultations, public.audit_logs TO service_role;
GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT ON TABLE public.doctor_patient_relationships TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.consultations TO authenticated;
GRANT SELECT ON TABLE public.audit_logs TO authenticated;
