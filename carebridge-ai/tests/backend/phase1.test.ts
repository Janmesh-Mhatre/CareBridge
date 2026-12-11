import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const DOC1_ID = '11111111-1111-4111-8111-111111111111';
const DOC2_ID = '22222222-2222-4222-8222-222222222222';
const PAT1_ID = '33333333-3333-4333-8333-333333333333';
const PAT2_ID = '44444444-4444-4444-8444-444444444444';
const CONSULT1_ID = '55555555-5555-4555-8555-555555555555';
const CONSULT2_ID = '66666666-6666-4666-8666-666666666666';

interface MockProfile {
  id: string;
  carebridge_id: string;
  full_name: string;
  email: string;
  role: 'doctor' | 'patient';
  created_at: string;
  updated_at: string;
}

const mockProfiles = new Map<string, MockProfile>();
const mockUsersByEmail = new Map<string, { id: string; password: string }>();

const mockRelationships = [
  {
    id: '77777777-7777-4777-8777-777777777771',
    doctor_id: DOC1_ID,
    patient_id: PAT1_ID,
    relationship_status: 'active',
    created_at: '2026-12-01T00:00:00.000Z',
  },
  {
    id: '77777777-7777-4777-8777-777777777772',
    doctor_id: DOC2_ID,
    patient_id: PAT2_ID,
    relationship_status: 'active',
    created_at: '2026-12-01T00:00:00.000Z',
  },
];

const mockConsultations = [
  {
    id: CONSULT1_ID,
    doctor_id: DOC1_ID,
    patient_id: PAT1_ID,
    consultation_date: '2026-12-08T10:00:00.000Z',
    consultation_notes: 'Synthetic consultation for Rahul Verma.',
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
    consultation_notes: 'Synthetic consultation for Ananya Desai.',
    consultation_status: 'scheduled',
    created_at: '2026-12-09T10:00:00.000Z',
    updated_at: '2026-12-09T10:00:00.000Z',
  },
];

function tokenToUserId(token?: string): string | null {
  if (!token) return null;
  if (token === 'token-doc1') return DOC1_ID;
  if (token === 'token-doc2') return DOC2_ID;
  if (token === 'token-pat1') return PAT1_ID;
  if (token === 'token-pat2') return PAT2_ID;
  if (token.startsWith('token-')) return token.slice('token-'.length);
  return null;
}

function stripEmail(p: MockProfile, includeEmail: boolean) {
  if (includeEmail) return p;
  const { email: _email, ...rest } = p;
  return rest;
}

