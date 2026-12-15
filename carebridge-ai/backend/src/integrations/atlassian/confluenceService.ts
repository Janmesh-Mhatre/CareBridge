import { env } from '../../config/env.js';
import type { Role } from '../../types/index.js';
import { AppError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import { atlassianFetch, getAtlassianBaseUrl, isAtlassianConfigured } from './atlassianClient.js';

export interface KnowledgePageSummary {
  id: string;
  title: string;
  space_key: string;
  version: number;
  updated_at: string | null;
  url: string;
  audience: 'patient_and_doctor' | 'doctor_only';
  source: string;
}

export interface KnowledgePageDetail extends KnowledgePageSummary {
  content: string;
}

const PATIENT_APPROVED_TITLES = new Set(['patient education & faqs']);
const DOCTOR_APPROVED_TITLES = new Set([
  'patient education & faqs',
  'follow-up guidelines',
  'clinical communication guidelines',
]);

const CACHE_TTL_MS = 5 * 60 * 1000;

let spaceCache: { key: string; id: string; expiresAt: number } | null = null;
let pagesListCache: { spaceKey: string; pages: KnowledgePageSummary[]; expiresAt: number } | null =
  null;
const pageContentCache = new Map<
  string,
  { version: number; detail: KnowledgePageDetail; expiresAt: number }
>();

export function clearConfluenceCache(): void {
  spaceCache = null;
  pagesListCache = null;
  pageContentCache.clear();
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|h1|h2|h3|h4|div|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function isPageApprovedForRole(title: string, role: Role): boolean {
  const normalized = title.trim().toLowerCase();
  if (role === 'patient') {
    return PATIENT_APPROVED_TITLES.has(normalized);
  }
  return DOCTOR_APPROVED_TITLES.has(normalized);
}

async function resolveSpaceId(): Promise<string> {
  const spaceKey = env.CONFLUENCE_SPACE_KEY;
  if (spaceCache && spaceCache.key === spaceKey && spaceCache.expiresAt > Date.now()) {
    return spaceCache.id;
  }

  const res = await atlassianFetch<{
    results?: Array<{ id: string; key: string; name: string }>;
  }>(`/wiki/api/v2/spaces?keys=${encodeURIComponent(spaceKey)}`, { method: 'GET' });

  const space = res.results?.[0];
  if (!space?.id) {
    throw new AppError(
      `Confluence space ${spaceKey} was not found`,
      404,
      'CONFLUENCE_SPACE_NOT_FOUND'
    );
  }

  spaceCache = { key: spaceKey, id: space.id, expiresAt: Date.now() + CACHE_TTL_MS };
  return space.id;
}

async function fetchAllApprovedPages(): Promise<KnowledgePageSummary[]> {
  const spaceKey = env.CONFLUENCE_SPACE_KEY;
  if (pagesListCache && pagesListCache.spaceKey === spaceKey && pagesListCache.expiresAt > Date.now()) {
    return pagesListCache.pages;
  }

  if (!isAtlassianConfigured()) {
    throw new AppError(
      'Confluence credentials are not configured',
      503,
      'CONFLUENCE_NOT_CONFIGURED'
    );
  }

  const spaceId = await resolveSpaceId();
  const res = await atlassianFetch<{
    results?: Array<{
      id: string;
      title: string;
      status?: string;
      version?: { number?: number; createdAt?: string };
      _links?: { webui?: string };
    }>;
  }>(`/wiki/api/v2/spaces/${encodeURIComponent(spaceId)}/pages?status=current`, {
    method: 'GET',
  });

  const baseUrl = getAtlassianBaseUrl();
  const pages: KnowledgePageSummary[] = (res.results ?? [])
    .filter((p) => DOCTOR_APPROVED_TITLES.has(p.title.trim().toLowerCase()))
    .map((p) => ({
      id: p.id,
      title: p.title,
      space_key: spaceKey,
      version: p.version?.number ?? 1,
      updated_at: p.version?.createdAt ?? null,
      url: p._links?.webui ? `${baseUrl}/wiki${p._links.webui}` : `${baseUrl}/wiki/spaces/${spaceKey}/pages/${p.id}`,
      audience: PATIENT_APPROVED_TITLES.has(p.title.trim().toLowerCase())
        ? 'patient_and_doctor'
        : 'doctor_only',
      source: `Confluence (${spaceKey})`,
    }));

  pagesListCache = { spaceKey, pages, expiresAt: Date.now() + CACHE_TTL_MS };
  return pages;
}

export async function listKnowledgePages(
  role: Role,
  query?: string
): Promise<KnowledgePageSummary[]> {
  try {
    const all = await fetchAllApprovedPages();
    const roleFiltered = all.filter((p) => isPageApprovedForRole(p.title, role));
    const q = query?.trim().toLowerCase();
    if (!q) return roleFiltered;
    return roleFiltered.filter((p) => p.title.toLowerCase().includes(q));
  } catch (err) {
    if (err instanceof AppError) throw err;
    logger.warn('Failed to fetch Confluence knowledge pages', {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    throw new AppError('Confluence knowledge base is temporarily unavailable', 502, 'CONFLUENCE_UNAVAILABLE');
  }
}

export async function getKnowledgePageById(
  role: Role,
  pageId: string
): Promise<KnowledgePageDetail> {
  const cached = pageContentCache.get(pageId);
  if (cached && cached.expiresAt > Date.now()) {
    if (!isPageApprovedForRole(cached.detail.title, role)) {
      throw new ForbiddenError('You do not have permission to view this knowledge page');
    }
    return cached.detail;
  }

  if (!isAtlassianConfigured()) {
    throw new AppError(
      'Confluence credentials are not configured',
      503,
      'CONFLUENCE_NOT_CONFIGURED'
    );
  }

  let raw: {
    id: string;
    title: string;
    spaceId?: string;
    version?: { number?: number; createdAt?: string };
    body?: { storage?: { value?: string } };
    _links?: { webui?: string };
  };

  try {
    raw = await atlassianFetch(
      `/wiki/api/v2/pages/${encodeURIComponent(pageId)}?body-format=storage`,
      { method: 'GET' }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('404')) {
      throw new NotFoundError('Knowledge page not found');
    }
    throw new AppError('Unable to retrieve knowledge page from Confluence', 502, 'CONFLUENCE_UNAVAILABLE');
  }

  if (!isPageApprovedForRole(raw.title, role)) {
    throw new ForbiddenError('You do not have permission to view this knowledge page');
  }

  const baseUrl = getAtlassianBaseUrl();
  const spaceKey = env.CONFLUENCE_SPACE_KEY;
  const detail: KnowledgePageDetail = {
    id: raw.id,
    title: raw.title,
    space_key: spaceKey,
    version: raw.version?.number ?? 1,
    updated_at: raw.version?.createdAt ?? null,
    url: raw._links?.webui ? `${baseUrl}/wiki${raw._links.webui}` : `${baseUrl}/wiki/spaces/${spaceKey}/pages/${raw.id}`,
    audience: PATIENT_APPROVED_TITLES.has(raw.title.trim().toLowerCase())
      ? 'patient_and_doctor'
      : 'doctor_only',
    source: `Confluence (${spaceKey})`,
    content: stripHtmlToText(raw.body?.storage?.value ?? ''),
  };

  pageContentCache.set(pageId, {
    version: detail.version,
    detail,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return detail;
}
