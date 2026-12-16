import { env } from '../../config/env.js';
import { supabaseAdmin } from '../../config/supabase.js';
import type { AtlassianSyncLink } from '../../types/index.js';
import { listKnowledgePages, type KnowledgePageSummary } from './confluenceService.js';
import {
  getAggregateOperationalBriefing,
  getDoctorScopedGapItems,
  getVerifiedDoctorOperationalBriefing,
  type OperationalGapItem,
  type OperationalMetrics,
} from './rovoService.js';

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

export type VerifiedForgeDoctor =
  | {
      verified: true;
      doctorId: string;
      carebridgeId: string;
      bearerToken?: string;
    }
  | { verified: false };

/**
 * Shared authorization resolver for Forge Rovo actions.
 * Resolves either a trusted Atlassian accountId (from Forge runtime context, never LLM payload)
 * or a verified Supabase doctor JWT. Fails closed when missing, ambiguous, or non-doctor.
 */
export async function resolveVerifiedForgeDoctor(input: {
  atlassianAccountId?: string;
  bearerToken?: string;
}): Promise<VerifiedForgeDoctor> {
  const accountId = input.atlassianAccountId?.trim();
  if (accountId) {
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('id, carebridge_id, role')
      .eq('atlassian_account_id', accountId);

    if (!error && Array.isArray(data) && data.length === 1 && data[0].role === 'doctor') {
      return {
        verified: true,
        doctorId: String(data[0].id),
        carebridgeId: String(data[0].carebridge_id),
      };
    }
    return { verified: false };
  }

  const token = input.bearerToken?.trim();
  if (token) {
    const { data: authData, error: authErr } = await supabaseAdmin.auth.getUser(token);
    if (!authErr && authData?.user?.id) {
      const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('id, carebridge_id, role')
        .eq('id', authData.user.id)
        .maybeSingle<{ id: string; carebridge_id: string; role: string }>();

      if (profile?.role === 'doctor') {
        return {
          verified: true,
          doctorId: profile.id,
          carebridgeId: profile.carebridge_id,
          bearerToken: token,
        };
      }
    }
  }

  return { verified: false };
}

export interface ForgeOperationalGapsResponse {
  scope: 'doctor_scoped' | 'aggregate_only';
  item_level_available: boolean;
  reason: string;
  counts: OperationalMetrics;
  items: OperationalGapItem[];
  dashboard_url: string;
}

export async function getForgeOperationalBriefing(identity: VerifiedForgeDoctor) {
  const frontendBase = env.FRONTEND_URL.replace(/\/+$/, '');
  const briefing = identity.verified
    ? await getVerifiedDoctorOperationalBriefing(identity.doctorId)
    : await getAggregateOperationalBriefing();

  return {
    scope: identity.verified ? ('doctor_scoped' as const) : ('aggregate_only' as const),
    audience_scope: identity.verified
      ? ('doctor_and_patient' as const)
      : ('patient_and_doctor' as const),
    metrics: briefing.metrics,
    suggested_knowledge: briefing.suggested_knowledge.map((p) => ({
      id: p.id,
      title: p.title,
      space_key: p.space_key,
      audience: p.audience,
      source: p.source,
      url: p.url,
    })),
    dashboard_url: `${frontendBase}/doctor`,
  };
}

/**
 * Returns item-level gaps ONLY when a trusted CareBridge doctor identity is verified.
 * Never trusts caller-supplied doctor_carebridge_id; falls back to aggregate counts otherwise.
 */
export async function getForgeOperationalGaps(
  identity: VerifiedForgeDoctor
): Promise<ForgeOperationalGapsResponse> {
  const frontendBase = env.FRONTEND_URL.replace(/\/+$/, '');

  if (identity.verified) {
    const items = await getDoctorScopedGapItems(identity.doctorId, identity.bearerToken);
    const counts: OperationalMetrics = {
      unanswered_requests: items.filter((i) => i.kind === 'unanswered_request').length,
      requests_waiting_over_24h: items.filter(
        (i) => i.kind === 'unanswered_request' && i.age_hours >= 24
      ).length,
      overdue_follow_ups: items.filter((i) => i.kind === 'overdue_follow_up').length,
      pending_ai_approvals: items.filter((i) => i.kind === 'pending_ai_approval').length,
    };
    return {
      scope: 'doctor_scoped',
      item_level_available: true,
      reason: 'Scoped to verified doctor identity.',
      counts,
      items,
      dashboard_url: `${frontendBase}/doctor`,
    };
  }

  const briefing = await getAggregateOperationalBriefing();
  return {
    scope: 'aggregate_only',
    item_level_available: false,
    reason:
      'Trusted doctor identity is unavailable or unmapped; returning aggregate operational counts only.',
    counts: briefing.metrics,
    items: [],
    dashboard_url: `${frontendBase}/doctor`,
  };
}

export async function getForgeApprovedKnowledge(
  query: string | undefined,
  identity: VerifiedForgeDoctor
): Promise<{
  space_key: string;
  audience_scope: 'doctor_and_patient' | 'patient_and_doctor';
  count: number;
  pages: KnowledgePageSummary[];
}> {
  // Fail-closed: unverified callers receive only patient_and_doctor approved knowledge
  const role = identity.verified ? 'doctor' : 'patient';
  const pages = await listKnowledgePages(role, query);
  return {
    space_key: env.CONFLUENCE_SPACE_KEY,
    audience_scope: identity.verified ? 'doctor_and_patient' : 'patient_and_doctor',
    count: pages.length,
    pages,
  };
}
