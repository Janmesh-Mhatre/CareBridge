import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const DOC1_ID = '11111111-1111-4111-8111-111111111111';
const DOC2_ID = '22222222-2222-4222-8222-222222222222';
const PAT1_ID = '33333333-3333-4333-8333-333333333333';
const PAT2_ID = '44444444-4444-4444-8444-444444444444';
const CONSULT1_ID = '55555555-5555-4555-8555-555555555555';
const CONSULT2_ID = '66666666-6666-4666-8666-666666666666';
const FU1_ID = '77777777-7777-4777-8777-777777777771';
const FU2_ID = '77777777-7777-4777-8777-777777777772';

interface MockProfile {
  id: string;
  carebridge_id: string;
  full_name: string;
  role: 'doctor' | 'patient';
  created_at: string;
  updated_at: string;
}

const profiles = new Map<string, MockProfile>();
let consultations: Array<Record<string, unknown>> = [];
let followUps: Array<Record<string, unknown>> = [];
const relationships = [
  { id: 'r-1', doctor_id: DOC1_ID, patient_id: PAT1_ID, relationship_status: 'active', created_at: '2026-12-01T00:00:00.000Z' },
  { id: 'r-2', doctor_id: DOC2_ID, patient_id: PAT2_ID, relationship_status: 'active', created_at: '2026-12-01T00:00:00.000Z' },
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
  let insertPayload: Record<string, unknown> | null = null;
  let updatePayload: Record<string, unknown> | null = null;

  const builder: Record<string, unknown> = {
    select: () => builder,
    eq: (col: string, val: unknown) => {
      filters[col] = val;
      return builder;
    },
    in: () => builder,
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
      return { data: { id: 'audit-1', ...insertPayload }, error: null };
    }

    if (table === 'profiles') {
      const p = filters.id ? profiles.get(String(filters.id)) ?? null : null;
      return { data: p ? [p] : [], error: null };
    }

    if (table === 'doctor_patient_relationships') {
      const rows = relationships
        .filter((r) => {
          if (filters.doctor_id && r.doctor_id !== filters.doctor_id) return false;
          if (filters.patient_id && r.patient_id !== filters.patient_id) return false;
          if (filters.relationship_status && r.relationship_status !== filters.relationship_status) return false;
          return true;
        })
        .map((r) => ({
          ...r,
          patient: profiles.get(r.patient_id) ?? null,
          doctor: profiles.get(r.doctor_id) ?? null,
        }));
      return { data: rows, error: null };
    }

    if (table === 'consultations') {
      if (insertPayload) {
        const created = {
          id: '88888888-8888-4888-8888-888888888888',
          ...insertPayload,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          patient: profiles.get(String(insertPayload.patient_id)) ?? null,
        };
        consultations.unshift(created);
        return { data: created, error: null };
      }

      const rows = consultations
        .filter((c) => {
          if (filters.id && c.id !== filters.id) return false;
          if (filters.doctor_id && c.doctor_id !== filters.doctor_id) return false;
          if (filters.patient_id && c.patient_id !== filters.patient_id) return false;
          if (filters.patient_visible !== undefined && c.patient_visible !== filters.patient_visible) return false;
          if (actorId && c.doctor_id !== actorId && c.patient_id !== actorId) return false;
          return true;
        })
        .map((c) => ({
          ...c,
          patient: profiles.get(String(c.patient_id)) ?? null,
          doctor: profiles.get(String(c.doctor_id)) ?? null,
        }));
      return { data: rows, error: null };
    }

    if (table === 'follow_ups') {
      if (insertPayload) {
        const created = {
          id: '99999999-9999-4999-8999-999999999999',
          ...insertPayload,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          patient: profiles.get(String(insertPayload.patient_id)) ?? null,
        };
        followUps.unshift(created);
        return { data: created, error: null };
      }

      if (updatePayload) {
        const target = followUps.find((f) => f.id === filters.id);
        if (!target) return { data: null, error: { message: 'Not found' } };
        Object.assign(target, updatePayload, { updated_at: new Date().toISOString() });
        return {
          data: {
            ...target,
            patient: profiles.get(String(target.patient_id)) ?? null,
            doctor: profiles.get(String(target.doctor_id)) ?? null,
          },
          error: null,
        };
      }

      const rows = followUps
        .filter((f) => {
          if (filters.id && f.id !== filters.id) return false;
          if (filters.doctor_id && f.doctor_id !== filters.doctor_id) return false;
          if (filters.patient_id && f.patient_id !== filters.patient_id) return false;
          if (filters.patient_visible !== undefined && f.patient_visible !== filters.patient_visible) return false;
          if (actorId && f.doctor_id !== actorId && f.patient_id !== actorId) return false;
          return true;
        })
        .map((f) => ({
          ...f,
          patient: profiles.get(String(f.patient_id)) ?? null,
          doctor: profiles.get(String(f.doctor_id)) ?? null,
        }));
      return { data: rows, error: null };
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
  profiles.set(DOC1_ID, {
    id: DOC1_ID,
    carebridge_id: 'CB-DOC-1001',
    full_name: 'Dr. Aarav Sharma',
    role: 'doctor',
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
  });
  profiles.set(DOC2_ID, {
    id: DOC2_ID,
    carebridge_id: 'CB-DOC-1002',
    full_name: 'Dr. Meera Patel',
    role: 'doctor',
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
  });
  profiles.set(PAT1_ID, {
    id: PAT1_ID,
    carebridge_id: 'CB-PAT-2001',
    full_name: 'Rahul Verma',
    role: 'patient',
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
  });
  profiles.set(PAT2_ID, {
    id: PAT2_ID,
    carebridge_id: 'CB-PAT-2002',
    full_name: 'Ananya Desai',
    role: 'patient',
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
  });

  consultations = [
    {
      id: CONSULT1_ID,
      doctor_id: DOC1_ID,
      patient_id: PAT1_ID,
      consultation_date: '2026-12-08T10:00:00.000Z',
      reason_for_visit: 'Blood pressure check',
      consultation_notes: 'Continue current dosage.',
      consultation_status: 'completed',
      patient_visible: true,
      created_at: '2026-12-08T10:00:00.000Z',
      updated_at: '2026-12-08T10:00:00.000Z',
    },
    {
      id: CONSULT2_ID,
      doctor_id: DOC2_ID,
      patient_id: PAT2_ID,
      consultation_date: '2026-12-09T10:00:00.000Z',
      reason_for_visit: 'Private clinical note',
      consultation_notes: 'Internal note.',
      consultation_status: 'completed',
      patient_visible: false,
      created_at: '2026-12-09T10:00:00.000Z',
      updated_at: '2026-12-09T10:00:00.000Z',
    },
  ];

  followUps = [
    {
      id: FU1_ID,
      consultation_id: CONSULT1_ID,
      doctor_id: DOC1_ID,
      patient_id: PAT1_ID,
      title: 'Upload blood panel report',
      instructions: 'Fasting sample required.',
      due_date: '2026-12-18',
      status: 'pending',
      patient_visible: true,
      created_at: '2026-12-08T10:00:00.000Z',
      updated_at: '2026-12-08T10:00:00.000Z',
    },
    {
      id: FU2_ID,
      consultation_id: CONSULT2_ID,
      doctor_id: DOC2_ID,
      patient_id: PAT2_ID,
      title: 'Internal staff check',
      instructions: '',
      due_date: '2026-12-20',
      status: 'pending',
      patient_visible: false,
      created_at: '2026-12-09T10:00:00.000Z',
      updated_at: '2026-12-09T10:00:00.000Z',
    },
  ];
});

