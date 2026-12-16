import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const DOC1_ID = '11111111-1111-4111-8111-111111111111';
const DOC2_ID = '22222222-2222-4222-8222-222222222222';
const PAT1_ID = '33333333-3333-4333-8333-333333333333';

const profiles = new Map<string, Record<string, unknown>>();
let requests: Array<Record<string, unknown>> = [];
let followUps: Array<Record<string, unknown>> = [];
let aiDrafts: Array<Record<string, unknown>> = [];
let messages: Array<Record<string, unknown>> = [];
let syncLinks: Array<Record<string, unknown>> = [];
let statusHistory: Array<Record<string, unknown>> = [];
const relationships = [
  { id: 'r-1', doctor_id: DOC1_ID, patient_id: PAT1_ID, relationship_status: 'active' },
];

function makeQueryBuilder(table: string) {
  const filters: Record<string, unknown> = {};
  const inFilters: Record<string, unknown[]> = {};
  let ltFilter: { col: string; val: number } | null = null;
  let insertPayload: Record<string, unknown> | null = null;
  let updatePayload: Record<string, unknown> | null = null;
  let upsertPayload: Record<string, unknown> | null = null;

  const builder: Record<string, unknown> = {
    select: () => builder,
    eq: (col: string, val: unknown) => {
      filters[col] = val;
      return builder;
    },
    in: (col: string, vals: unknown[]) => {
      inFilters[col] = vals;
      return builder;
    },
    lt: (col: string, val: number) => {
      ltFilter = { col, val };
      return builder;
    },
    order: () => builder,
    limit: () => builder,
    returns: () => execute(),
    insert: (payload: Record<string, unknown>) => {
      insertPayload = payload;
      return builder;
    },
    update: (payload: Record<string, unknown>) => {
      updatePayload = payload;
      return builder;
    },
    upsert: (payload: Record<string, unknown>) => {
      upsertPayload = payload;
      return builder;
    },
    single: async () => {
      const res = await execute();
      if (Array.isArray(res.data)) {
        return { data: res.data[0] ?? null, error: res.data[0] ? null : { message: 'Not found' } };
      }
      return res;
    },
    maybeSingle: async () => {
      const res = await execute();
      if (Array.isArray(res.data)) {
        return { data: res.data[0] ?? null, error: null };
      }
      return res;
    },
    then: (resolve: (value: { data: unknown; error: unknown }) => void) => {
      execute().then(resolve);
    },
  };

  async function execute(): Promise<{ data: unknown; error: unknown }> {
    if (table === 'audit_logs' && insertPayload) {
      return { data: { id: 'audit-1' }, error: null };
    }

    if (table === 'profiles') {
      const allProfiles = Array.from(profiles.values());
      if (updatePayload) {
        const target = allProfiles.find(
          (p) =>
            (!filters.id || p.id === filters.id) &&
            (!filters.carebridge_id || p.carebridge_id === filters.carebridge_id)
        );
        if (!target) return { data: null, error: { message: 'Not found' } };
        if (
          updatePayload.atlassian_account_id &&
          allProfiles.some(
            (p) => p.id !== target.id && p.atlassian_account_id === updatePayload!.atlassian_account_id
          )
        ) {
          return { data: null, error: { code: '23505', message: 'Duplicate atlassian_account_id' } };
        }
        Object.assign(target, updatePayload);
        return { data: target, error: null };
      }
      return {
        data: allProfiles.filter(
          (p) =>
            (!filters.id || p.id === filters.id) &&
            (!filters.carebridge_id || p.carebridge_id === filters.carebridge_id) &&
            (!filters.atlassian_account_id || p.atlassian_account_id === filters.atlassian_account_id)
        ),
        error: null,
      };
    }

    if (table === 'doctor_patient_relationships') {
      return {
        data: relationships.filter(
          (r) =>
            (!filters.doctor_id || r.doctor_id === filters.doctor_id) &&
            (!filters.patient_id || r.patient_id === filters.patient_id) &&
            (!filters.relationship_status || r.relationship_status === filters.relationship_status)
        ),
        error: null,
      };
    }

    if (table === 'patient_requests') {
      if (insertPayload) {
        const created = {
          id: `77777777-7777-4777-8777-${String(requests.length + 1).padStart(12, '0')}`,
          ...insertPayload,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          resolved_at: null,
          patient: profiles.get(String(insertPayload.patient_id)) ?? null,
          assignee: null,
          consultation: null,
        };
        requests.unshift(created);
        return { data: created, error: null };
      }
      if (updatePayload) {
        const target = requests.find((r) => r.id === filters.id);
        if (!target) return { data: null, error: { message: 'Not found' } };
        Object.assign(target, updatePayload, { updated_at: new Date().toISOString() });
        return { data: target, error: null };
      }
      return {
        data: requests
          .filter((r) => {
            if (filters.id && r.id !== filters.id) return false;
            if (inFilters.patient_id && !inFilters.patient_id.includes(r.patient_id)) return false;
            if (inFilters.status && !inFilters.status.includes(r.status)) return false;
            return true;
          })
          .map((r) => ({
            ...r,
            patient: profiles.get(String(r.patient_id)) ?? null,
          })),
        error: null,
      };
    }

    if (table === 'request_messages' && insertPayload) {
      const created = {
        id: `88888888-8888-4888-8888-${String(messages.length + 1).padStart(12, '0')}`,
        ...insertPayload,
        created_at: new Date().toISOString(),
        sender: profiles.get(String(insertPayload.sender_id)) ?? null,
      };
      messages.push(created);
      return { data: created, error: null };
    }

    if (table === 'request_status_history' && insertPayload) {
      statusHistory.push({ id: `hist-${statusHistory.length + 1}`, ...insertPayload });
      return { data: statusHistory[statusHistory.length - 1], error: null };
    }

    if (table === 'atlassian_sync_links') {
      if (upsertPayload) {
        const existing = syncLinks.find(
          (l) =>
            l.resource_type === upsertPayload!.resource_type &&
            l.resource_id === upsertPayload!.resource_id &&
            l.atlassian_product === upsertPayload!.atlassian_product
        );
        if (existing) {
          Object.assign(existing, upsertPayload, { updated_at: new Date().toISOString() });
          return { data: existing, error: null };
        }
        const created = {
          id: `sync-${syncLinks.length + 1}`,
          retry_count: 0,
          ...upsertPayload,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        syncLinks.push(created);
        return { data: created, error: null };
      }
      return {
        data: syncLinks.filter((l) => {
          if (filters.resource_type && l.resource_type !== filters.resource_type) return false;
          if (filters.resource_id && l.resource_id !== filters.resource_id) return false;
          if (filters.atlassian_product && l.atlassian_product !== filters.atlassian_product) return false;
          if (filters.external_key && l.external_key !== filters.external_key) return false;
          if (filters.sync_status && l.sync_status !== filters.sync_status) return false;
          if (ltFilter && Number(l[ltFilter.col] ?? 0) >= ltFilter.val) return false;
          return true;
        }),
        error: null,
      };
    }

    if (table === 'follow_ups') {
      return {
        data: followUps
          .filter((f) => {
            if (filters.doctor_id && f.doctor_id !== filters.doctor_id) return false;
            if (filters.status && f.status !== filters.status) return false;
            return true;
          })
          .map((f) => ({
            ...f,
            patient: profiles.get(String(f.patient_id)) ?? null,
          })),
        error: null,
      };
    }

    if (table === 'consultation_ai_drafts') {
      return {
        data: aiDrafts.filter((d) => {
          if (filters.doctor_id && d.doctor_id !== filters.doctor_id) return false;
          if (filters.approval_status && d.approval_status !== filters.approval_status) return false;
          return true;
        }),
        error: null,
      };
    }

    return { data: [], error: null };
  }

  return builder;
}

function makeMockClient() {
  return {
    from: (table: string) => makeQueryBuilder(table),
    auth: {
      getUser: async (token: string) => {
        if (token === 'token-doc1') return { data: { user: { id: DOC1_ID } }, error: null };
        if (token === 'token-pat1') return { data: { user: { id: PAT1_ID } }, error: null };
        return { data: { user: null }, error: { message: 'Invalid JWT' } };
      },
    },
  };
}

vi.mock('../../backend/src/config/supabase.js', () => ({
  supabaseAdmin: makeMockClient(),
  createSupabaseUserClient: () => makeMockClient(),
}));

import { env } from '../../backend/src/config/env.js';
import { createApp } from '../../backend/src/app.js';
import { clearConfluenceCache } from '../../backend/src/integrations/atlassian/confluenceService.js';

const app = createApp();
let server: http.Server;
let baseUrl = '';

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

async function apiRequest(
  method: string,
  path: string,
  options: { body?: unknown; token?: string; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

beforeEach(() => {
  clearConfluenceCache();
  profiles.clear();
  profiles.set(DOC1_ID, {
    id: DOC1_ID,
    carebridge_id: 'CB-DOC-1001',
    full_name: 'Dr. Aarav Sharma',
    role: 'doctor',
  });
  profiles.set(PAT1_ID, {
    id: PAT1_ID,
    carebridge_id: 'CB-PAT-2001',
    full_name: 'Rahul Verma',
    role: 'patient',
  });
  requests = [];
  followUps = [];
  aiDrafts = [];
  messages = [];
  syncLinks = [];
  statusHistory = [];

  (env as { ATLASSIAN_SITE_URL?: string }).ATLASSIAN_SITE_URL = 'https://carebridge-test.atlassian.net';
  (env as { ATLASSIAN_USER_EMAIL?: string }).ATLASSIAN_USER_EMAIL = 'bot@carebridge.test';
  (env as { ATLASSIAN_API_TOKEN?: string }).ATLASSIAN_API_TOKEN = 'test-atlassian-token';
  (env as { JSM_SERVICE_DESK_ID?: string }).JSM_SERVICE_DESK_ID = '1';
  (env as { JSM_REQUEST_TYPE_ID?: string }).JSM_REQUEST_TYPE_ID = '2';
  (env as { CONFLUENCE_SPACE_KEY: string }).CONFLUENCE_SPACE_KEY = 'CCK';
  (env as { FORGE_SHARED_SECRET?: string }).FORGE_SHARED_SECRET = 'test-forge-shared-secret-1234';
  (env as { DOCTOR_PROVISION_SECRET?: string }).DOCTOR_PROVISION_SECRET =
    'test-doctor-provision-secret-1234';
});

describe('CareBridge Phase 5B/5C/5D Atlassian Integrations', () => {
  it('Phase 5B JSM: creates non-clinical JSM request, prevents duplicates, handles failure/retry, and avoids sync loops', async () => {
    let jsmCreateCount = 0;
    let shouldFailJsm = false;
    const jsmBodies: string[] = [];
    const realFetch = globalThis.fetch;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('atlassian.net')) {
        if (shouldFailJsm) {
          return new Response(JSON.stringify({ errorMessage: 'JSM unavailable' }), { status: 503 });
        }
        const method = init?.method ?? 'GET';
        const body = typeof init?.body === 'string' ? init.body : '';
        if (method === 'POST' && url.endsWith('/rest/servicedeskapi/request')) {
          jsmCreateCount += 1;
          jsmBodies.push(body);
          return new Response(JSON.stringify({ issueId: '20011', issueKey: 'CBP-11' }), {
            status: 201,
          });
        }
        if (method === 'GET' && url.endsWith('/transitions')) {
          return new Response(
            JSON.stringify({
              transitions: [
                { id: '11', name: 'To Do', to: { name: 'To Do' } },
                { id: '21', name: 'In Progress', to: { name: 'In Progress' } },
                { id: '31', name: 'Done', to: { name: 'Done' } },
              ],
            }),
            { status: 200 }
          );
        }
        return new Response(null, { status: 204 });
      }
      return realFetch(input, init);
    }) as typeof fetch;

    try {
      // 1. Patient creates request -> creates 1 JSM request with zero PHI/messages
      const created = await apiRequest('POST', '/api/requests', {
        token: 'token-pat1',
        body: {
          subject: 'Severe headache after dosage',
          category: 'Consultation clarification',
          message: 'Private clinical message that must NEVER go to JSM.',
        },
      });
      expect(created.status).toBe(201);
      expect(jsmCreateCount).toBe(1);
      expect(jsmBodies[0]).toContain('CareBridge Patient Request [CB-PAT-2001]');
      expect(jsmBodies[0]).not.toContain('Rahul Verma');
      expect(jsmBodies[0]).not.toContain('Severe headache');
      expect(jsmBodies[0]).not.toContain('Private clinical message');
      expect(syncLinks[0].external_key).toBe('CBP-11');
      expect(syncLinks[0].sync_status).toBe('synced');

      // 2. Doctor updates status -> updates CBP-11, no duplicate creation
      const reqId = created.body.request.id;
      const upd = await apiRequest('PATCH', `/api/requests/${reqId}/status`, {
        token: 'token-doc1',
        body: { status: 'in_progress' },
      });
      expect(upd.status).toBe(200);
      expect(jsmCreateCount).toBe(1);

      // 3. Inbound JSM status sync from Forge updates CareBridge without triggering outbound loop
      const inbound = await apiRequest('POST', '/api/forge/jsm-status-sync', {
        headers: { 'x-carebridge-forge-secret': 'test-forge-shared-secret-1234' },
        body: { external_key: 'CBP-11', status_name: 'Done' },
      });
      expect(inbound.status).toBe(200);
      expect(inbound.body).toEqual({ updated: true, status: 'resolved' });

      // Repeated inbound sync with same status is a no-op
      const inboundRepeat = await apiRequest('POST', '/api/forge/jsm-status-sync', {
        headers: { 'x-carebridge-forge-secret': 'test-forge-shared-secret-1234' },
        body: { external_key: 'CBP-11', status_name: 'Done' },
      });
      expect(inboundRepeat.status).toBe(200);
      expect(inboundRepeat.body.updated).toBe(false);

      // 4. Failed JSM sync on new request is recorded and recovered via retry
      shouldFailJsm = true;
      const failedReq = await apiRequest('POST', '/api/requests', {
        token: 'token-pat1',
        body: {
          subject: 'Follow-up lab timing',
          category: 'Test/report-related question',
          message: 'When should I do the lab test?',
        },
      });
      expect(failedReq.status).toBe(201);
      const failedLink = syncLinks.find((l) => l.resource_id === failedReq.body.request.id);
      expect(failedLink?.sync_status).toBe('failed');

      shouldFailJsm = false;
      const retry = await apiRequest('POST', '/api/doctor/requests/sync-retry', {
        token: 'token-doc1',
      });
      expect(retry.status).toBe(200);
      expect(retry.body).toEqual({ attempted: 1, succeeded: 1, failed: 0 });
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('Phase 5C Forge: enforces Forge auth secret and returns only non-clinical operational context', async () => {
    requests.push({
      id: '77777777-7777-4777-8777-000000000001',
      patient_id: PAT1_ID,
      subject: 'Private subject',
      category: 'Follow-up question',
      status: 'new',
    });
    syncLinks.push({
      id: 'sync-1',
      resource_type: 'patient_request',
      resource_id: '77777777-7777-4777-8777-000000000001',
      atlassian_product: 'jsm',
      external_id: '20011',
      external_key: 'CBP-11',
      sync_status: 'synced',
      last_synced_at: '2026-12-15T10:00:00.000Z',
      last_error: null,
    });

    const unauth = await apiRequest('GET', '/api/forge/issue-context/CBP-11');
    expect(unauth.status).toBe(401);

    const ok = await apiRequest('GET', '/api/forge/issue-context/CBP-11', {
      headers: { 'x-carebridge-forge-secret': 'test-forge-shared-secret-1234' },
    });
    expect(ok.status).toBe(200);
    expect(ok.body.found).toBe(true);
    expect(ok.body.carebridge_id).toBe('CB-PAT-2001');
    expect(ok.body.operational_status).toBe('new');
    expect(JSON.stringify(ok.body)).not.toContain('Rahul Verma');
    expect(JSON.stringify(ok.body)).not.toContain('Private subject');
  });

  it('Phase 5D Confluence & Operational Briefing: enforces role filtering and handles unavailable pages', async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/wiki/api/v2/spaces?keys=CCK')) {
        return new Response(JSON.stringify({ results: [{ id: '360452', key: 'CCK' }] }), {
          status: 200,
        });
      }
      if (url.includes('/wiki/api/v2/spaces/360452/pages')) {
        return new Response(
          JSON.stringify({
            results: [
              { id: '131100', title: 'Patient Education & FAQs', version: { number: 1 } },
              { id: '589825', title: 'Follow-up Guidelines', version: { number: 1 } },
              { id: '360525', title: 'Template - Project plan', version: { number: 1 } },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/wiki/api/v2/pages/589825')) {
        return new Response(
          JSON.stringify({
            id: '589825',
            title: 'Follow-up Guidelines',
            version: { number: 1 },
            body: { storage: { value: '<p>Doctor follow-up protocol.</p>' } },
          }),
          { status: 200 }
        );
      }
      if (url.includes('/wiki/api/v2/pages/131100')) {
        return new Response(
          JSON.stringify({
            id: '131100',
            title: 'Patient Education & FAQs',
            version: { number: 1 },
            body: { storage: { value: '<p>General clinic FAQ.</p>' } },
          }),
          { status: 200 }
        );
      }
      return realFetch(input, init);
    }) as typeof fetch;

    try {
      // Patient sees only Patient Education & FAQs (not doctor guidelines or templates)
      const patPages = await apiRequest('GET', '/api/knowledge/pages', { token: 'token-pat1' });
      expect(patPages.status).toBe(200);
      expect(patPages.body.pages).toHaveLength(1);
      expect(patPages.body.pages[0].title).toBe('Patient Education & FAQs');
      expect(patPages.body.pages[0].source).toBe('Confluence (CCK)');

      // Patient cannot access doctor-only guideline page directly
      const patForbidden = await apiRequest('GET', '/api/knowledge/pages/589825', {
        token: 'token-pat1',
      });
      expect(patForbidden.status).toBe(403);

      // Doctor sees both approved CCK pages (excluding Template - Project plan)
      const docPages = await apiRequest('GET', '/api/knowledge/pages', { token: 'token-doc1' });
      expect(docPages.status).toBe(200);
      expect(docPages.body.pages).toHaveLength(2);

      // Doctor operational briefing reports rovo_direct_api: false and non-clinical counts
      const briefing = await apiRequest('GET', '/api/doctor/intelligence/briefing', {
        token: 'token-doc1',
      });
      expect(briefing.status).toBe(200);
      expect(briefing.body.provider_status.rovo_direct_api).toBe(false);
      expect(briefing.body.suggested_knowledge).toHaveLength(2);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('Phase 6 Forge Rovo Actions: enforces Forge secret, prevents cross-doctor gap leakage, and filters CCK knowledge', async () => {
    const nowIso = new Date().toISOString();
    requests.push({
      id: '77777777-7777-4777-8777-000000000010',
      patient_id: PAT1_ID,
      subject: 'Confidential patient question text',
      category: 'Follow-up question',
      status: 'new',
      created_at: nowIso,
    });
    followUps.push(
      {
        id: 'fu-doc1',
        doctor_id: DOC1_ID,
        patient_id: PAT1_ID,
        status: 'overdue',
        due_date: '2026-12-01',
        created_at: nowIso,
      },
      {
        id: 'fu-doc2',
        doctor_id: DOC2_ID,
        patient_id: PAT1_ID,
        status: 'overdue',
        due_date: '2026-12-02',
        created_at: nowIso,
      }
    );
    aiDrafts.push(
      {
        id: 'draft-doc1',
        doctor_id: DOC1_ID,
        consultation_id: 'cons-1',
        approval_status: 'draft',
        created_at: nowIso,
      },
      {
        id: 'draft-doc2',
        doctor_id: DOC2_ID,
        consultation_id: 'cons-2',
        approval_status: 'draft',
        created_at: nowIso,
      }
    );

    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/wiki/api/v2/spaces?keys=CCK')) {
        return new Response(JSON.stringify({ results: [{ id: '360452', key: 'CCK' }] }), { status: 200 });
      }
      if (url.includes('/wiki/api/v2/spaces/360452/pages')) {
        return new Response(
          JSON.stringify({
            results: [
              { id: '131100', title: 'Patient Education & FAQs', version: { number: 1 } },
              { id: '589825', title: 'Follow-up Guidelines', version: { number: 1 } },
              { id: '360525', title: 'Template - Project plan', version: { number: 1 } },
            ],
          }),
          { status: 200 }
        );
      }
      return realFetch(input, init);
    }) as typeof fetch;

    try {
      // 1. Missing and invalid Forge shared secret rejected
      expect((await apiRequest('GET', '/api/forge/operational-briefing')).status).toBe(401);
      expect((await apiRequest('GET', '/api/forge/operational-gaps')).status).toBe(401);
      expect((await apiRequest('GET', '/api/forge/knowledge')).status).toBe(401);
      expect(
        (
          await apiRequest('GET', '/api/forge/operational-briefing', {
            headers: { 'x-carebridge-forge-secret': 'wrong-secret-value-1234' },
          })
        ).status
      ).toBe(401);

      const forgeHeaders = { 'x-carebridge-forge-secret': 'test-forge-shared-secret-1234' };

      // 2. Unverified / missing Forge identity context fails closed:
      //    - briefing returns aggregate_only + ONLY patient_and_doctor knowledge
      //    - gaps falls back to aggregate_only (ignores forged query params)
      //    - knowledge returns ONLY patient_and_doctor pages (denies doctor_only)
      const unverifiedBriefing = await apiRequest(
        'GET',
        '/api/forge/operational-briefing?atlassian_account_id=acct-doc-1',
        { headers: forgeHeaders }
      );
      expect(unverifiedBriefing.status).toBe(200);
      expect(unverifiedBriefing.body.scope).toBe('aggregate_only');
      expect(unverifiedBriefing.body.audience_scope).toBe('patient_and_doctor');
      expect(unverifiedBriefing.body.suggested_knowledge).toHaveLength(1);
      expect(unverifiedBriefing.body.suggested_knowledge[0].title).toBe('Patient Education & FAQs');
      expect(JSON.stringify(unverifiedBriefing.body)).not.toContain('Rahul Verma');
      expect(JSON.stringify(unverifiedBriefing.body)).not.toContain('Confidential patient question text');

      const aggGaps = await apiRequest(
        'GET',
        '/api/forge/operational-gaps?doctor_carebridge_id=CB-DOC-1001&atlassian_account_id=acct-doc-1',
        { headers: forgeHeaders }
      );
      expect(aggGaps.status).toBe(200);
      expect(aggGaps.body.scope).toBe('aggregate_only');
      expect(aggGaps.body.item_level_available).toBe(false);
      expect(aggGaps.body.items).toEqual([]);
      expect(aggGaps.body.counts.overdue_follow_ups).toBe(2);

      const unverifiedKnowledge = await apiRequest('GET', '/api/forge/knowledge', {
        headers: forgeHeaders,
      });
      expect(unverifiedKnowledge.status).toBe(200);
      expect(unverifiedKnowledge.body.audience_scope).toBe('patient_and_doctor');
      expect(unverifiedKnowledge.body.pages).toHaveLength(1);
      expect(unverifiedKnowledge.body.pages[0].title).toBe('Patient Education & FAQs');

      const unverifiedDoctorOnlySearch = await apiRequest('GET', '/api/forge/knowledge?q=follow', {
        headers: forgeHeaders,
      });
      expect(unverifiedDoctorOnlySearch.status).toBe(200);
      expect(unverifiedDoctorOnlySearch.body.pages).toHaveLength(0);

      // 3. Unmapped Atlassian account ID & patient profile attempting doctor access both fail closed
      const unmappedKnowledge = await apiRequest('GET', '/api/forge/knowledge', {
        headers: { ...forgeHeaders, 'x-carebridge-atlassian-account-id': 'acct-unmapped' },
      });
      expect(unmappedKnowledge.status).toBe(200);
      expect(unmappedKnowledge.body.audience_scope).toBe('patient_and_doctor');
      expect(unmappedKnowledge.body.pages).toHaveLength(1);

      const patientAttempt = await apiRequest('GET', '/api/forge/operational-gaps', {
        headers: { ...forgeHeaders, Authorization: 'Bearer token-pat1' },
      });
      expect(patientAttempt.status).toBe(200);
      expect(patientAttempt.body.scope).toBe('aggregate_only');
      expect(patientAttempt.body.items).toEqual([]);

      // 4. Admin-only Atlassian identity mapping rejects unauthenticated/non-doctor & succeeds with secret
      const unauthMapping = await apiRequest('POST', '/api/auth/atlassian-mapping', {
        body: { carebridge_id: 'CB-DOC-1001', atlassian_account_id: 'acct-doc-1' },
      });
      expect(unauthMapping.status).toBe(403);

      const patMapping = await apiRequest('POST', '/api/auth/atlassian-mapping', {
        headers: { 'x-doctor-provision-secret': 'test-doctor-provision-secret-1234' },
        body: { carebridge_id: 'CB-PAT-2001', atlassian_account_id: 'acct-pat-1' },
      });
      expect(patMapping.status).toBe(400);

      const docMapping = await apiRequest('POST', '/api/auth/atlassian-mapping', {
        headers: { 'x-doctor-provision-secret': 'test-doctor-provision-secret-1234' },
        body: { carebridge_id: 'CB-DOC-1001', atlassian_account_id: 'acct-doc-1' },
      });
      expect(docMapping.status).toBe(200);
      expect(docMapping.body).toEqual({
        carebridge_id: 'CB-DOC-1001',
        atlassian_account_id: 'acct-doc-1',
      });

      // 5. Mapped doctor via trusted Atlassian accountId receives doctor-scoped gaps & doctor knowledge
      //    while excluding DOC2_ID's records and zero PHI
      const mappedGaps = await apiRequest('GET', '/api/forge/operational-gaps', {
        headers: { ...forgeHeaders, 'x-carebridge-atlassian-account-id': 'acct-doc-1' },
      });
      expect(mappedGaps.status).toBe(200);
      expect(mappedGaps.body.scope).toBe('doctor_scoped');
      expect(mappedGaps.body.item_level_available).toBe(true);
      const itemIds = mappedGaps.body.items.map((i: { id: string }) => i.id);
      expect(itemIds).toContain('fu-doc1');
      expect(itemIds).toContain('draft-doc1');
      expect(itemIds).not.toContain('fu-doc2');
      expect(itemIds).not.toContain('draft-doc2');
      expect(JSON.stringify(mappedGaps.body)).not.toContain('Rahul Verma');
      expect(JSON.stringify(mappedGaps.body)).not.toContain('Confidential patient question text');

      const mappedKnowledge = await apiRequest('GET', '/api/forge/knowledge?q=follow', {
        headers: { ...forgeHeaders, 'x-carebridge-atlassian-account-id': 'acct-doc-1' },
      });
      expect(mappedKnowledge.status).toBe(200);
      expect(mappedKnowledge.body.space_key).toBe('CCK');
      expect(mappedKnowledge.body.audience_scope).toBe('doctor_and_patient');
      expect(mappedKnowledge.body.pages).toHaveLength(1);
      expect(mappedKnowledge.body.pages[0].title).toBe('Follow-up Guidelines');
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
