-- CareBridge AI — Phase 2: Consultation Visibility & Follow-ups Schema
-- Adds consultation visibility/reason fields and the follow_ups table with RLS.

-- 1. Extend consultations with reason_for_visit and patient_visible
ALTER TABLE public.consultations
  ADD COLUMN IF NOT EXISTS reason_for_visit TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS patient_visible BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_consultations_patient_visible
  ON public.consultations(patient_id, patient_visible);

-- Update patient SELECT policy on consultations so patients only see consultations
-- made available to them (patient_visible = true).
DROP POLICY IF EXISTS "consultations_select_patient" ON public.consultations;
CREATE POLICY "consultations_select_patient"
  ON public.consultations
  FOR SELECT
  USING (patient_id = auth.uid() AND patient_visible = true);

-- 2. Follow-ups table
CREATE TABLE IF NOT EXISTS public.follow_ups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultation_id UUID REFERENCES public.consultations(id) ON DELETE SET NULL,
  doctor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 1),
  instructions TEXT NOT NULL DEFAULT '',
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'overdue', 'resolved')),
  patient_visible BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_follow_up_distinct_parties CHECK (doctor_id <> patient_id)
);

CREATE INDEX IF NOT EXISTS idx_follow_ups_doctor_id ON public.follow_ups(doctor_id);
CREATE INDEX IF NOT EXISTS idx_follow_ups_patient_id ON public.follow_ups(patient_id);
CREATE INDEX IF NOT EXISTS idx_follow_ups_consultation_id ON public.follow_ups(consultation_id);
CREATE INDEX IF NOT EXISTS idx_follow_ups_status ON public.follow_ups(status);
CREATE INDEX IF NOT EXISTS idx_follow_ups_due_date ON public.follow_ups(due_date);

CREATE TRIGGER trg_follow_ups_updated_at
  BEFORE UPDATE ON public.follow_ups
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Prevent patients from modifying fields other than status on follow_ups
CREATE OR REPLACE FUNCTION public.prevent_patient_follow_up_field_tampering()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF auth.role() <> 'service_role' AND auth.uid() = OLD.patient_id AND auth.uid() <> OLD.doctor_id THEN
    IF NEW.title IS DISTINCT FROM OLD.title
      OR NEW.instructions IS DISTINCT FROM OLD.instructions
      OR NEW.due_date IS DISTINCT FROM OLD.due_date
      OR NEW.doctor_id IS DISTINCT FROM OLD.doctor_id
      OR NEW.patient_id IS DISTINCT FROM OLD.patient_id
      OR NEW.consultation_id IS DISTINCT FROM OLD.consultation_id
      OR NEW.patient_visible IS DISTINCT FROM OLD.patient_visible THEN
      RAISE EXCEPTION 'Patients may only update the status of their own follow-ups.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_follow_ups_patient_guard
  BEFORE UPDATE ON public.follow_ups
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_patient_follow_up_field_tampering();

-- 3. Row Level Security on follow_ups
ALTER TABLE public.follow_ups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "follow_ups_select_doctor"
  ON public.follow_ups
  FOR SELECT
  USING (
    doctor_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = follow_ups.patient_id
        AND dpr.relationship_status = 'active'
    )
  );

CREATE POLICY "follow_ups_insert_doctor"
  ON public.follow_ups
  FOR INSERT
  WITH CHECK (
    doctor_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = follow_ups.patient_id
        AND dpr.relationship_status = 'active'
    )
  );

CREATE POLICY "follow_ups_update_doctor"
  ON public.follow_ups
  FOR UPDATE
  USING (
    doctor_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = follow_ups.patient_id
        AND dpr.relationship_status = 'active'
    )
  )
  WITH CHECK (
    doctor_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = follow_ups.patient_id
        AND dpr.relationship_status = 'active'
    )
  );

CREATE POLICY "follow_ups_select_patient"
  ON public.follow_ups
  FOR SELECT
  USING (patient_id = auth.uid() AND patient_visible = true);

CREATE POLICY "follow_ups_update_patient"
  ON public.follow_ups
  FOR UPDATE
  USING (patient_id = auth.uid() AND patient_visible = true)
  WITH CHECK (patient_id = auth.uid() AND patient_visible = true);

-- 4. Table Privileges
GRANT ALL ON TABLE public.follow_ups TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.follow_ups TO authenticated;
