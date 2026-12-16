import { fetch } from '@forge/api';

function getConfig() {
  const baseUrl = (process.env.CAREBRIDGE_BACKEND_URL || '').replace(/\/+$/, '');
  const sharedSecret = process.env.CAREBRIDGE_FORGE_SECRET || '';
  return { baseUrl, sharedSecret };
}

export function isBackendConfigured() {
  const { baseUrl, sharedSecret } = getConfig();
  return Boolean(baseUrl && sharedSecret);
}

export async function fetchCareBridgeIssueContext(issueKey) {
  if (!issueKey || typeof issueKey !== 'string') {
    throw new Error('Missing Jira issue key');
  }
  const { baseUrl, sharedSecret } = getConfig();
  if (!baseUrl || !sharedSecret) {
    return {
      configured: false,
      found: false,
      external_key: issueKey,
      message: 'Set CAREBRIDGE_BACKEND_URL and CAREBRIDGE_FORGE_SECRET using forge variables set.',
    };
  }

  const res = await fetch(`${baseUrl}/api/forge/issue-context/${encodeURIComponent(issueKey)}`, {
    method: 'GET',
    headers: {
      'x-carebridge-forge-secret': sharedSecret,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`CareBridge backend returned HTTP ${res.status}`);
  }

  const data = await res.json();
  return { configured: true, ...data };
}

export async function pushJsmStatusToCareBridge(issueKey, statusName) {
  const { baseUrl, sharedSecret } = getConfig();
  if (!baseUrl || !sharedSecret || !issueKey || !statusName) {
    return { skipped: true };
  }

  const res = await fetch(`${baseUrl}/api/forge/jsm-status-sync`, {
    method: 'POST',
    headers: {
      'x-carebridge-forge-secret': sharedSecret,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      external_key: issueKey,
      status_name: statusName,
    }),
  });

  if (!res.ok) {
    throw new Error(`CareBridge JSM sync returned HTTP ${res.status}`);
  }
  return res.json();
}

async function callCareBridgeGet(path, accountId) {
  const { baseUrl, sharedSecret } = getConfig();
  if (!baseUrl || !sharedSecret) {
    return {
      ok: false,
      error: 'CareBridge backend URL or Forge secret is not configured.',
    };
  }

  const headers = {
    'x-carebridge-forge-secret': sharedSecret,
    Accept: 'application/json',
  };
  if (typeof accountId === 'string' && accountId.trim()) {
    headers['x-carebridge-atlassian-account-id'] = accountId.trim();
  }

  let res;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      method: 'GET',
      headers,
    });
  } catch {
    return {
      ok: false,
      error: 'Unable to reach the CareBridge backend service.',
    };
  }

  if (res.status === 401 || res.status === 403) {
    return {
      ok: false,
      error: 'CareBridge backend rejected Forge authentication.',
    };
  }

  if (res.status === 502 || res.status === 503) {
    return {
      ok: false,
      error: 'CareBridge upstream service is temporarily unavailable.',
    };
  }

  if (!res.ok) {
    return {
      ok: false,
      error: `CareBridge backend returned HTTP ${res.status}.`,
    };
  }

  try {
    const data = await res.json();
    if (!data || typeof data !== 'object') {
      return { ok: false, error: 'CareBridge backend returned an invalid response.' };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: 'CareBridge backend returned unreadable JSON.' };
  }
}

export async function fetchOperationalBriefing(accountId) {
  const result = await callCareBridgeGet('/api/forge/operational-briefing', accountId);
  if (!result.ok) {
    return { available: false, error: result.error };
  }
  return {
    available: true,
    scope: result.data.scope || 'aggregate_only',
    audience_scope: result.data.audience_scope || 'patient_and_doctor',
    metrics: result.data.metrics || {
      unanswered_requests: 0,
      requests_waiting_over_24h: 0,
      overdue_follow_ups: 0,
      pending_ai_approvals: 0,
    },
    suggested_knowledge: Array.isArray(result.data.suggested_knowledge)
      ? result.data.suggested_knowledge
      : [],
    dashboard_url: result.data.dashboard_url || null,
  };
}

export async function fetchOperationalGaps(accountId) {
  const result = await callCareBridgeGet('/api/forge/operational-gaps', accountId);
  if (!result.ok) {
    return { available: false, error: result.error };
  }
  return {
    available: true,
    scope: result.data.scope || 'aggregate_only',
    item_level_available: Boolean(result.data.item_level_available),
    reason: result.data.reason || null,
    counts: result.data.counts || {
      unanswered_requests: 0,
      requests_waiting_over_24h: 0,
      overdue_follow_ups: 0,
      pending_ai_approvals: 0,
    },
    items: Array.isArray(result.data.items) ? result.data.items : [],
    dashboard_url: result.data.dashboard_url || null,
  };
}

export async function fetchApprovedKnowledge(query, accountId) {
  const cleanQuery = typeof query === 'string' ? query.trim() : '';
  const path = cleanQuery
    ? `/api/forge/knowledge?q=${encodeURIComponent(cleanQuery)}`
    : '/api/forge/knowledge';
  const result = await callCareBridgeGet(path, accountId);
  if (!result.ok) {
    return { available: false, error: result.error, pages: [] };
  }
  const pages = Array.isArray(result.data.pages) ? result.data.pages : [];
  return {
    available: true,
    space_key: result.data.space_key || 'CCK',
    audience_scope: result.data.audience_scope || 'patient_and_doctor',
    count: pages.length,
    pages: pages.map((p) => ({
      id: p.id,
      title: p.title,
      source: p.source,
      audience: p.audience,
      updated_at: p.updated_at || null,
      url: p.url,
    })),
  };
}
