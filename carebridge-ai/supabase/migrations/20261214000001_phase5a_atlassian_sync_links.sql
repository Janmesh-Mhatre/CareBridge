-- CareBridge AI — Phase 5A: Atlassian Synchronization Mapping Table
-- Tracks external Jira issue links and retry/sync state without storing PHI.

CREATE TABLE IF NOT EXISTS public.atlassian_sync_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_type TEXT NOT NULL CHECK (resource_type IN ('follow_up')),
  resource_id UUID NOT NULL,
  atlassian_product TEXT NOT NULL CHECK (atlassian_product IN ('jira')),
  external_id TEXT,
  external_key TEXT,
  sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'synced', 'failed')),
  retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  last_synced_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_atlassian_sync_resource UNIQUE (resource_type, resource_id, atlassian_product)
);

CREATE INDEX IF NOT EXISTS idx_atlassian_sync_status
  ON public.atlassian_sync_links(atlassian_product, sync_status);

CREATE INDEX IF NOT EXISTS idx_atlassian_sync_resource
  ON public.atlassian_sync_links(resource_type, resource_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_atlassian_sync_external_key
  ON public.atlassian_sync_links(atlassian_product, external_key)
  WHERE external_key IS NOT NULL;

CREATE TRIGGER trg_atlassian_sync_links_updated_at
  BEFORE UPDATE ON public.atlassian_sync_links
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.atlassian_sync_links ENABLE ROW LEVEL SECURITY;

-- Doctors can view sync status for follow-ups they manage
CREATE POLICY "atlassian_sync_links_select_doctor"
  ON public.atlassian_sync_links
  FOR SELECT
  USING (
    resource_type = 'follow_up'
    AND EXISTS (
      SELECT 1
      FROM public.follow_ups fu
      WHERE fu.id = atlassian_sync_links.resource_id
        AND fu.doctor_id = auth.uid()
    )
  );

-- Mutations are performed server-side via service_role
GRANT ALL ON TABLE public.atlassian_sync_links TO service_role;
GRANT SELECT ON TABLE public.atlassian_sync_links TO authenticated;
