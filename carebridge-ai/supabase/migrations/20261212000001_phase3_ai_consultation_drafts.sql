-- CareBridge AI — Phase 3: AI Consultation Drafts & Approval Workflow
-- Stores AI-generated structured drafts separately from original consultation notes,
-- tracks doctor edits, and enforces doctor-only draft access & patient-only approved access.

CREATE TABLE IF NOT EXISTS public.consultation_ai_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultation_id UUID NOT NULL UNIQUE REFERENCES public.consultations(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,

  -- Structured AI / Doctor-edited fields
  main_concern TEXT NOT NULL DEFAULT '',
  consultation_summary TEXT NOT NULL DEFAULT '',
  recorded_observations JSONB NOT NULL DEFAULT '[]'::jsonb,
  doctor_recorded_instructions JSONB NOT NULL DEFAULT '[]'::jsonb,
  patient_friendly_explanation TEXT NOT NULL DEFAULT '',
  proposed_followups JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_information JSONB NOT NULL DEFAULT '[]'::jsonb,
  uncertainties JSONB NOT NULL DEFAULT '[]'::jsonb,

  -- Provenance & approval tracking
  ai_model TEXT NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_edited_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  last_edited_at TIMESTAMPTZ,
  approval_status TEXT NOT NULL DEFAULT 'draft' CHECK (approval_status IN ('draft', 'approved', 'rejected')),
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  rejected_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  rejected_at TIMESTAMPTZ,
  rejection_reason TEXT,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_ai_draft_distinct_parties CHECK (doctor_id <> patient_id)
);

CREATE INDEX IF NOT EXISTS idx_ai_drafts_consultation_id ON public.consultation_ai_drafts(consultation_id);
CREATE INDEX IF NOT EXISTS idx_ai_drafts_doctor_id ON public.consultation_ai_drafts(doctor_id);
CREATE INDEX IF NOT EXISTS idx_ai_drafts_patient_status ON public.consultation_ai_drafts(patient_id, approval_status);

CREATE TRIGGER trg_consultation_ai_drafts_updated_at
  BEFORE UPDATE ON public.consultation_ai_drafts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Row Level Security
ALTER TABLE public.consultation_ai_drafts ENABLE ROW LEVEL SECURITY;

-- Doctors can view, insert, and update drafts for consultations they manage
CREATE POLICY "ai_drafts_select_doctor"
  ON public.consultation_ai_drafts
  FOR SELECT
  USING (
    doctor_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = consultation_ai_drafts.patient_id
        AND dpr.relationship_status = 'active'
    )
  );

CREATE POLICY "ai_drafts_insert_doctor"
  ON public.consultation_ai_drafts
  FOR INSERT
  WITH CHECK (
    doctor_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = consultation_ai_drafts.patient_id
        AND dpr.relationship_status = 'active'
    )
  );

CREATE POLICY "ai_drafts_update_doctor"
  ON public.consultation_ai_drafts
  FOR UPDATE
  USING (
    doctor_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = consultation_ai_drafts.patient_id
        AND dpr.relationship_status = 'active'
    )
  )
  WITH CHECK (
    doctor_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = consultation_ai_drafts.patient_id
        AND dpr.relationship_status = 'active'
    )
  );

-- Patients can ONLY view approved AI consultation content belonging to them
-- (Never unapproved drafts or rejected drafts).
CREATE POLICY "ai_drafts_select_patient_approved"
  ON public.consultation_ai_drafts
  FOR SELECT
  USING (
    patient_id = auth.uid()
    AND approval_status = 'approved'
  );

-- Table privileges
GRANT ALL ON TABLE public.consultation_ai_drafts TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.consultation_ai_drafts TO authenticated;
