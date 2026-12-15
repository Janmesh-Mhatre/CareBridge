import { env } from '../../config/env.js';

export function isAtlassianConfigured(): boolean {
  return Boolean(
    env.ATLASSIAN_SITE_URL && env.ATLASSIAN_USER_EMAIL && env.ATLASSIAN_API_TOKEN
  );
}

export function getAtlassianBaseUrl(): string {
  return (env.ATLASSIAN_SITE_URL ?? '').replace(/\/+$/, '');
}

export function getAtlassianAuthHeader(): string {
  const token = Buffer.from(
    `${env.ATLASSIAN_USER_EMAIL}:${env.ATLASSIAN_API_TOKEN}`,
    'utf8'
  ).toString('base64');
  return `Basic ${token}`;
}

export async function atlassianFetch<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = env.JIRA_TIMEOUT_MS
): Promise<T> {
  const baseUrl = getAtlassianBaseUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        Authorization: getAtlassianAuthHeader(),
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
        (body &&
        typeof body === 'object' &&
        'errorMessages' in body &&
        Array.isArray(body.errorMessages) &&
        body.errorMessages.length > 0
          ? body.errorMessages.join('; ')
          : body && typeof body === 'object' && 'errorMessage' in body
            ? String((body as { errorMessage: unknown }).errorMessage)
            : null) || `Atlassian API returned HTTP ${res.status}`;
      throw new Error(detail);
    }

    return body as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Atlassian API request timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
