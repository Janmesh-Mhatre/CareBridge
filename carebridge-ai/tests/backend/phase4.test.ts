import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const DOC1_ID = '11111111-1111-4111-8111-111111111111';
const DOC2_ID = '22222222-2222-4222-8222-222222222222';
const PAT1_ID = '33333333-3333-4333-8333-333333333333';
const PAT2_ID = '44444444-4444-4444-8444-444444444444';

const profiles = new Map<string, Record<string, unknown>>();
let requests: Array<Record<string, unknown>> = [];
let messages: Array<Record<string, unknown>> = [];
let statusHistory: Array<Record<string, unknown>> = [];
const relationships = [
  { id: 'r-1', doctor_id: DOC1_ID, patient_id: PAT1_ID, relationship_status: 'active' },
  { id: 'r-2', doctor_id: DOC2_ID, patient_id: PAT2_ID, relationship_status: 'active' },
];

function tokenToUserId(token?: string): string | null {
  if (token === 'token-doc1') return DOC1_ID;
  if (token === 'token-doc2') return DOC2_ID;
  if (token === 'token-pat1') return PAT1_ID;
  if (token === 'token-pat2') return PAT2_ID;
  return null;
}

function makeQueryBuilder(table: string, accessToken?: string) {
  const filters: Record<string, unknown> = {};
  const inFilters: Record<string, unknown[]> = {};
  let insertPayload: Record<string, unknown> | null = null;
  let updatePayload: Record<string, unknown> | null = null;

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
    upsert: () => builder,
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
    const actorId = tokenToUserId(accessToken);

    if (table === 'audit_logs' && insertPayload) {
      return { data: { id: 'audit-1' }, error: null };
    }

    if (table === 'profiles') {
      if (filters.id) {
        const p = profiles.get(String(filters.id)) ?? null;
        return { data: p ? [p] : [], error: null };
      }
      const rows = Array.from(profiles.values()).filter(
        (p) => !filters.role || p.role === filters.role
      );
      return { data: rows, error: null };
    }

    if (table === 'doctor_patient_relationships') {
      const rows = relationships.filter((r) => {
        if (filters.doctor_id && r.doctor_id !== filters.doctor_id) return false;
        if (filters.patient_id && r.patient_id !== filters.patient_id) return false;
        if (filters.relationship_status && r.relationship_status !== filters.relationship_status) {
          return false;
        }
        return true;
      });
      return { data: rows, error: null };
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
        target.assignee = target.assigned_to ? profiles.get(String(target.assigned_to)) ?? null : null;
        return { data: target, error: null };
      }
      const rows = requests.filter((r) => {
        if (filters.id && r.id !== filters.id) return false;
        if (filters.patient_id && r.patient_id !== filters.patient_id) return false;
        if (filters.status && r.status !== filters.status) return false;
        // Simulate RLS when listing inbox as a doctor
        if (!filters.id && (actorId === DOC1_ID || actorId === DOC2_ID)) {
          const linked = relationships.some(
            (rel) => rel.doctor_id === actorId && rel.patient_id === r.patient_id && rel.relationship_status === 'active'
          );
          if (!linked && r.assigned_to !== actorId) return false;
        }
        return true;
      });
      return { data: rows, error: null };
    }

    if (table === 'request_messages') {
      if (insertPayload) {
        const created = {
          id: `88888888-8888-4888-8888-${String(messages.length + 1).padStart(12, '0')}`,
          ...insertPayload,
          created_at: new Date().toISOString(),
          sender: profiles.get(String(insertPayload.sender_id)) ?? null,
        };
        messages.push(created);
        return { data: created, error: null };
      }
      const rows = messages.filter((m) => {
        if (filters.request_id && m.request_id !== filters.request_id) return false;
        if (inFilters.request_id && !inFilters.request_id.includes(m.request_id)) return false;
        return true;
      });
      return { data: rows, error: null };
    }

    if (table === 'request_status_history' && insertPayload) {
      statusHistory.push({ id: `hist-${statusHistory.length + 1}`, ...insertPayload });
      return { data: statusHistory[statusHistory.length - 1], error: null };
    }

    return { data: [], error: null };
  }

  return builder;
}

function makeMockClient(accessToken?: string) {
  return {
    from: (table: string) => makeQueryBuilder(table, accessToken),
    auth: {
      getUser: async (token: string) => {
        const userId = tokenToUserId(token);
        if (!userId || !profiles.has(userId)) {
          return { data: { user: null }, error: { message: 'Invalid JWT' } };
        }
        return { data: { user: { id: userId } }, error: null };
      },
    },
  };
}

vi.mock('../../backend/src/config/supabase.js', () => ({
  supabaseAdmin: makeMockClient(),
  createSupabaseUserClient: (token?: string) => makeMockClient(token),
}));

