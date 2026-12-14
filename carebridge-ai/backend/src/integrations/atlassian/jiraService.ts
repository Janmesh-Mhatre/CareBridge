import { env } from '../../config/env.js';
import { supabaseAdmin } from '../../config/supabase.js';
import type { AtlassianSyncLink, FollowUp, FollowUpStatus } from '../../types/index.js';
import { logger } from '../../utils/logger.js';

export type JiraTargetStatus = 'To Do' | 'In Progress' | 'Done';

export interface JiraTaskFields {
  project: { key: string };
  issuetype: { name: 'Task' };
  summary: string;
  duedate?: string;
  description: {
    type: 'doc';
    version: 1;
    content: Array<{
      type: 'paragraph';
      content: Array<{ type: 'text'; text: string }>;
    }>;
  };
}

export interface JiraSyncResult {
  synced: boolean;
  external_id?: string | null;
  external_key?: string | null;
  sync_status: 'synced' | 'failed';
  error?: string;
}

export function isJiraConfigured(): boolean {
  return Boolean(
    env.ATLASSIAN_SITE_URL &&
      env.ATLASSIAN_USER_EMAIL &&
      env.ATLASSIAN_API_TOKEN &&
      env.JIRA_PROJECT_KEY
  );
}

/**
 * Maps CareBridge follow-up status to standard Jira workflow statuses.
 * 'overdue' is represented via due_date + an operational indicator rather than
 * inventing an unsupported Jira status.
 */
export function mapCareBridgeStatusToJira(status: FollowUpStatus): JiraTargetStatus {
  switch (status) {
    case 'in_progress':
      return 'In Progress';
    case 'resolved':
      return 'Done';
    case 'pending':
    case 'overdue':
    default:
      return 'To Do';
  }
}

/**
 * Builds a strictly non-clinical Jira Task payload.
 * NEVER includes patient names, emails, clinical notes, instructions, or AI summaries.
 */
export function buildNonClinicalJiraFields(
  followUp: Pick<FollowUp, 'id' | 'due_date' | 'status'>,
  patientCarebridgeId: string
): JiraTaskFields {
  const lines = [
    `CareBridge Follow-up ID: ${followUp.id}`,
    `Patient CareBridge ID: ${patientCarebridgeId}`,
    `Operational Status: ${followUp.status}${followUp.status === 'overdue' ? ' (OVERDUE — due date passed)' : ''}`,
  ];

  if (env.FRONTEND_URL) {
    const dashboardUrl = `${env.FRONTEND_URL.replace(/\/+$/, '')}/doctor/follow-ups`;
    lines.push(`CareBridge Dashboard: ${dashboardUrl}`);
  }

  return {
    project: { key: env.JIRA_PROJECT_KEY },
    issuetype: { name: 'Task' },
    summary: `CareBridge Follow-up [${patientCarebridgeId}]`,
    ...(followUp.due_date ? { duedate: followUp.due_date } : {}),
    description: {
      type: 'doc',
      version: 1,
      content: lines.map((text) => ({
        type: 'paragraph',
        content: [{ type: 'text', text }],
      })),
    },
  };
}

function getJiraAuthHeader(): string {
  const token = Buffer.from(
    `${env.ATLASSIAN_USER_EMAIL}:${env.ATLASSIAN_API_TOKEN}`,
    'utf8'
  ).toString('base64');
  return `Basic ${token}`;
}

async function jiraFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const baseUrl = env.ATLASSIAN_SITE_URL!.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.JIRA_TIMEOUT_MS);

  try {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        Authorization: getJiraAuthHeader(),
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(options.headers ?? {}),
      },
      signal: controller.signal,
    });

    if (res.status === 204) {
      return undefined as T;
    }

    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const detail =
        (body && typeof body === 'object' && 'errorMessages' in body && Array.isArray(body.errorMessages)
          ? body.errorMessages.join('; ')
          : null) || `Jira API returned HTTP ${res.status}`;
      throw new Error(detail);
    }

    return body as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Jira API request timed out after ${env.JIRA_TIMEOUT_MS}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function createJiraIssue(
  fields: JiraTaskFields
): Promise<{ id: string; key: string }> {
  return jiraFetch<{ id: string; key: string }>('/rest/api/3/issue', {
    method: 'POST',
    body: JSON.stringify({ fields }),
  });
}

export async function updateJiraIssue(issueKey: string, fields: JiraTaskFields): Promise<void> {
  await jiraFetch<void>(`/rest/api/3/issue/${encodeURIComponent(issueKey)}`, {
    method: 'PUT',
    body: JSON.stringify({
      fields: {
        summary: fields.summary,
        duedate: fields.duedate ?? null,
        description: fields.description,
      },
    }),
  });
}

export async function getJiraIssueStatus(
  issueKey: string
): Promise<{ statusName: string; duedate: string | null }> {
  const data = await jiraFetch<{
    fields?: { status?: { name?: string }; duedate?: string | null };
  }>(`/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=status,duedate`, {
    method: 'GET',
  });

  return {
    statusName: data.fields?.status?.name ?? 'Unknown',
    duedate: data.fields?.duedate ?? null,
  };
}

