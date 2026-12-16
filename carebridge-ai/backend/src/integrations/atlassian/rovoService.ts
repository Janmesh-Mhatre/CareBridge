import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from '../../config/env.js';
import { createSupabaseUserClient, supabaseAdmin } from '../../config/supabase.js';
import { listKnowledgePages, type KnowledgePageSummary } from './confluenceService.js';

export interface RovoProviderStatus {
  rovo_direct_api: false;
  provider: 'carebridge-operational-intelligence';
  reason: string;
}

export interface OperationalMetrics {
  unanswered_requests: number;
  requests_waiting_over_24h: number;
  overdue_follow_ups: number;
  pending_ai_approvals: number;
}

export interface DoctorOperationalBriefing {
  provider_status: RovoProviderStatus;
  metrics: OperationalMetrics;
  suggested_knowledge: KnowledgePageSummary[];
}

export interface OperationalGapItem {
  id: string;
  kind: 'unanswered_request' | 'overdue_follow_up' | 'pending_ai_approval';
  carebridge_id: string | null;
  category?: string;
  status: string;
  due_date?: string | null;
  age_hours: number;
  dashboard_url: string;
}

export interface RovoIntelligenceProvider {
  getProviderStatus(): RovoProviderStatus;
  getDoctorOperationalBriefing(
    doctorId: string,
    accessToken: string
  ): Promise<DoctorOperationalBriefing>;
}

async function getActivePatientIdsForDoctor(
  client: SupabaseClient,
  doctorId: string
): Promise<string[]> {
  const { data } = await client
    .from('doctor_patient_relationships')
    .select('patient_id')
    .eq('doctor_id', doctorId)
    .eq('relationship_status', 'active');

  return ((data ?? []) as Array<{ patient_id: string }>).map((r) => r.patient_id);
}

async function computeOperationalMetrics(
  client: SupabaseClient,
  doctorId?: string
): Promise<OperationalMetrics> {
  const cutoff24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  let openRequests: Array<{ id: string; status: string; created_at: string }> = [];
  if (doctorId) {
    const patientIds = await getActivePatientIdsForDoctor(client, doctorId);
    if (patientIds.length > 0) {
      const { data } = await client
        .from('patient_requests')
        .select('id, status, created_at')
        .in('patient_id', patientIds)
        .in('status', ['new', 'in_progress']);
      openRequests = (data ?? []) as Array<{ id: string; status: string; created_at: string }>;
    }
  } else {
    const { data } = await client
      .from('patient_requests')
      .select('id, status, created_at')
      .in('status', ['new', 'in_progress']);
    openRequests = (data ?? []) as Array<{ id: string; status: string; created_at: string }>;
  }

  let followUpsQuery = client
    .from('follow_ups')
    .select('id, status')
    .eq('status', 'overdue');
  if (doctorId) {
    followUpsQuery = followUpsQuery.eq('doctor_id', doctorId);
  }

  let draftsQuery = client
    .from('consultation_ai_drafts')
    .select('id, approval_status')
    .eq('approval_status', 'draft');
  if (doctorId) {
    draftsQuery = draftsQuery.eq('doctor_id', doctorId);
  }

  const [followUpsRes, draftsRes] = await Promise.all([followUpsQuery, draftsQuery]);
  const waitingOver24h = openRequests.filter((r) => r.created_at < cutoff24h).length;

  return {
    unanswered_requests: openRequests.length,
    requests_waiting_over_24h: waitingOver24h,
    overdue_follow_ups: (followUpsRes.data ?? []).length,
    pending_ai_approvals: (draftsRes.data ?? []).length,
  };
}

export async function getAggregateOperationalBriefing(): Promise<DoctorOperationalBriefing> {
  const metrics = await computeOperationalMetrics(supabaseAdmin);
  let suggestedKnowledge: KnowledgePageSummary[] = [];
  try {
    // Fail-closed: unverified callers receive only patient_and_doctor approved knowledge
    suggestedKnowledge = await listKnowledgePages('patient');
  } catch {
    suggestedKnowledge = [];
  }

  return {
    provider_status: rovoIntelligenceProvider.getProviderStatus(),
    metrics,
    suggested_knowledge: suggestedKnowledge,
  };
}

export async function getVerifiedDoctorOperationalBriefing(
  doctorId: string
): Promise<DoctorOperationalBriefing> {
  const metrics = await computeOperationalMetrics(supabaseAdmin, doctorId);
  let suggestedKnowledge: KnowledgePageSummary[] = [];
  try {
    suggestedKnowledge = await listKnowledgePages('doctor');
  } catch {
    suggestedKnowledge = [];
  }

  return {
    provider_status: rovoIntelligenceProvider.getProviderStatus(),
    metrics,
    suggested_knowledge: suggestedKnowledge,
  };
}

