import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// In-memory synthetic store simulating Supabase Auth + PostgreSQL + RLS behavior for unit tests
const DOCTOR_ID = '11111111-1111-4111-8111-111111111111';
const PATIENT_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_PATIENT_ID = '33333333-3333-4333-8333-333333333333';
const CONSULTATION_ID = '44444444-4444-4444-8444-444444444444';
const OTHER_CONSULTATION_ID = '55555555-5555-4555-8555-555555555555';

interface MockProfile {
  id: string;
  full_name: string;
  email: string;
  role: 'doctor' | 'patient';
  created_at: string;
  updated_at: string;
}

const mockProfiles = new Map<string, MockProfile>();
const mockUsersByEmail = new Map<string, { id: string; password: string }>();
const mockConsultations = [
  {
    id: CONSULTATION_ID,
    doctor_id: DOCTOR_ID,
    patient_id: PATIENT_ID,
    consultation_date: '2026-12-08T10:00:00.000Z',
    consultation_notes: 'Synthetic follow-up consultation note.',
    consultation_status: 'completed',
    created_at: '2026-12-08T10:00:00.000Z',
    updated_at: '2026-12-08T10:00:00.000Z',
  },
  {
    id: OTHER_CONSULTATION_ID,
    doctor_id: DOCTOR_ID,
    patient_id: OTHER_PATIENT_ID,
    consultation_date: '2026-12-09T10:00:00.000Z',
    consultation_notes: 'Synthetic note for another patient.',
    consultation_status: 'scheduled',
    created_at: '2026-12-09T10:00:00.000Z',
    updated_at: '2026-12-09T10:00:00.000Z',
  },
];

const mockRelationships = [
  {
    id: '66666666-6666-4666-8666-666666666666',
    doctor_id: DOCTOR_ID,
    patient_id: PATIENT_ID,
    relationship_status: 'active',
    created_at: '2026-12-01T00:00:00.000Z',
  },
];