export async function transitionJiraIssueStatus(
  issueKey: string,
  targetStatus: JiraTargetStatus
): Promise<boolean> {
  const data = await jiraFetch<{
    transitions?: Array<{ id: string; name: string; to?: { name?: string } }>;
  }>(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/transitions`, {
    method: 'GET',
  });

  const targetLower = targetStatus.toLowerCase();
  const match = (data.transitions ?? []).find(
    (t) =>
      t.to?.name?.toLowerCase() === targetLower || t.name.toLowerCase() === targetLower
  );

  if (!match) {
    return false;
  }

  await jiraFetch<void>(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/transitions`, {
    method: 'POST',
    body: JSON.stringify({ transition: { id: match.id } }),
  });
  return true;
}

async function upsertSyncLink(
  followUpId: string,
  patch: Partial<Omit<AtlassianSyncLink, 'id' | 'resource_type' | 'resource_id' | 'atlassian_product'>>
) {
  await supabaseAdmin.from('atlassian_sync_links').upsert(
    {
      resource_type: 'follow_up',
      resource_id: followUpId,
      atlassian_product: 'jira',
      ...patch,
    },
    { onConflict: 'resource_type,resource_id,atlassian_product' }
  );
}

/**
 * Idempotently synchronizes a single CareBridge follow-up record to Jira.
 * Never throws; records sync_status ('synced' | 'failed') in atlassian_sync_links.
 */
export async function syncFollowUpToJira(followUpId: string): Promise<JiraSyncResult> {
  const { data: existingLink } = await supabaseAdmin
    .from('atlassian_sync_links')
    .select('*')
    .eq('resource_type', 'follow_up')
    .eq('resource_id', followUpId)
    .eq('atlassian_product', 'jira')
    .maybeSingle<AtlassianSyncLink>();

  const currentRetries = existingLink?.retry_count ?? 0;

  if (!isJiraConfigured()) {
    const message = 'Jira credentials not configured';
    await upsertSyncLink(followUpId, {
      sync_status: 'failed',
      retry_count: currentRetries + 1,
      last_error: message,
    });
    return { synced: false, sync_status: 'failed', error: message };
  }

  try {
    const { data: followUp, error: fuError } = await supabaseAdmin
      .from('follow_ups')
      .select(
        `
        id,
        due_date,
        status,
        patient:profiles!follow_ups_patient_id_fkey (
          carebridge_id
        )
      `
      )
      .eq('id', followUpId)
      .maybeSingle<{
        id: string;
        due_date: string | null;
        status: FollowUpStatus;
        patient: { carebridge_id: string } | null;
      }>();

    if (fuError || !followUp || !followUp.patient?.carebridge_id) {
      throw new Error('Follow-up or patient CareBridge ID not found');
    }

    const fields = buildNonClinicalJiraFields(followUp, followUp.patient.carebridge_id);
    const targetJiraStatus = mapCareBridgeStatusToJira(followUp.status);

    let externalId = existingLink?.external_id ?? null;
    let externalKey = existingLink?.external_key ?? null;

    if (externalKey) {
      await updateJiraIssue(externalKey, fields);
    } else {
      const created = await createJiraIssue(fields);
      externalId = created.id;
      externalKey = created.key;
    }

    await transitionJiraIssueStatus(externalKey, targetJiraStatus);

    const now = new Date().toISOString();
    await upsertSyncLink(followUpId, {
      external_id: externalId,
      external_key: externalKey,
      sync_status: 'synced',
      last_synced_at: now,
      last_error: null,
    });

    logger.info('Synchronized follow-up to Jira', {
      followUpId,
      externalKey,
      targetJiraStatus,
    });

    return {
      synced: true,
      external_id: externalId,
      external_key: externalKey,
      sync_status: 'synced',
    };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Unknown Jira sync error';
    await upsertSyncLink(followUpId, {
      external_id: existingLink?.external_id ?? null,
      external_key: existingLink?.external_key ?? null,
      sync_status: 'failed',
      retry_count: currentRetries + 1,
      last_error: errorMessage.slice(0, 500),
    });

    logger.warn('Failed to synchronize follow-up to Jira', {
      followUpId,
      reason: errorMessage,
    });

    return {
      synced: false,
      external_id: existingLink?.external_id ?? null,
      external_key: existingLink?.external_key ?? null,
      sync_status: 'failed',
      error: errorMessage,
    };
  }
}

/**
 * Retries failed Jira follow-up synchronizations up to maxRetries.
 */
export async function retryFailedJiraSyncs(maxRetries = 5): Promise<{
  attempted: number;
  succeeded: number;
  failed: number;
}> {
  const { data: failedLinks } = await supabaseAdmin
    .from('atlassian_sync_links')
    .select('resource_id, retry_count')
    .eq('resource_type', 'follow_up')
    .eq('atlassian_product', 'jira')
    .eq('sync_status', 'failed')
    .lt('retry_count', maxRetries)
    .returns<Array<{ resource_id: string; retry_count: number }>>();

  const links = failedLinks ?? [];
  let succeeded = 0;
  let failed = 0;

  for (const link of links) {
    const res = await syncFollowUpToJira(link.resource_id);
    if (res.synced) {
      succeeded += 1;
    } else {
      failed += 1;
    }
  }

  return {
    attempted: links.length,
    succeeded,
    failed,
  };
}
