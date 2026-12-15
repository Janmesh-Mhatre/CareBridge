import { createSupabaseUserClient } from '../../config/supabase.js';
import { listKnowledgePages, type KnowledgePageSummary } from './confluenceService.js';

export interface RovoProviderStatus {
  rovo_direct_api: false;
  provider: 'carebridge-operational-intelligence';
  reason: string;
}

export interface DoctorOperationalBriefing {
  provider_status: RovoProviderStatus;
  metrics: {
    unanswered_requests: number;
    requests_waiting_over_24h: number;
    overdue_follow_ups: number;
    pending_ai_approvals: number;
  };
  suggested_knowledge: KnowledgePageSummary[];
}

export interface RovoIntelligenceProvider {
  getProviderStatus(): RovoProviderStatus;
  getDoctorOperationalBriefing(
    doctorId: string,
    accessToken: string
  ): Promise<DoctorOperationalBriefing>;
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
    const cutoff24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const [requestsRes, followUpsRes, draftsRes] = await Promise.all([
      client
        .from('patient_requests')
        .select('id, status, created_at')
        .in('status', ['new', 'in_progress']),
      client
        .from('follow_ups')
        .select('id, status')
        .eq('doctor_id', doctorId)
        .eq('status', 'overdue'),
      client
        .from('consultation_ai_drafts')
        .select('id, approval_status')
        .eq('doctor_id', doctorId)
        .eq('approval_status', 'draft'),
    ]);

    const openRequests = (requestsRes.data ?? []) as Array<{
      id: string;
      status: string;
      created_at: string;
    }>;

    const waitingOver24h = openRequests.filter((r) => r.created_at < cutoff24h).length;

    let suggestedKnowledge: KnowledgePageSummary[] = [];
    try {
      suggestedKnowledge = await listKnowledgePages('doctor');
    } catch {
      suggestedKnowledge = [];
    }

    return {
      provider_status: this.getProviderStatus(),
      metrics: {
        unanswered_requests: openRequests.length,
        requests_waiting_over_24h: waitingOver24h,
        overdue_follow_ups: (followUpsRes.data ?? []).length,
        pending_ai_approvals: (draftsRes.data ?? []).length,
      },
      suggested_knowledge: suggestedKnowledge,
    };
  },
};
