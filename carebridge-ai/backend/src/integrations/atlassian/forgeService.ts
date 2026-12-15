import { env } from '../../config/env.js';
import { supabaseAdmin } from '../../config/supabase.js';
import type { AtlassianSyncLink } from '../../types/index.js';

export interface ForgeIssueContext {
  found: boolean;
  external_key: string;
  atlassian_product?: 'jira' | 'jsm';
  resource_type?: 'follow_up' | 'patient_request';
  resource_id?: string;
  sync_status?: 'pending' | 'synced' | 'failed';
  last_synced_at?: string | null;
  last_error?: string | null;
  carebridge_id?: string;
  operational_status?: string;
  due_date?: string | null;
  category?: string;
  dashboard_url?: string;
}

/**
 * Returns strictly non-clinical operational context for an Atlassian issue key.
 * NEVER exposes patient names, emails, clinical notes, or patient messages.
 */
export async function getForgeIssueContext(externalKey: string): Promise<ForgeIssueContext> {
  const normalizedKey = externalKey.trim().toUpperCase();

  const { data: link } = await supabaseAdmin
    .from('atlassian_sync_links')
    .select('*')
    .eq('external_key', normalizedKey)
    .maybeSingle<AtlassianSyncLink>();

  if (!link) {
    return { found: false, external_key: normalizedKey };
  }

  const frontendBase = env.FRONTEND_URL.replace(/\/+$/, '');

  if (link.resource_type === 'follow_up') {
    const { data: fu } = await supabaseAdmin
      .from('follow_ups')
      .select('id, status, due_date, patient:profiles!follow_ups_patient_id_fkey(carebridge_id)')
      .eq('id', link.resource_id)
      .maybeSingle<{
        id: string;
        status: string;
        due_date: string | null;
        patient: { carebridge_id: string } | null;
      }>();

    return {
      found: true,
      external_key: normalizedKey,
      atlassian_product: link.atlassian_product,
      resource_type: link.resource_type,
      resource_id: link.resource_id,
      sync_status: link.sync_status,
      last_synced_at: link.last_synced_at,
      last_error: link.last_error,
      carebridge_id: fu?.patient?.carebridge_id,
      operational_status: fu?.status,
      due_date: fu?.due_date ?? null,
      dashboard_url: `${frontendBase}/doctor/follow-ups`,
    };
  }

  const { data: reqRow } = await supabaseAdmin
    .from('patient_requests')
    .select('id, status, category, patient:profiles!patient_requests_patient_id_fkey(carebridge_id)')
    .eq('id', link.resource_id)
    .maybeSingle<{
      id: string;
      status: string;
      category: string;
      patient: { carebridge_id: string } | null;
    }>();

  return {
    found: true,
    external_key: normalizedKey,
    atlassian_product: link.atlassian_product,
    resource_type: link.resource_type,
    resource_id: link.resource_id,
    sync_status: link.sync_status,
    last_synced_at: link.last_synced_at,
    last_error: link.last_error,
    carebridge_id: reqRow?.patient?.carebridge_id,
    operational_status: reqRow?.status,
    category: reqRow?.category,
    dashboard_url: `${frontendBase}/doctor/inbox`,
  };
}
