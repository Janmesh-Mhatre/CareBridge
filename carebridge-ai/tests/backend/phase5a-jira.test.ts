import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const DOC1_ID = '11111111-1111-4111-8111-111111111111';
const PAT1_ID = '33333333-3333-4333-8333-333333333333';
const CONSULT1_ID = '55555555-5555-4555-8555-555555555555';

const profiles = new Map<string, Record<string, unknown>>();
let followUps: Array<Record<string, unknown>> = [];
let syncLinks: Array<Record<string, unknown>> = [];
let consultations: Array<Record<string, unknown>> = [];
let aiDrafts: Array<Record<string, unknown>> = [];
const relationships = [
  { id: 'r-1', doctor_id: DOC1_ID, patient_id: PAT1_ID, relationship_status: 'active' },
];

function makeQueryBuilder(table: string) {
  const filters: Record<string, unknown> = {};
  let ltFilter: { col: string; val: number } | null = null;
  let insertPayload: Record<string, unknown> | Array<Record<string, unknown>> | null = null;
  let updatePayload: Record<string, unknown> | null = null;
  let upsertPayload: Record<string, unknown> | null = null;

  const builder: Record<string, unknown> = {
    select: () => builder,
    eq: (col: string, val: unknown) => {
      filters[col] = val;
      return builder;
    },
    lt: (col: string, val: number) => {
      ltFilter = { col, val };
      return builder;
    },
    order: () => builder,
    limit: () => builder,
    returns: () => execute(),
    insert: (payload: Record<string, unknown> | Array<Record<string, unknown>>) => {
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
      const p = filters.id ? profiles.get(String(filters.id)) ?? null : null;
      return { data: p ? [p] : [], error: null };
    }

    if (table === 'doctor_patient_relationships') {
      const rows = relationships.filter(
        (r) =>
          (!filters.doctor_id || r.doctor_id === filters.doctor_id) &&
          (!filters.patient_id || r.patient_id === filters.patient_id) &&
          (!filters.relationship_status || r.relationship_status === filters.relationship_status)
      );
      return { data: rows, error: null };
    }

    if (table === 'consultations') {
      if (updatePayload) {
        const target = consultations.find((c) => c.id === filters.id);
        if (target) Object.assign(target, updatePayload);
        return { data: target ? [target] : [], error: null };
      }
      return {
        data: consultations.filter((c) => !filters.id || c.id === filters.id),
        error: null,
      };
    }

    if (table === 'consultation_ai_drafts') {
      if (updatePayload) {
        const target = aiDrafts.find((d) => d.id === filters.id);
        if (target) Object.assign(target, updatePayload);
        return { data: target ? [target] : [], error: null };
      }
      return {
        data: aiDrafts.filter((d) => !filters.consultation_id || d.consultation_id === filters.consultation_id),
        error: null,
      };
    }

    if (table === 'follow_ups') {
      if (insertPayload) {
        const items = Array.isArray(insertPayload) ? insertPayload : [insertPayload];
        const createdList = items.map((item, idx) => {
          const created = {
            id: `77777777-7777-4777-8777-${String(followUps.length + idx + 1).padStart(12, '0')}`,
            ...item,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            patient: profiles.get(String(item.patient_id)) ?? null,
          };
          followUps.push(created);
          return created;
        });
        return { data: Array.isArray(insertPayload) ? createdList : createdList[0], error: null };
      }
      if (updatePayload) {
        const target = followUps.find((f) => f.id === filters.id);
        if (!target) return { data: null, error: { message: 'Not found' } };
        Object.assign(target, updatePayload, { updated_at: new Date().toISOString() });
        return { data: target, error: null };
      }
      const rows = followUps
        .filter((f) => {
          if (filters.id && f.id !== filters.id) return false;
          if (filters.consultation_id && f.consultation_id !== filters.consultation_id) return false;
          if (filters.patient_id && f.patient_id !== filters.patient_id) return false;
          if (filters.patient_visible !== undefined && f.patient_visible !== filters.patient_visible) return false;
          return true;
        })
        .map((f) => ({
          ...f,
          patient: profiles.get(String(f.patient_id)) ?? null,
        }));
      return { data: rows, error: null };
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
      const rows = syncLinks.filter((l) => {
        if (filters.resource_type && l.resource_type !== filters.resource_type) return false;
        if (filters.resource_id && l.resource_id !== filters.resource_id) return false;
        if (filters.atlassian_product && l.atlassian_product !== filters.atlassian_product) return false;
        if (filters.sync_status && l.sync_status !== filters.sync_status) return false;
        if (ltFilter && Number(l[ltFilter.col] ?? 0) >= ltFilter.val) return false;
        return true;
      });
      return { data: rows, error: null };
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
import {
  buildNonClinicalJiraFields,
  mapCareBridgeStatusToJira,
} from '../../backend/src/integrations/atlassian/jiraService.js';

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
  options: { body?: unknown; token?: string } = {}
) {
  const headers: Record<string, string> = {};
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

  followUps = [];
  syncLinks = [];
  consultations = [
    {
      id: CONSULT1_ID,
      doctor_id: DOC1_ID,
      patient_id: PAT1_ID,
      consultation_date: '2026-12-14T09:00:00.000Z',
      reason_for_visit: 'Hypertension review',
      consultation_notes: 'BP 130/84 mmHg. Repeat lipid profile next week.',
      consultation_status: 'completed',
      patient_visible: true,
    },
  ];
  aiDrafts = [
    {
      id: 'draft-1',
      consultation_id: CONSULT1_ID,
      doctor_id: DOC1_ID,
      patient_id: PAT1_ID,
      main_concern: 'Hypertension review',
      consultation_summary: 'Reviewed blood pressure readings.',
      recorded_observations: ['BP 130/84 mmHg'],
      doctor_recorded_instructions: ['Take prescribed medication daily'],
      patient_friendly_explanation: 'Your blood pressure is slightly elevated.',
      proposed_followups: [
        {
          action: 'Repeat lipid profile blood test',
          due_date: '2026-12-21',
          description: 'Fasting sample required.',
        },
      ],
      missing_information: [],
      uncertainties: [],
      ai_model: 'openai/gpt-oss-120b',
      approval_status: 'draft',
    },
  ];

  (env as { ATLASSIAN_SITE_URL?: string }).ATLASSIAN_SITE_URL = 'https://carebridge-test.atlassian.net';
  (env as { ATLASSIAN_USER_EMAIL?: string }).ATLASSIAN_USER_EMAIL = 'bot@carebridge.test';
  (env as { ATLASSIAN_API_TOKEN?: string }).ATLASSIAN_API_TOKEN = 'test-atlassian-token';
  (env as { JIRA_PROJECT_KEY: string }).JIRA_PROJECT_KEY = 'CBF';
});

describe('CareBridge Phase 5A Jira Follow-up Integration', () => {
  it('maps CareBridge statuses and builds strictly non-clinical Jira payloads', () => {
    expect(mapCareBridgeStatusToJira('pending')).toBe('To Do');
    expect(mapCareBridgeStatusToJira('in_progress')).toBe('In Progress');
    expect(mapCareBridgeStatusToJira('resolved')).toBe('Done');
    expect(mapCareBridgeStatusToJira('overdue')).toBe('To Do');

    const payload = buildNonClinicalJiraFields(
      { id: 'fu-uuid-123', due_date: '2026-12-20', status: 'overdue' },
      'CB-PAT-2001'
    );
    const serialized = JSON.stringify(payload);
    expect(payload.project.key).toBe('CBF');
    expect(payload.issuetype.name).toBe('Task');
    expect(payload.summary).toBe('CareBridge Follow-up [CB-PAT-2001]');
    expect(payload.duedate).toBe('2026-12-20');
    expect(serialized).toContain('OVERDUE');
    expect(serialized).not.toContain('Rahul Verma');
  });

  it('creates a Jira task on follow-up creation, updates without duplicates, and strips clinical info', async () => {
    const jiraCalls: Array<{ url: string; method: string; body: string }> = [];
    const realFetch = globalThis.fetch;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('atlassian.net')) {
        const method = init?.method ?? 'GET';
        const bodyStr = typeof init?.body === 'string' ? init.body : '';
        jiraCalls.push({ url, method, body: bodyStr });

        if (method === 'POST' && url.endsWith('/rest/api/3/issue')) {
          return new Response(JSON.stringify({ id: '10042', key: 'CBF-42' }), { status: 201 });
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
      const createRes = await apiRequest('POST', '/api/doctor/follow-ups', {
        token: 'token-doc1',
        body: {
          patient_id: PAT1_ID,
          title: 'Take prescribed antibiotic',
          instructions: 'Take twice daily with food',
          due_date: '2026-12-22',
          status: 'pending',
        },
      });

      expect(createRes.status).toBe(201);
      const fuId = createRes.body.follow_up.id;

      // Verify Jira task created with zero clinical data
      const postCalls = jiraCalls.filter((c) => c.method === 'POST' && c.url.endsWith('/rest/api/3/issue'));
      expect(postCalls).toHaveLength(1);
      expect(postCalls[0].body).toContain('CareBridge Follow-up [CB-PAT-2001]');
      expect(postCalls[0].body).not.toContain('Rahul Verma');
      expect(postCalls[0].body).not.toContain('Take prescribed antibiotic');
      expect(postCalls[0].body).not.toContain('Take twice daily with food');

      expect(syncLinks).toHaveLength(1);
      expect(syncLinks[0].external_key).toBe('CBF-42');
      expect(syncLinks[0].sync_status).toBe('synced');

      // Update follow-up -> must update CBF-42, NOT create a duplicate issue
      const updateRes = await apiRequest('PATCH', `/api/doctor/follow-ups/${fuId}`, {
        token: 'token-doc1',
        body: { status: 'resolved', due_date: '2026-12-23' },
      });
      expect(updateRes.status).toBe(200);

      const postIssuesAfterUpdate = jiraCalls.filter(
        (c) => c.method === 'POST' && c.url.endsWith('/rest/api/3/issue')
      );
      expect(postIssuesAfterUpdate).toHaveLength(1);
      const putCalls = jiraCalls.filter((c) => c.method === 'PUT' && c.url.includes('/CBF-42'));
      expect(putCalls).toHaveLength(1);
      const transitionCalls = jiraCalls.filter(
        (c) => c.method === 'POST' && c.url.includes('/CBF-42/transitions')
      );
      expect(transitionCalls.some((c) => c.body.includes('"id":"31"'))).toBe(true);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('triggers Jira task creation when doctor approves AI-proposed follow-ups', async () => {
    const jiraCalls: Array<{ url: string; method: string }> = [];
    const realFetch = globalThis.fetch;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('atlassian.net')) {
        const method = init?.method ?? 'GET';
        jiraCalls.push({ url, method });
        if (method === 'POST' && url.endsWith('/rest/api/3/issue')) {
          return new Response(JSON.stringify({ id: '10099', key: 'CBF-99' }), { status: 201 });
        }
        if (method === 'GET' && url.endsWith('/transitions')) {
          return new Response(JSON.stringify({ transitions: [] }), { status: 200 });
        }
        return new Response(null, { status: 204 });
      }
      return realFetch(input, init);
    }) as typeof fetch;

    try {
      const approveRes = await apiRequest('POST', `/api/consultations/${CONSULT1_ID}/approve`, {
        token: 'token-doc1',
      });
      expect(approveRes.status).toBe(200);
      expect(followUps).toHaveLength(1);
      expect(syncLinks).toHaveLength(1);
      expect(syncLinks[0].external_key).toBe('CBF-99');
      expect(syncLinks[0].sync_status).toBe('synced');
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('keeps CareBridge follow-up working on Jira API failure and retries cleanly without duplicates', async () => {
    let shouldFail = true;
    let createCount = 0;
    const realFetch = globalThis.fetch;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('atlassian.net')) {
        if (shouldFail) {
          return new Response(JSON.stringify({ errorMessages: ['Jira temporary outage'] }), {
            status: 500,
          });
        }
        const method = init?.method ?? 'GET';
        if (method === 'POST' && url.endsWith('/rest/api/3/issue')) {
          createCount += 1;
          return new Response(JSON.stringify({ id: '10105', key: 'CBF-105' }), { status: 201 });
        }
        if (method === 'GET' && url.endsWith('/transitions')) {
          return new Response(JSON.stringify({ transitions: [] }), { status: 200 });
        }
        return new Response(null, { status: 204 });
      }
      return realFetch(input, init);
    }) as typeof fetch;

    try {
      // 1. Follow-up creation succeeds even when Jira returns 500
      const createRes = await apiRequest('POST', '/api/doctor/follow-ups', {
        token: 'token-doc1',
        body: {
          patient_id: PAT1_ID,
          title: 'Schedule ECG',
          due_date: '2026-12-25',
        },
      });
      expect(createRes.status).toBe(201);
      expect(syncLinks).toHaveLength(1);
      expect(syncLinks[0].sync_status).toBe('failed');
      expect(syncLinks[0].retry_count).toBe(1);
      expect(syncLinks[0].last_error).toContain('Jira temporary outage');

      // 2. Retry succeeds once Jira recovers
      shouldFail = false;
      const retryRes = await apiRequest('POST', '/api/doctor/follow-ups/sync-retry', {
        token: 'token-doc1',
      });
      expect(retryRes.status).toBe(200);
      expect(retryRes.body).toEqual({ attempted: 1, succeeded: 1, failed: 0 });
      expect(createCount).toBe(1);
      expect(syncLinks[0].sync_status).toBe('synced');
      expect(syncLinks[0].external_key).toBe('CBF-105');

      // 3. Repeated retry does not create duplicate Jira issues
      const secondRetry = await apiRequest('POST', '/api/doctor/follow-ups/sync-retry', {
        token: 'token-doc1',
      });
      expect(secondRetry.status).toBe(200);
      expect(secondRetry.body).toEqual({ attempted: 0, succeeded: 0, failed: 0 });
      expect(createCount).toBe(1);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('never creates Jira tasks on unapproved/rejected AI drafts or patient-side follow-up updates', async () => {
    const jiraCalls: Array<{ url: string; method: string }> = [];
    const realFetch = globalThis.fetch;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('atlassian.net')) {
        jiraCalls.push({ url, method: init?.method ?? 'GET' });
        return new Response(JSON.stringify({ id: '10999', key: 'CBF-999' }), { status: 201 });
      }
      return realFetch(input, init);
    }) as typeof fetch;

    try {
      // 1. Editing an AI draft does not trigger Jira
      const editRes = await apiRequest('PUT', `/api/consultations/${CONSULT1_ID}/draft`, {
        token: 'token-doc1',
        body: {
          main_concern: 'Hypertension review',
          consultation_summary: 'Reviewed blood pressure readings.',
          recorded_observations: ['BP 130/84 mmHg'],
          doctor_recorded_instructions: ['Take prescribed medication daily'],
          patient_friendly_explanation: 'Your blood pressure is slightly elevated.',
          proposed_followups: [
            { action: 'Repeat lipid profile blood test', due_date: '2026-12-21', description: 'Fasting' },
          ],
        },
      });
      expect(editRes.status).toBe(200);
      expect(jiraCalls).toHaveLength(0);

      // 2. Rejecting an AI draft does not trigger Jira
      const rejectRes = await apiRequest('POST', `/api/consultations/${CONSULT1_ID}/reject`, {
        token: 'token-doc1',
        body: { rejection_reason: 'Needs revision' },
      });
      expect(rejectRes.status).toBe(200);
      expect(jiraCalls).toHaveLength(0);
      expect(syncLinks).toHaveLength(0);

      // 3. Patient marking their own visible follow-up resolved does not create a Jira task
      followUps.push({
        id: '77777777-7777-4777-8777-000000000088',
        consultation_id: CONSULT1_ID,
        doctor_id: DOC1_ID,
        patient_id: PAT1_ID,
        title: 'Take prescribed medication',
        instructions: 'Daily',
        due_date: '2026-12-21',
        status: 'pending',
        patient_visible: true,
      });

      const patUpdate = await apiRequest(
        'PATCH',
        '/api/patient/follow-ups/77777777-7777-4777-8777-000000000088',
        { token: 'token-pat1', body: { status: 'resolved' } }
      );
      expect(patUpdate.status).toBe(200);
      expect(jiraCalls).toHaveLength(0);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