function tokenToUserId(token?: string): string | null {
  if (!token) return null;
  if (token === 'token-doctor') return DOCTOR_ID;
  if (token === 'token-patient') return PATIENT_ID;
  if (token === 'token-other-patient') return OTHER_PATIENT_ID;
  if (token.startsWith('token-')) return token.slice('token-'.length);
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
    order: () => builder,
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

    if (table === 'audit_logs' && insertPayload) {
      return { data: { id: 'audit-1', ...insertPayload }, error: null };
    }

    if (table === 'profiles') {
      if (insertPayload) {
        const p: MockProfile = {
          id: String(insertPayload.id),
          full_name: String(insertPayload.full_name),
          email: String(insertPayload.email),
          role: insertPayload.role as 'doctor' | 'patient',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        mockProfiles.set(p.id, p);
        return { data: p, error: null };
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
        return { data: updated, error: null };
      }
      const targetId = String(filters.id);
      const profile = mockProfiles.get(targetId) ?? null;
      return { data: profile, error: profile ? null : { message: 'Not found' } };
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
        .map((r) => ({
          ...r,
          patient: mockProfiles.get(r.patient_id) ?? null,
          doctor: mockProfiles.get(r.doctor_id) ?? null,
        }));
      return { data: rows, error: null };
    }

    if (table === 'consultations') {
      const rows = mockConsultations.filter((c) => {
        if (filters.id && c.id !== filters.id) return false;
        if (filters.doctor_id && c.doctor_id !== filters.doctor_id) return false;
        if (filters.patient_id && c.patient_id !== filters.patient_id) return false;
        // Simulate RLS isolation when called with a user token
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
          const id = '99999999-9999-4999-8999-999999999999';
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

  mockProfiles.set(DOCTOR_ID, {
    id: DOCTOR_ID,
    full_name: 'Dr. Elena Vance',
    email: 'doctor@carebridge.test',
    role: 'doctor',
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
  });
  mockUsersByEmail.set('doctor@carebridge.test', { id: DOCTOR_ID, password: 'Password123!' });

  mockProfiles.set(PATIENT_ID, {
    id: PATIENT_ID,
    full_name: 'Maya Lin',
    email: 'patient@carebridge.test',
    role: 'patient',
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
  });
  mockUsersByEmail.set('patient@carebridge.test', { id: PATIENT_ID, password: 'Password123!' });

  mockProfiles.set(OTHER_PATIENT_ID, {
    id: OTHER_PATIENT_ID,
    full_name: 'Sam Patel',
    email: 'other@carebridge.test',
    role: 'patient',
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
  });
  mockUsersByEmail.set('other@carebridge.test', { id: OTHER_PATIENT_ID, password: 'Password123!' });
});

describe('CareBridge Phase 1 Backend API', () => {
  it('GET /api/health returns service status', async () => {
    const res = await apiRequest('GET', '/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', service: 'carebridge-backend' });
  });

  describe('Authentication & Registration', () => {
    it('registers a patient account and forces patient role', async () => {
      const res = await apiRequest('POST', '/api/auth/register', {
        body: {
          email: 'newpatient@carebridge.test',
          password: 'StrongPassword123!',
          full_name: 'New Patient',
        },
      });
      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('patient');
      expect(res.body.session.access_token).toBeTruthy();
    });

    it('rejects self-assigned doctor role without provisioning secret', async () => {
      const res = await apiRequest('POST', '/api/auth/register', {
        body: {
          email: 'rogue@carebridge.test',
          password: 'StrongPassword123!',
          full_name: 'Rogue User',
          role: 'doctor',
        },
      });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('DOCTOR_PROVISION_REQUIRED');
    });

    it('allows doctor registration when valid provisioning secret is provided', async () => {
      const res = await apiRequest('POST', '/api/auth/register', {
        headers: { 'x-doctor-provision-secret': 'test-doctor-provision-secret-1234' },
        body: {
          email: 'newdoc@carebridge.test',
          password: 'StrongPassword123!',
          full_name: 'Dr. New Clinician',
          role: 'doctor',
        },
      });
      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('doctor');
    });

    it('logs in with valid credentials and rejects invalid credentials', async () => {
      const ok = await apiRequest('POST', '/api/auth/login', {
        body: {
          email: 'patient@carebridge.test',
          password: 'Password123!',
        },
      });
      expect(ok.status).toBe(200);
      expect(ok.body.user.role).toBe('patient');

      const bad = await apiRequest('POST', '/api/auth/login', {
        body: {
          email: 'patient@carebridge.test',
          password: 'WrongPassword',
        },
      });
      expect(bad.status).toBe(401);
    });
  });

  describe('Authentication Middleware & Validation', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = await apiRequest('GET', '/api/auth/me');
      expect(res.status).toBe(401);

      const invalid = await apiRequest('GET', '/api/auth/me', {
        headers: { Authorization: 'Bearer invalid-jwt' },
      });
      expect(invalid.status).toBe(401);
    });

    it('rejects invalid input and role-escalation attempts on profile update', async () => {
      const res = await apiRequest('PATCH', '/api/profiles/me', {
        headers: { Authorization: 'Bearer token-patient' },
        body: { full_name: 'Maya Lin', role: 'doctor' },
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('rejects non-UUID consultation id', async () => {
      const res = await apiRequest('GET', '/api/consultations/not-a-uuid', {
        headers: { Authorization: 'Bearer token-patient' },
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Role-Based Access Control & Data Isolation', () => {
    it('allows doctor to view assigned patients and consultations, but blocks patient-only endpoints', async () => {
      const patientsRes = await apiRequest('GET', '/api/doctor/patients', {
        headers: { Authorization: 'Bearer token-doctor' },
      });
      expect(patientsRes.status).toBe(200);
      expect(patientsRes.body.patients).toHaveLength(1);
      expect(patientsRes.body.patients[0].patient.id).toBe(PATIENT_ID);

      const forbiddenRes = await apiRequest('GET', '/api/patient/consultations', {
        headers: { Authorization: 'Bearer token-doctor' },
      });
      expect(forbiddenRes.status).toBe(403);
    });

    it('allows patient to view their own doctors/consultations, but blocks doctor-only endpoints', async () => {
      const consultsRes = await apiRequest('GET', '/api/patient/consultations', {
        headers: { Authorization: 'Bearer token-patient' },
      });
      expect(consultsRes.status).toBe(200);
      expect(consultsRes.body.consultations).toHaveLength(1);
      expect(consultsRes.body.consultations[0].id).toBe(CONSULTATION_ID);

      const doctorsRes = await apiRequest('GET', '/api/patient/doctors', {
        headers: { Authorization: 'Bearer token-patient' },
      });
      expect(doctorsRes.status).toBe(200);
      expect(doctorsRes.body.doctors).toHaveLength(1);
      expect(doctorsRes.body.doctors[0].doctor.id).toBe(DOCTOR_ID);

      const forbiddenRes = await apiRequest('GET', '/api/doctor/patients', {
        headers: { Authorization: 'Bearer token-patient' },
      });
      expect(forbiddenRes.status).toBe(403);
    });

    it('prevents a patient from accessing another patient consultation', async () => {
      const ownRes = await apiRequest('GET', `/api/consultations/${CONSULTATION_ID}`, {
        headers: { Authorization: 'Bearer token-patient' },
      });
      expect(ownRes.status).toBe(200);

      const otherRes = await apiRequest('GET', `/api/consultations/${OTHER_CONSULTATION_ID}`, {
        headers: { Authorization: 'Bearer token-patient' },
      });
      expect([403, 404]).toContain(otherRes.status);
    });
  });
});