describe('CareBridge Phase 2 Doctor & Patient Experience APIs', () => {
  it('supports doctor patient search and authorized patient detail view', async () => {
    const search = await apiRequest('GET', '/api/doctor/patients?q=Rahul', { token: 'token-doc1' });
    expect(search.status).toBe(200);
    expect(search.body.patients).toHaveLength(1);
    expect(search.body.patients[0].patient.carebridge_id).toBe('CB-PAT-2001');

    const detail = await apiRequest('GET', `/api/doctor/patients/${PAT1_ID}`, { token: 'token-doc1' });
    expect(detail.status).toBe(200);
    expect(detail.body.patient.carebridge_id).toBe('CB-PAT-2001');
    expect(detail.body.consultations).toHaveLength(1);
    expect(detail.body.follow_ups).toHaveLength(1);
  });

  it('blocks doctor from viewing or creating records for unrelated patients', async () => {
    const detail = await apiRequest('GET', `/api/doctor/patients/${PAT2_ID}`, { token: 'token-doc1' });
    expect(detail.status).toBe(403);

    const createConsult = await apiRequest('POST', '/api/doctor/consultations', {
      token: 'token-doc1',
      body: {
        patient_id: PAT2_ID,
        consultation_date: '2026-12-11',
        reason_for_visit: 'Unauthorized attempt',
        consultation_notes: 'Should fail',
      },
    });
    expect(createConsult.status).toBe(403);
  });

  it('allows doctor to create consultation and follow-up for assigned patient', async () => {
    const consultRes = await apiRequest('POST', '/api/doctor/consultations', {
      token: 'token-doc1',
      body: {
        patient_id: PAT1_ID,
        consultation_date: '2026-12-11',
        reason_for_visit: 'Follow-up checkup',
        consultation_notes: 'Vitals stable.',
        consultation_status: 'completed',
        patient_visible: true,
      },
    });
    expect(consultRes.status).toBe(201);
    expect(consultRes.body.consultation.reason_for_visit).toBe('Follow-up checkup');

    const fuRes = await apiRequest('POST', '/api/doctor/follow-ups', {
      token: 'token-doc1',
      body: {
        patient_id: PAT1_ID,
        consultation_id: consultRes.body.consultation.id,
        title: 'Repeat ECG in 2 weeks',
        due_date: '2026-12-25',
        patient_visible: true,
      },
    });
    expect(fuRes.status).toBe(201);
    expect(fuRes.body.follow_up.title).toBe('Repeat ECG in 2 weeks');
  });

  it('allows patient to view visible consultations & follow-ups and mark own follow-up resolved', async () => {
    const consults = await apiRequest('GET', '/api/patient/consultations', { token: 'token-pat1' });
    expect(consults.status).toBe(200);
    expect(consults.body.consultations).toHaveLength(1);

    // Patient 2 has a hidden consultation (patient_visible: false)
    const pat2Consults = await apiRequest('GET', '/api/patient/consultations', { token: 'token-pat2' });
    expect(pat2Consults.status).toBe(200);
    expect(pat2Consults.body.consultations).toHaveLength(0);

    const fuList = await apiRequest('GET', '/api/patient/follow-ups', { token: 'token-pat1' });
    expect(fuList.status).toBe(200);
    expect(fuList.body.follow_ups).toHaveLength(1);

    const markDone = await apiRequest('PATCH', `/api/patient/follow-ups/${FU1_ID}`, {
      token: 'token-pat1',
      body: { status: 'resolved' },
    });
    expect(markDone.status).toBe(200);
    expect(markDone.body.follow_up.status).toBe('resolved');
  });

  it('prevents patient from tampering with follow-up fields or accessing another patient follow-up', async () => {
    const tamper = await apiRequest('PATCH', `/api/patient/follow-ups/${FU1_ID}`, {
      token: 'token-pat1',
      body: { status: 'resolved', title: 'Tampered' },
    });
    expect(tamper.status).toBe(400);

    const crossPatient = await apiRequest('PATCH', `/api/patient/follow-ups/${FU2_ID}`, {
      token: 'token-pat1',
      body: { status: 'resolved' },
    });
    expect([403, 404]).toContain(crossPatient.status);
  });
});
