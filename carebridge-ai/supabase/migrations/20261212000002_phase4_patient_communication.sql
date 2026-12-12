-- CareBridge AI — Phase 4: Patient-Doctor Communication System
-- Tables: patient_requests, request_messages, request_status_history

-- 1. Patient Requests
CREATE TABLE IF NOT EXISTS public.patient_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  consultation_id UUID REFERENCES public.consultations(id) ON DELETE SET NULL,
  subject TEXT NOT NULL CHECK (char_length(trim(subject)) >= 2),
  category TEXT NOT NULL CHECK (
    category IN (
      'Consultation clarification',
      'Instructions clarification',
      'Follow-up question',
      'Test/report-related question',
      'Other'
    )
  ),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'answered', 'resolved')),
  assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_patient_requests_patient_id ON public.patient_requests(patient_id);
CREATE INDEX IF NOT EXISTS idx_patient_requests_status ON public.patient_requests(status);
CREATE INDEX IF NOT EXISTS idx_patient_requests_assigned_to ON public.patient_requests(assigned_to);
CREATE INDEX IF NOT EXISTS idx_patient_requests_updated_at ON public.patient_requests(updated_at DESC);

CREATE TRIGGER trg_patient_requests_updated_at
  BEFORE UPDATE ON public.patient_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. Request Messages
CREATE TABLE IF NOT EXISTS public.request_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.patient_requests(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message TEXT NOT NULL CHECK (char_length(trim(message)) >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_request_messages_request_id ON public.request_messages(request_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_request_messages_sender_id ON public.request_messages(sender_id);

-- 3. Request Status History
CREATE TABLE IF NOT EXISTS public.request_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.patient_requests(id) ON DELETE CASCADE,
  previous_status TEXT,
  new_status TEXT NOT NULL CHECK (new_status IN ('new', 'in_progress', 'answered', 'resolved')),
  changed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_request_status_history_request_id
  ON public.request_status_history(request_id, changed_at ASC);

-- 4. Row Level Security
ALTER TABLE public.patient_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_status_history ENABLE ROW LEVEL SECURITY;

-- patient_requests policies
CREATE POLICY "patient_requests_select_patient"
  ON public.patient_requests
  FOR SELECT
  USING (patient_id = auth.uid());

CREATE POLICY "patient_requests_insert_patient"
  ON public.patient_requests
  FOR INSERT
  WITH CHECK (patient_id = auth.uid() AND status = 'new' AND assigned_to IS NULL);

CREATE POLICY "patient_requests_select_doctor"
  ON public.patient_requests
  FOR SELECT
  USING (
    assigned_to = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = patient_requests.patient_id
        AND dpr.relationship_status = 'active'
    )
  );

CREATE POLICY "patient_requests_update_doctor"
  ON public.patient_requests
  FOR UPDATE
  USING (
    assigned_to = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = patient_requests.patient_id
        AND dpr.relationship_status = 'active'
    )
  )
  WITH CHECK (
    assigned_to = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.doctor_patient_relationships dpr
      WHERE dpr.doctor_id = auth.uid()
        AND dpr.patient_id = patient_requests.patient_id
        AND dpr.relationship_status = 'active'
    )
  );

-- request_messages policies
CREATE POLICY "request_messages_select_authorized"
  ON public.request_messages
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.patient_requests pr
      WHERE pr.id = request_messages.request_id
        AND (
          pr.patient_id = auth.uid()
          OR pr.assigned_to = auth.uid()
          OR EXISTS (
            SELECT 1
            FROM public.doctor_patient_relationships dpr
            WHERE dpr.doctor_id = auth.uid()
              AND dpr.patient_id = pr.patient_id
              AND dpr.relationship_status = 'active'
          )
        )
    )
  );

CREATE POLICY "request_messages_insert_authorized"
  ON public.request_messages
  FOR INSERT
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.patient_requests pr
      WHERE pr.id = request_messages.request_id
        AND (
          pr.patient_id = auth.uid()
          OR pr.assigned_to = auth.uid()
          OR EXISTS (
            SELECT 1
            FROM public.doctor_patient_relationships dpr
            WHERE dpr.doctor_id = auth.uid()
              AND dpr.patient_id = pr.patient_id
              AND dpr.relationship_status = 'active'
          )
        )
    )
  );

-- request_status_history policies
CREATE POLICY "request_status_history_select_authorized"
  ON public.request_status_history
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.patient_requests pr
      WHERE pr.id = request_status_history.request_id
        AND (
          pr.patient_id = auth.uid()
          OR pr.assigned_to = auth.uid()
          OR EXISTS (
            SELECT 1
            FROM public.doctor_patient_relationships dpr
            WHERE dpr.doctor_id = auth.uid()
              AND dpr.patient_id = pr.patient_id
              AND dpr.relationship_status = 'active'
          )
        )
    )
  );

-- 5. Table Privileges
GRANT ALL ON TABLE public.patient_requests, public.request_messages, public.request_status_history TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.patient_requests TO authenticated;
GRANT SELECT, INSERT ON TABLE public.request_messages TO authenticated;
GRANT SELECT ON TABLE public.request_status_history TO authenticated;