function makeQueryBuilder(table: string, accessToken?: string) {
  const filters: Record<string, unknown> = {};
  let selectClause = '*';
  let limitCount: number | null = null;
  let orderDesc = false;
  let orderCol: string | null = null;
  let insertPayload: Record<string, unknown> | null = null;
  let updatePayload: Record<string, unknown> | null = null;

  const builder: Record<string, unknown> = {
    select: (cols = '*') => {
      selectClause = cols;
      return builder;
    },
    eq: (col: string, val: unknown) => {
      filters[col] = val;
      return builder;
    },
    order: (col: string, opts?: { ascending?: boolean }) => {
      orderCol = col;
      orderDesc = opts?.ascending === false;
      return builder;
    },
    limit: (n: number) => {
      limitCount = n;
      return builder;
    },
    returns: () => execute(),
    insert: (payload: Record<string, unknown>) => {
      insertPayload = payload;
      return builder;
    },
    update: (payload: Record<string, unknown>) => {
      updatePayload = payload;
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
    const actorId = tokenToUserId(accessToken);
    const wantsEmail = selectClause.includes('email');

    if (table === 'audit_logs' && insertPayload) {
      return { data: { id: 'audit-1', ...insertPayload }, error: null };
    }

    if (table === 'profiles') {
      if (insertPayload) {
        const p: MockProfile = {
          id: String(insertPayload.id),
          carebridge_id: String(insertPayload.carebridge_id),
          full_name: String(insertPayload.full_name),
          email: String(insertPayload.email),
          role: insertPayload.role as 'doctor' | 'patient',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        mockProfiles.set(p.id, p);
        return { data: stripEmail(p, wantsEmail), error: null };
      }

      if (updatePayload) {
        const targetId = String(filters.id ?? actorId);
        if (actorId && actorId !== targetId) {
          return { data: null, error: { message: 'RLS denied' } };
        }
        const existing = mockProfiles.get(targetId);
        if (!existing) return { data: null, error: { message: 'Not found' } };
        const updated = { ...existing, ...updatePayload, updated_at: new Date().toISOString() };
        mockProfiles.set(targetId, updated);
        return { data: stripEmail(updated, wantsEmail), error: null };
      }

      let results = Array.from(mockProfiles.values()).filter((p) => {
        if (filters.id && p.id !== filters.id) return false;
        if (filters.carebridge_id && p.carebridge_id !== filters.carebridge_id) return false;
        if (filters.role && p.role !== filters.role) return false;
        return true;
      });

      if (orderCol === 'carebridge_id') {
        results.sort((a, b) =>
          orderDesc
            ? b.carebridge_id.localeCompare(a.carebridge_id)
            : a.carebridge_id.localeCompare(b.carebridge_id)
        );
      }

      if (limitCount !== null) {
        results = results.slice(0, limitCount);
      }

      return { data: results.map((p) => stripEmail(p, wantsEmail)), error: null };
    }

    if (table === 'doctor_patient_relationships') {
      const rows = mockRelationships
        .filter((r) => {
          if (filters.doctor_id && r.doctor_id !== filters.doctor_id) return false;
          if (filters.patient_id && r.patient_id !== filters.patient_id) return false;
          if (filters.relationship_status && r.relationship_status !== filters.relationship_status) {
            return false;
          }
          return true;
        })
        .map((r) => {
          const pat = mockProfiles.get(r.patient_id);
          const doc = mockProfiles.get(r.doctor_id);
          return {
            ...r,
            patient: pat ? stripEmail(pat, false) : null,
            doctor: doc ? stripEmail(doc, false) : null,
          };
        });
      return { data: rows, error: null };
    }

    if (table === 'consultations') {
      const rows = mockConsultations.filter((c) => {
        if (filters.id && c.id !== filters.id) return false;
        if (filters.doctor_id && c.doctor_id !== filters.doctor_id) return false;
        if (filters.patient_id && c.patient_id !== filters.patient_id) return false;
        if (actorId && c.doctor_id !== actorId && c.patient_id !== actorId) return false;
        return true;
      });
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
      admin: {
        createUser: async ({ email, password }: { email: string; password: string }) => {
          if (mockUsersByEmail.has(email.toLowerCase())) {
            return { data: { user: null }, error: { message: 'User already registered' } };
          }
          const id = `99999999-9999-4999-8999-${String(mockUsersByEmail.size + 1).padStart(12, '0')}`;
          mockUsersByEmail.set(email.toLowerCase(), { id, password });
          return { data: { user: { id, email } }, error: null };
        },
        deleteUser: async () => ({ data: {}, error: null }),
      },
      signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
        const record = mockUsersByEmail.get(email.toLowerCase());
        if (!record || record.password !== password) {
          return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
        }
        return {
          data: {
            user: { id: record.id, email },
            session: {
              access_token: `token-${record.id}`,
              refresh_token: 'refresh-token',
              expires_at: 9999999999,
            },
          },
          error: null,
        };
      },
      getUser: async (token: string) => {
        const userId = tokenToUserId(token);
        if (!userId || !mockProfiles.has(userId)) {
          return { data: { user: null }, error: { message: 'Invalid JWT' } };
        }
        const profile = mockProfiles.get(userId)!;
        return { data: { user: { id: profile.id, email: profile.email } }, error: null };
      },
      signOut: async () => ({ error: null }),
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
  options: { body?: unknown; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

beforeEach(() => {
  mockProfiles.clear();
  mockUsersByEmail.clear();

  const seed = [
    { id: DOC1_ID, carebridge_id: 'CB-DOC-1001', full_name: 'Dr. Aarav Sharma', password: 'Doc@1001', role: 'doctor' as const },
    { id: DOC2_ID, carebridge_id: 'CB-DOC-1002', full_name: 'Dr. Meera Patel', password: 'Doc@1002', role: 'doctor' as const },
    { id: PAT1_ID, carebridge_id: 'CB-PAT-2001', full_name: 'Rahul Verma', password: 'Pat@2001', role: 'patient' as const },
    { id: PAT2_ID, carebridge_id: 'CB-PAT-2002', full_name: 'Ananya Desai', password: 'Pat@2002', role: 'patient' as const },
  ];

  for (const acc of seed) {
    const email = `${acc.carebridge_id.toLowerCase()}@auth.carebridge.local`;
    mockProfiles.set(acc.id, {
      id: acc.id,
      carebridge_id: acc.carebridge_id,
      full_name: acc.full_name,
      email,
      role: acc.role,
      created_at: '2026-12-01T00:00:00.000Z',
      updated_at: '2026-12-01T00:00:00.000Z',
    });
    mockUsersByEmail.set(email, { id: acc.id, password: acc.password });
  }
});

describe('CareBridge Phase 1 CareBridge-ID Authentication & RBAC', () => {
  it('GET /api/health returns service status', async () => {
    const res = await apiRequest('GET', '/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', service: 'carebridge-backend' });
  });

  describe('Dummy Accounts Login (Doctors & Patients)', () => {
    it.each([
      { carebridge_id: 'CB-DOC-1001', password: 'Doc@1001', expectedRole: 'doctor', expectedName: 'Dr. Aarav Sharma' },
      { carebridge_id: 'CB-DOC-1002', password: 'Doc@1002', expectedRole: 'doctor', expectedName: 'Dr. Meera Patel' },
      { carebridge_id: 'CB-PAT-2001', password: 'Pat@2001', expectedRole: 'patient', expectedName: 'Rahul Verma' },
      { carebridge_id: 'CB-PAT-2002', password: 'Pat@2002', expectedRole: 'patient', expectedName: 'Ananya Desai' },
    ])('authenticates $carebridge_id as $expectedRole without exposing internal email', async ({ carebridge_id, password, expectedRole, expectedName }) => {
      const res = await apiRequest('POST', '/api/auth/login', {
        body: { carebridge_id, password },
      });
      expect(res.status).toBe(200);
      expect(res.body.user.carebridge_id).toBe(carebridge_id);
      expect(res.body.user.role).toBe(expectedRole);
      expect(res.body.user.full_name).toBe(expectedName);
      expect(res.body.user.email).toBeUndefined();
      expect(res.body.session.access_token).toBeTruthy();

      // Verify /api/auth/me and /api/auth/logout with returned token
      const meRes = await apiRequest('GET', '/api/auth/me', {
        headers: { Authorization: `Bearer ${res.body.session.access_token}` },
      });
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.carebridgeId).toBe(carebridge_id);
      expect(meRes.body.user.email).toBeUndefined();

      const logoutRes = await apiRequest('POST', '/api/auth/logout', {
        headers: { Authorization: `Bearer ${res.body.session.access_token}` },
      });
      expect(logoutRes.status).toBe(200);
    });

    it('returns generic 401 for both wrong password and non-existent CareBridge ID', async () => {
      const badPassword = await apiRequest('POST', '/api/auth/login', {
        body: { carebridge_id: 'CB-DOC-1001', password: 'WrongPassword' },
      });
      const unknownId = await apiRequest('POST', '/api/auth/login', {
        body: { carebridge_id: 'CB-PAT-9999', password: 'Pat@2001' },
      });

      expect(badPassword.status).toBe(401);
      expect(unknownId.status).toBe(401);
      expect(badPassword.body.error.message).toBe('Invalid CareBridge ID or password');
      expect(unknownId.body.error.message).toBe('Invalid CareBridge ID or password');
    });
  });

  describe('CareBridge ID Generation & Provisioning', () => {
    it('auto-generates unique CB-PAT-XXXX ID on patient registration', async () => {
      const res = await apiRequest('POST', '/api/auth/register', {
        body: {
          full_name: 'Kiran Rao',
          password: 'StrongPassword123!',
        },
      });
      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('patient');
      expect(res.body.user.carebridge_id).toBe('CB-PAT-2003');
      expect(res.body.user.email).toBeUndefined();
    });

    it('rejects self-assigned doctor role without provisioning secret', async () => {
      const res = await apiRequest('POST', '/api/auth/register', {
        body: {
          full_name: 'Rogue User',
          password: 'StrongPassword123!',
          role: 'doctor',
        },
      });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('DOCTOR_PROVISION_REQUIRED');
    });

    it('allows doctor registration with provisioning secret and generates CB-DOC-XXXX', async () => {
      const res = await apiRequest('POST', '/api/auth/register', {
        headers: { 'x-doctor-provision-secret': 'test-doctor-provision-secret-1234' },
        body: {
          full_name: 'Dr. Vikram Seth',
          password: 'StrongPassword123!',
          role: 'doctor',
        },
      });
      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('doctor');
      expect(res.body.user.carebridge_id).toBe('CB-DOC-1003');
    });
  });

  describe('Security, Validation & Data Isolation', () => {
    it('prevents users from modifying their own role or carebridge_id', async () => {
      const roleRes = await apiRequest('PATCH', '/api/profiles/me', {
        headers: { Authorization: 'Bearer token-pat1' },
        body: { full_name: 'Rahul Verma', role: 'doctor' },
      });
      expect(roleRes.status).toBe(400);

      const idRes = await apiRequest('PATCH', '/api/profiles/me', {
        headers: { Authorization: 'Bearer token-pat1' },
        body: { full_name: 'Rahul Verma', carebridge_id: 'CB-DOC-1001' },
      });
      expect(idRes.status).toBe(400);
    });

    it('isolates doctors to only their assigned patients', async () => {
      const doc1Patients = await apiRequest('GET', '/api/doctor/patients', {
        headers: { Authorization: 'Bearer token-doc1' },
      });
      expect(doc1Patients.status).toBe(200);
      expect(doc1Patients.body.patients).toHaveLength(1);
      expect(doc1Patients.body.patients[0].patient.carebridge_id).toBe('CB-PAT-2001');
      expect(doc1Patients.body.patients[0].patient.email).toBeUndefined();

      const patOnDocRoute = await apiRequest('GET', '/api/doctor/patients', {
        headers: { Authorization: 'Bearer token-pat1' },
      });
      expect(patOnDocRoute.status).toBe(403);
    });

    it('isolates patients from each other and from doctor-only endpoints', async () => {
      const pat1Own = await apiRequest('GET', `/api/consultations/${CONSULT1_ID}`, {
        headers: { Authorization: 'Bearer token-pat1' },
      });
      expect(pat1Own.status).toBe(200);

      const pat1Other = await apiRequest('GET', `/api/consultations/${CONSULT2_ID}`, {
        headers: { Authorization: 'Bearer token-pat1' },
      });
      expect([403, 404]).toContain(pat1Other.status);

      const docOnPatRoute = await apiRequest('GET', '/api/patient/consultations', {
        headers: { Authorization: 'Bearer token-doc1' },
      });
      expect(docOnPatRoute.status).toBe(403);
    });
  });
});
