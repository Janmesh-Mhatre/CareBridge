import Resolver from '@forge/resolver';
import {
  fetchApprovedKnowledge,
  fetchCareBridgeIssueContext,
  fetchOperationalBriefing,
  fetchOperationalGaps,
  pushJsmStatusToCareBridge,
} from './carebridgeClient.js';

const resolver = new Resolver();

resolver.define('getIssueContext', async ({ context }) => {
  const issueKey = context?.extension?.issue?.key;
  if (!issueKey) {
    return { found: false, error: 'Unable to determine issue key from Jira context.' };
  }

  try {
    return await fetchCareBridgeIssueContext(issueKey);
  } catch (err) {
    return {
      found: false,
      external_key: issueKey,
      error: err instanceof Error ? err.message : 'Unable to reach CareBridge backend.',
    };
  }
});

export const handler = resolver.getDefinitions();

export async function onIssueUpdated(event) {
  const issueKey = event?.issue?.key;
  const statusName = event?.issue?.fields?.status?.name;
  if (!issueKey || !statusName) return;

  // Only forward JSM (CBP) operational status updates back to CareBridge
  if (!issueKey.startsWith('CBP-')) return;

  try {
    await pushJsmStatusToCareBridge(issueKey, statusName);
  } catch (err) {
    console.warn('CareBridge status sync failed:', err instanceof Error ? err.message : 'unknown');
  }
}

function extractTrustedAccountId(context) {
  const raw = context?.principal?.accountId || context?.accountId;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined;
}

export async function onGetBriefing(_payload, context) {
  return fetchOperationalBriefing(extractTrustedAccountId(context));
}

export async function onGetGaps(_payload, context) {
  return fetchOperationalGaps(extractTrustedAccountId(context));
}

export async function onGetKnowledge(payload, context) {
  const query = typeof payload?.query === 'string' ? payload.query : undefined;
  return fetchApprovedKnowledge(query, extractTrustedAccountId(context));
}
