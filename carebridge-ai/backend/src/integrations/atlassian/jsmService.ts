import { env } from '../../config/env.js';
import { supabaseAdmin } from '../../config/supabase.js';
import type { AtlassianSyncLink, RequestStatus } from '../../types/index.js';
import { logger } from '../../utils/logger.js';
import { atlassianFetch, isAtlassianConfigured } from './atlassianClient.js';

export type JsmTargetStatus = 'To Do' | 'In Progress' | 'Done';

export interface JsmSyncResult {
  synced: boolean;
  external_id?: string | null;
  external_key?: string | null;
  sync_status: 'synced' | 'failed';
  error?: string;
}

export function isJsmConfigured(): boolean {
  return Boolean(
    isAtlassianConfigured() && env.JSM_SERVICE_DESK_ID && env.JSM_REQUEST_TYPE_ID
  );
}

/**
 * Maps CareBridge patient request status to JSM CBP workflow statuses.
 */
export function mapCareBridgeRequestStatusToJsm(status: RequestStatus): JsmTargetStatus {
  switch (status) {
    case 'in_progress':
    case 'answered':
      return 'In Progress';
    case 'resolved':
      return 'Done';
    case 'new':
    default:
      return 'To Do';
  }
}

/**
 * Maps JSM workflow status names back to CareBridge operational statuses.
 */
export function mapJsmStatusToCareBridge(jsmStatusName: string): RequestStatus | null {
  const normalized = jsmStatusName.trim().toLowerCase();
  if (normalized === 'to do' || normalized === 'open' || normalized === 'reopened') {
    return 'new';
  }
  if (
    normalized === 'in progress' ||
    normalized === 'work in progress' ||
    normalized === 'pending'
  ) {
    return 'in_progress';
  }
  if (normalized === 'done' || normalized === 'resolved') {
    return 'resolved';
  }
  return null;
}

/**
 * Builds a strictly non-clinical JSM Service Desk request payload.
 * NEVER sends patient names, emails, subjects, messages, or clinical notes.
 */
export function buildNonClinicalJsmDescription(params: {
  requestId: string;
  patientCarebridgeId: string;
  category: string;
  status: RequestStatus;
  assigneeCarebridgeId?: string | null;
  createdAt: string;
}): string {
  const lines = [
    `CareBridge Request ID: ${params.requestId}`,
    `Patient CareBridge ID: ${params.patientCarebridgeId}`,
    `Category: ${params.category}`,
    `Operational Status: ${params.status}`,
    `Assigned Doctor CareBridge ID: ${params.assigneeCarebridgeId || 'Unassigned'}`,
    `Created At: ${params.createdAt}`,
  ];
  if (env.FRONTEND_URL) {
    lines.push(`CareBridge Inbox: ${env.FRONTEND_URL.replace(/\/+$/, '')}/doctor/inbox`);
  }
  return lines.join('\n');
}

async function createJsmRequest(
  summary: string,
  description: string
): Promise<{ issueId: string; issueKey: string }> {
  return atlassianFetch<{ issueId: string; issueKey: string }>('/rest/servicedeskapi/request', {
    method: 'POST',
    body: JSON.stringify({
      serviceDeskId: env.JSM_SERVICE_DESK_ID,
      requestTypeId: env.JSM_REQUEST_TYPE_ID,
      requestFieldValues: {
        summary,
        description,
      },
    }),
  });
}

async function updateJsmIssueDescription(
  issueKey: string,
  summary: string,
  descriptionText: string
): Promise<void> {
  await atlassianFetch<void>(`/rest/api/3/issue/${encodeURIComponent(issueKey)}`, {
    method: 'PUT',
    body: JSON.stringify({
      fields: {
        summary,
        description: {
          type: 'doc',
          version: 1,
          content: descriptionText.split('\n').map((text) => ({
            type: 'paragraph',
            content: [{ type: 'text', text }],
          })),
        },
      },
    }),
  });
}

