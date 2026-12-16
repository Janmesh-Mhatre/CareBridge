-- CareBridge AI — Phase 6: Admin-managed Atlassian account identity mapping for Rovo

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS atlassian_account_id TEXT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_profiles_atlassian_account_id
  ON public.profiles(atlassian_account_id)
  WHERE atlassian_account_id IS NOT NULL;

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
  IF NEW.atlassian_account_id IS DISTINCT FROM OLD.atlassian_account_id AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Only an authorized administrator can modify Atlassian account mappings.';
  END IF;
  RETURN NEW;
END;
$$;