import { createApp } from '../../backend/src/app.js';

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
  profiles.set(DOC1_ID, { id: DOC1_ID, carebridge_id: 'CB-DOC-1001', full_name: 'Dr. Aarav Sharma', role: 'doctor' });
  profiles.set(DOC2_ID, { id: DOC2_ID, carebridge_id: 'CB-DOC-1002', full_name: 'Dr. Meera Patel', role: 'doctor' });
  profiles.set(PAT1_ID, { id: PAT1_ID, carebridge_id: 'CB-PAT-2001', full_name: 'Rahul Verma', role: 'patient' });
  profiles.set(PAT2_ID, { id: PAT2_ID, carebridge_id: 'CB-PAT-2002', full_name: 'Ananya Desai', role: 'patient' });
  requests = [];
  messages = [];
  statusHistory = [];
});

describe('CareBridge Phase 4 Patient-Doctor Communication System', () => {
  it('completes full loop: patient submits -> doctor inbox -> doctor replies -> patient reopens -> doctor resolves', async () => {
    // 1. Patient submits a question
    const createRes = await apiRequest('POST', '/api/requests', {
      token: 'token-pat1',
      body: {
        subject: 'Medication timing question',
        category: 'Instructions clarification',
        message: 'Should I take the tablet before or after breakfast?',
      },
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.request.status).toBe('new');
    const reqId = createRes.body.request.id;

    // 2. Patient sees it in /api/requests/my
    const myRes = await apiRequest('GET', '/api/requests/my', { token: 'token-pat1' });
    expect(myRes.status).toBe(200);
    expect(myRes.body.requests).toHaveLength(1);

    // 3. Assigned doctor sees it in inbox; unrelated doctor does not
    const doc1Inbox = await apiRequest('GET', '/api/doctor/requests?status=new', {
      token: 'token-doc1',
    });
    expect(doc1Inbox.status).toBe(200);
    expect(doc1Inbox.body.requests).toHaveLength(1);

    const doc2Inbox = await apiRequest('GET', '/api/doctor/requests', { token: 'token-doc2' });
    expect(doc2Inbox.status).toBe(200);
    expect(doc2Inbox.body.requests).toHaveLength(0);

    // 4. Doctor sends a response -> status becomes answered
    const docReply = await apiRequest('POST', `/api/requests/${reqId}/messages`, {
      token: 'token-doc1',
      body: { message: 'Please take it after breakfast with water.' },
    });
    expect(docReply.status).toBe(201);
    expect(docReply.body.request.status).toBe('answered');

    // 5. Patient reads thread and sends follow-up -> status reopens to new
    const patDetail = await apiRequest('GET', `/api/requests/${reqId}`, { token: 'token-pat1' });
    expect(patDetail.status).toBe(200);
    expect(patDetail.body.messages).toHaveLength(2);

    const patFollowUp = await apiRequest('POST', `/api/requests/${reqId}/messages`, {
      token: 'token-pat1',
      body: { message: 'Thank you! Should I avoid coffee with it?' },
    });
    expect(patFollowUp.status).toBe(201);
    expect(patFollowUp.body.request.status).toBe('new');

    // 6. Doctor assigns and marks resolved
    const assignRes = await apiRequest('PATCH', `/api/requests/${reqId}/assign`, {
      token: 'token-doc1',
      body: { assigned_to: DOC1_ID },
    });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.request.assigned_to).toBe(DOC1_ID);

    const resolveRes = await apiRequest('PATCH', `/api/requests/${reqId}/status`, {
      token: 'token-doc1',
      body: { status: 'resolved' },
    });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.request.status).toBe('resolved');
    expect(resolveRes.body.request.resolved_at).toBeTruthy();
  });

  it('enforces strict security and validation boundaries', async () => {
    const createRes = await apiRequest('POST', '/api/requests', {
      token: 'token-pat1',
      body: {
        subject: 'Blood test timing',
        category: 'Test/report-related question',
        message: 'Is fasting required?',
      },
    });
    const reqId = createRes.body.request.id;

    // Unauthenticated blocked
    const unauth = await apiRequest('GET', `/api/requests/${reqId}`);
    expect(unauth.status).toBe(401);

    // Another patient blocked from viewing or replying
    const pat2View = await apiRequest('GET', `/api/requests/${reqId}`, { token: 'token-pat2' });
    expect(pat2View.status).toBe(403);

    const pat2Reply = await apiRequest('POST', `/api/requests/${reqId}/messages`, {
      token: 'token-pat2',
      body: { message: 'Unauthorized reply' },
    });
    expect(pat2Reply.status).toBe(403);

    // Patient cannot modify internal status or assignment
    const patStatus = await apiRequest('PATCH', `/api/requests/${reqId}/status`, {
      token: 'token-pat1',
      body: { status: 'resolved' },
    });
    expect(patStatus.status).toBe(403);

    const patAssign = await apiRequest('PATCH', `/api/requests/${reqId}/assign`, {
      token: 'token-pat1',
      body: { assigned_to: DOC1_ID },
    });
    expect(patAssign.status).toBe(403);

    // Unrelated doctor blocked
    const doc2View = await apiRequest('GET', `/api/requests/${reqId}`, { token: 'token-doc2' });
    expect(doc2View.status).toBe(403);

    // Doctor cannot assign request to a patient account
    const assignToPat = await apiRequest('PATCH', `/api/requests/${reqId}/assign`, {
      token: 'token-doc1',
      body: { assigned_to: PAT1_ID },
    });
    expect(assignToPat.status).toBe(400);
  });
});
