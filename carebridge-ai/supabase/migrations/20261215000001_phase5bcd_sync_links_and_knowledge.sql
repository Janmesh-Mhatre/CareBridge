-- CareBridge AI — Phase 5B/5C/5D: Extend atlassian_sync_links for JSM
-- Do not modify previously applied migrations.

ALTER TABLE public.atlassian_sync_links
  DROP CONSTRAINT IF EXISTS atlassian_sync_links_resource_type_check,
  DROP CONSTRAINT IF EXISTS atlassian_sync_links_atlassian_product_check;

ALTER TABLE public.atlassian_sync_links
  ADD CONSTRAINT atlassian_sync_links_resource_type_check
    CHECK (resource_type IN ('follow_up', 'patient_request')),
  ADD CONSTRAINT atlassian_sync_links_atlassian_product_check
    CHECK (atlassian_product IN ('jira', 'jsm'));

-- Allow authorized doctors to view JSM sync status for patient requests they manage
CREATE POLICY "atlassian_sync_links_select_doctor_requests"
  ON public.atlassian_sync_links
  FOR SELECT
  USING (
    resource_type = 'patient_request'
    AND EXISTS (
      SELECT 1
      FROM public.patient_requests pr
      WHERE pr.id = atlassian_sync_links.resource_id
        AND (
          pr.assigned_to = auth.uid()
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
