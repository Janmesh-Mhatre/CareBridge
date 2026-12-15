import Resolver from '@forge/resolver';
import {
  fetchCareBridgeIssueContext,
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
