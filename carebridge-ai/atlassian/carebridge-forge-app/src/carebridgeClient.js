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