async function transitionJsmIssueStatus(
  issueKey: string,
  targetStatus: JsmTargetStatus
): Promise<boolean> {
  const data = await atlassianFetch<{
    transitions?: Array<{ id: string; name: string; to?: { name?: string } }>;
  }>(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/transitions`, {
    method: 'GET',
  });

  const targetLower = targetStatus.toLowerCase();
  const match = (data.transitions ?? []).find(
    (t) => t.to?.name?.toLowerCase() === targetLower || t.name.toLowerCase() === targetLower
  );

  if (!match) {
    return false;
  }

  await atlassianFetch<void>(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/transitions`, {
    method: 'POST',
    body: JSON.stringify({ transition: { id: match.id } }),
  });
  return true;
}

async function upsertJsmSyncLink(
  requestId: string,
  patch: Partial<Omit<AtlassianSyncLink, 'id' | 'resource_type' | 'resource_id' | 'atlassian_product'>>
) {
  await supabaseAdmin.from('atlassian_sync_links').upsert(
    {
      resource_type: 'patient_request',
      resource_id: requestId,
      atlassian_product: 'jsm',
      ...patch,
    },
    { onConflict: 'resource_type,resource_id,atlassian_product' }
  );
}

/**
 * Idempotently synchronizes a CareBridge patient request to JSM (project CBP).
 * Never throws; records sync_status ('synced' | 'failed') in atlassian_sync_links.
 */