/**
 * Returns strictly non-clinical item-level operational gaps scoped to a verified doctor.
 * Never exposes patient names, emails, subjects, messages, or clinical notes.
 */
export async function getDoctorScopedGapItems(
  doctorId: string,
  accessToken?: string
): Promise<OperationalGapItem[]> {
  const client = accessToken ? createSupabaseUserClient(accessToken) : supabaseAdmin;
  const frontendBase = env.FRONTEND_URL.replace(/\/+$/, '');
  const nowMs = Date.now();
  const patientIds = await getActivePatientIdsForDoctor(client, doctorId);

  const requestsPromise =
    patientIds.length > 0
      ? client
          .from('patient_requests')
          .select('id, category, status, created_at, patient:profiles!patient_requests_patient_id_fkey(carebridge_id)')
          .in('patient_id', patientIds)
          .in('status', ['new', 'in_progress'])
      : Promise.resolve({ data: [] as unknown[] });

  const [requestsRes, followUpsRes, draftsRes] = await Promise.all([
    requestsPromise,
    client
      .from('follow_ups')
      .select('id, status, due_date, created_at, patient:profiles!follow_ups_patient_id_fkey(carebridge_id)')
      .eq('doctor_id', doctorId)
      .eq('status', 'overdue'),
    client
      .from('consultation_ai_drafts')
      .select('id, approval_status, created_at, consultation_id')
      .eq('doctor_id', doctorId)
      .eq('approval_status', 'draft'),
  ]);

  const items: OperationalGapItem[] = [];

  for (const r of (requestsRes.data ?? []) as unknown as Array<{
    id: string;
    category: string;
    status: string;
    created_at: string;
    patient: { carebridge_id: string } | null;
  }>) {
    items.push({
      id: r.id,
      kind: 'unanswered_request',
      carebridge_id: r.patient?.carebridge_id ?? null,
      category: r.category,
      status: r.status,
      age_hours: Math.max(0, Math.floor((nowMs - new Date(r.created_at).getTime()) / 3600000)),
      dashboard_url: `${frontendBase}/doctor/inbox`,
    });
  }

  for (const f of (followUpsRes.data ?? []) as unknown as Array<{
    id: string;
    status: string;
    due_date: string | null;
    created_at: string;
    patient: { carebridge_id: string } | null;
  }>) {
    items.push({
      id: f.id,
      kind: 'overdue_follow_up',
      carebridge_id: f.patient?.carebridge_id ?? null,
      status: f.status,
      due_date: f.due_date ?? null,
      age_hours: Math.max(0, Math.floor((nowMs - new Date(f.created_at).getTime()) / 3600000)),
      dashboard_url: `${frontendBase}/doctor/follow-ups`,
    });
  }

  for (const d of (draftsRes.data ?? []) as Array<{
    id: string;
    approval_status: string;
    created_at: string;
    consultation_id: string;
  }>) {
    items.push({
      id: d.id,
      kind: 'pending_ai_approval',
      carebridge_id: null,
      status: d.approval_status,
      age_hours: Math.max(0, Math.floor((nowMs - new Date(d.created_at).getTime()) / 3600000)),
      dashboard_url: `${frontendBase}/doctor/summaries?consultationId=${encodeURIComponent(d.consultation_id)}`,
    });
  }

  return items.sort((a, b) => b.age_hours - a.age_hours);
}

/**
 * Rovo-ready operational intelligence provider.
 * Direct external Rovo REST APIs are not available outside Forge/Atlassian Cloud UI,
 * so this provider computes strictly non-clinical operational counts from CareBridge
 * and pairs them with approved Confluence (CCK) guidelines.
 */
export const rovoIntelligenceProvider: RovoIntelligenceProvider = {
  getProviderStatus(): RovoProviderStatus {
    return {
      rovo_direct_api: false,
      provider: 'carebridge-operational-intelligence',
      reason:
        'Direct Rovo REST API is not exposed in this external Atlassian environment; using CareBridge operational intelligence with approved Confluence CCK references.',
    };
  },

  async getDoctorOperationalBriefing(
    doctorId: string,
    accessToken: string
  ): Promise<DoctorOperationalBriefing> {
    const client = createSupabaseUserClient(accessToken);
    const metrics = await computeOperationalMetrics(client, doctorId);

    let suggestedKnowledge: KnowledgePageSummary[] = [];
    try {
      suggestedKnowledge = await listKnowledgePages('doctor');
    } catch {
      suggestedKnowledge = [];
    }

    return {
      provider_status: this.getProviderStatus(),
      metrics,
      suggested_knowledge: suggestedKnowledge,
    };
  },
};