export async function syncPatientRequestToJsm(requestId: string): Promise<JsmSyncResult> {
  const { data: existingLink } = await supabaseAdmin
    .from('atlassian_sync_links')
    .select('*')
    .eq('resource_type', 'patient_request')
    .eq('resource_id', requestId)
    .eq('atlassian_product', 'jsm')
    .maybeSingle<AtlassianSyncLink>();

  const currentRetries = existingLink?.retry_count ?? 0;

  if (!isJsmConfigured()) {
    const message = 'JSM credentials or service desk configuration missing';
    await upsertJsmSyncLink(requestId, {
      sync_status: 'failed',
      retry_count: currentRetries + 1,
      last_error: message,
    });
    return { synced: false, sync_status: 'failed', error: message };
  }

  try {
    const { data: reqRow, error: reqErr } = await supabaseAdmin
      .from('patient_requests')
      .select(
        `
        id,
        category,
        status,
        created_at,
        patient:profiles!patient_requests_patient_id_fkey (
          carebridge_id
        ),
        assignee:profiles!patient_requests_assigned_to_fkey (
          carebridge_id
        )
      `
      )
      .eq('id', requestId)
      .maybeSingle<{
        id: string;
        category: string;
        status: RequestStatus;
        created_at: string;
        patient: { carebridge_id: string } | null;
        assignee: { carebridge_id: string } | null;
      }>();

    if (reqErr || !reqRow || !reqRow.patient?.carebridge_id) {
      throw new Error('Patient request or CareBridge ID not found');
    }

    const summary = `CareBridge Patient Request [${reqRow.patient.carebridge_id}]`;
    const description = buildNonClinicalJsmDescription({
      requestId: reqRow.id,
      patientCarebridgeId: reqRow.patient.carebridge_id,
      category: reqRow.category,
      status: reqRow.status,
      assigneeCarebridgeId: reqRow.assignee?.carebridge_id ?? null,
      createdAt: reqRow.created_at,
    });

    const targetStatus = mapCareBridgeRequestStatusToJsm(reqRow.status);

    let externalId = existingLink?.external_id ?? null;
    let externalKey = existingLink?.external_key ?? null;

    if (externalKey) {
      await updateJsmIssueDescription(externalKey, summary, description);
    } else {
      const created = await createJsmRequest(summary, description);
      externalId = created.issueId;
      externalKey = created.issueKey;
    }

    await transitionJsmIssueStatus(externalKey, targetStatus);

    const now = new Date().toISOString();
    await upsertJsmSyncLink(requestId, {
      external_id: externalId,
      external_key: externalKey,
      sync_status: 'synced',
      last_synced_at: now,
      last_error: null,
    });

    logger.info('Synchronized patient request to JSM', {
      requestId,
      externalKey,
      targetStatus,
    });

    return {
      synced: true,
      external_id: externalId,
      external_key: externalKey,
      sync_status: 'synced',
    };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Unknown JSM sync error';
    await upsertJsmSyncLink(requestId, {
      external_id: existingLink?.external_id ?? null,
      external_key: existingLink?.external_key ?? null,
      sync_status: 'failed',
      retry_count: currentRetries + 1,
      last_error: errorMessage.slice(0, 500),
    });

    logger.warn('Failed to synchronize patient request to JSM', {
      requestId,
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
 * Loop-safe inbound status synchronization from JSM/Forge.
 * Never overwrites patient messages or clinical records, and never triggers outbound JSM sync back.
 */
export async function handleExternalJsmStatusSync(
  externalKey: string,
  jsmStatusName: string
): Promise<{ updated: boolean; status?: RequestStatus; reason?: string }> {
  const mappedStatus = mapJsmStatusToCareBridge(jsmStatusName);
  if (!mappedStatus) {
    return { updated: false, reason: 'Unsupported JSM status' };
  }

  const { data: link } = await supabaseAdmin
    .from('atlassian_sync_links')
    .select('resource_id')
    .eq('atlassian_product', 'jsm')
    .eq('resource_type', 'patient_request')
    .eq('external_key', externalKey)
    .maybeSingle<{ resource_id: string }>();

  if (!link) {
    return { updated: false, reason: 'Sync link not found' };
  }

  const { data: reqRow } = await supabaseAdmin
    .from('patient_requests')
    .select('id, status')
    .eq('id', link.resource_id)
    .maybeSingle<{ id: string; status: RequestStatus }>();

  if (!reqRow) {
    return { updated: false, reason: 'Patient request not found' };
  }

  // Loop prevention: if CareBridge already has the mapped status (or is 'answered' and JSM sent 'In Progress'), skip
  if (
    reqRow.status === mappedStatus ||
    (reqRow.status === 'answered' && mappedStatus === 'in_progress')
  ) {
    return { updated: false, status: reqRow.status, reason: 'Status already synchronized' };
  }

  const now = new Date().toISOString();
  await supabaseAdmin
    .from('patient_requests')
    .update({
      status: mappedStatus,
      resolved_at: mappedStatus === 'resolved' ? now : null,
      updated_at: now,
    })
    .eq('id', reqRow.id);

  await supabaseAdmin.from('request_status_history').insert({
    request_id: reqRow.id,
    previous_status: reqRow.status,
    new_status: mappedStatus,
    changed_by: null,
  });

  await upsertJsmSyncLink(reqRow.id, {
    sync_status: 'synced',
    last_synced_at: now,
    last_error: null,
  });

  return { updated: true, status: mappedStatus };
}

export async function retryFailedJsmSyncs(maxRetries = 5): Promise<{
  attempted: number;
  succeeded: number;
  failed: number;
}> {
  const { data: failedLinks } = await supabaseAdmin
    .from('atlassian_sync_links')
    .select('resource_id, retry_count')
    .eq('resource_type', 'patient_request')
    .eq('atlassian_product', 'jsm')
    .eq('sync_status', 'failed')
    .lt('retry_count', maxRetries)
    .returns<Array<{ resource_id: string; retry_count: number }>>();

  const links = failedLinks ?? [];
  let succeeded = 0;
  let failed = 0;

  for (const link of links) {
    const res = await syncPatientRequestToJsm(link.resource_id);
    if (res.synced) succeeded += 1;
    else failed += 1;
  }

  return { attempted: links.length, succeeded, failed };
}
