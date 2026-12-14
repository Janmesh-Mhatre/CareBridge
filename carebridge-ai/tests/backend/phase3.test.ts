import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const DOC1_ID = '11111111-1111-4111-8111-111111111111';
const DOC2_ID = '22222222-2222-4222-8222-222222222222';
const PAT1_ID = '33333333-3333-4333-8333-333333333333';
const PAT2_ID = '44444444-4444-4444-8444-444444444444';
const CONSULT1_ID = '55555555-5555-4555-8555-555555555555';

const VALID_AI_OUTPUT = {
  main_concern: 'Blood pressure follow-up',
  consultation_summary: 'Patient reports stable home blood pressure readings.',
  recorded_observations: ['BP 122/78 mmHg'],
  doctor_recorded_instructions: ['Continue current medication as prescribed'],
  patient_friendly_explanation: 'Your blood pressure readings are stable. Please continue your current plan.',
  proposed_followups: [
    { action: 'Repeat blood pressure check', due_date: null, description: 'Check again at next visit' },
  ],
  missing_information: [],
  uncertainties: [],
};

const profiles = new Map<string, Record<string, unknown>>();
let consultations: Array<Record<string, unknown>> = [];
let aiDrafts: Array<Record<string, unknown>> = [];
let followUps: Array<Record<string, unknown>> = [];
const relationships = [
  { id: 'r-1', doctor_id: DOC1_ID, patient_id: PAT1_ID, relationship_status: 'active' },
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
  let insertPayload: Record<string, unknown> | Array<Record<string, unknown>> | null = null;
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
    insert: (payload: Record<string, unknown> | Array<Record<string, unknown>>) => {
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
      const p = filters.id ? profiles.get(String(filters.id)) ?? null : null;
      return { data: p ? [p] : [], error: null };
    }

    if (table === 'doctor_patient_relationships') {
      const rows = relationships.filter((r) => {
        if (filters.doctor_id && r.doctor_id !== filters.doctor_id) return false;
        if (filters.patient_id && r.patient_id !== filters.patient_id) return false;
        if (filters.relationship_status && r.relationship_status !== filters.relationship_status) return false;
        return true;
      });
      return { data: rows, error: null };
    }

    if (table === 'consultations') {
      if (updatePayload) {
        const target = consultations.find((c) => c.id === filters.id);
        if (target) Object.assign(target, updatePayload);
        return { data: target ? [target] : [], error: null };
      }
      const rows = consultations
        .filter((c) => {
          if (filters.id && c.id !== filters.id) return false;
          if (filters.doctor_id && c.doctor_id !== filters.doctor_id) return false;
          if (filters.patient_id && c.patient_id !== filters.patient_id) return false;
          if (filters.patient_visible !== undefined && c.patient_visible !== filters.patient_visible) return false;
          return true;
        })
        .map((c) => ({
          ...c,
          doctor: profiles.get(String(c.doctor_id)) ?? null,
          patient: profiles.get(String(c.patient_id)) ?? null,
        }));
      return { data: rows, error: null };
    }

    if (table === 'consultation_ai_drafts') {
      if (insertPayload && !Array.isArray(insertPayload)) {
        const created = {
          id: 'draft-1111-1111-1111-111111111111',
          ...insertPayload,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          patient: profiles.get(String(insertPayload.patient_id)) ?? null,
          consultation: consultations.find((c) => c.id === insertPayload!.consultation_id) ?? null,
        };
        aiDrafts.push(created);
        return { data: created, error: null };
      }
      if (updatePayload) {
        const target = aiDrafts.find(
          (d) =>
            (!filters.id || d.id === filters.id) &&
            (!filters.consultation_id || d.consultation_id === filters.consultation_id)
        );
        if (!target) return { data: null, error: { message: 'Not found' } };
        Object.assign(target, updatePayload, { updated_at: new Date().toISOString() });
        return { data: target, error: null };
      }
      const rows = aiDrafts.filter((d) => {
        if (filters.id && d.id !== filters.id) return false;
        if (filters.consultation_id && d.consultation_id !== filters.consultation_id) return false;
        if (filters.doctor_id && d.doctor_id !== filters.doctor_id) return false;
        if (filters.patient_id && d.patient_id !== filters.patient_id) return false;
        if (filters.approval_status && d.approval_status !== filters.approval_status) return false;
        if (inFilters.consultation_id && !inFilters.consultation_id.includes(d.consultation_id)) return false;
        // Simulate RLS: patients only see approved drafts belonging to them
        if (actorId === PAT1_ID || actorId === PAT2_ID) {
          if (d.patient_id !== actorId || d.approval_status !== 'approved') return false;
        }
        return true;
      });
      return { data: rows, error: null };
    }

    if (table === 'follow_ups') {
      if (Array.isArray(insertPayload)) {
        for (const item of insertPayload) {
          followUps.push({ id: `fu-${followUps.length + 1}`, ...item });
        }
        return { data: followUps, error: null };
      }
      return { data: followUps.filter((f) => !filters.consultation_id || f.consultation_id === filters.consultation_id), error: null };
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

import { env } from '../../backend/src/config/env.js';
import { generateStructuredConsultationDraft } from '../../backend/src/ai/groqService.js';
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
  vi.unstubAllGlobals();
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
  vi.restoreAllMocks();
  profiles.clear();
  profiles.set(DOC1_ID, { id: DOC1_ID, carebridge_id: 'CB-DOC-1001', full_name: 'Dr. Aarav Sharma', role: 'doctor' });
  profiles.set(DOC2_ID, { id: DOC2_ID, carebridge_id: 'CB-DOC-1002', full_name: 'Dr. Meera Patel', role: 'doctor' });
  profiles.set(PAT1_ID, { id: PAT1_ID, carebridge_id: 'CB-PAT-2001', full_name: 'Rahul Verma', role: 'patient' });
  profiles.set(PAT2_ID, { id: PAT2_ID, carebridge_id: 'CB-PAT-2002', full_name: 'Ananya Desai', role: 'patient' });

  consultations = [
    {
      id: CONSULT1_ID,
      doctor_id: DOC1_ID,
      patient_id: PAT1_ID,
      consultation_date: '2026-12-12T09:00:00.000Z',
      reason_for_visit: 'Blood pressure follow-up',
      consultation_notes: 'BP 122/78 mmHg. Continue current medication. Repeat BP check at next visit.',
      consultation_status: 'completed',
      patient_visible: true,
    },
  ];
  aiDrafts = [];
  followUps = [];
});

describe('CareBridge Phase 3 Groq Service Unit Tests', () => {
  it('throws 503 when GROQ_API_KEY is missing', async () => {
    const prevKey = env.GROQ_API_KEY;
    (env as { GROQ_API_KEY?: string }).GROQ_API_KEY = undefined;
    await expect(
      generateStructuredConsultationDraft({
        consultationDate: '2026-12-12',
        mainConcern: 'Checkup',
        consultationNotes: 'Patient feels well.',
      })
    ).rejects.toMatchObject({ statusCode: 503, code: 'AI_NOT_CONFIGURED' });
    (env as { GROQ_API_KEY?: string }).GROQ_API_KEY = prevKey;
  });

  it('handles 429 rate limit, 400 invalid model, timeout, and malformed JSON', async () => {
    (env as { GROQ_API_KEY?: string }).GROQ_API_KEY = 'test-groq-key';
    const originalFetch = globalThis.fetch;

    // 429 rate limit
    globalThis.fetch = vi.fn().mockResolvedValueOnce(new Response('', { status: 429 })) as typeof fetch;
    await expect(
      generateStructuredConsultationDraft({
        consultationDate: '2026-12-12',
        mainConcern: 'Checkup',
        consultationNotes: 'Notes',
      })
    ).rejects.toMatchObject({ statusCode: 429, code: 'AI_RATE_LIMIT' });

    // 400 invalid model
    globalThis.fetch = vi.fn().mockResolvedValueOnce(new Response('', { status: 400 })) as typeof fetch;
    await expect(
      generateStructuredConsultationDraft({
        consultationDate: '2026-12-12',
        mainConcern: 'Checkup',
        consultationNotes: 'Notes',
      })
    ).rejects.toMatchObject({ statusCode: 502, code: 'AI_BAD_MODEL_OR_REQUEST' });

    // Malformed non-JSON output
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ choices: [{ message: { content: 'not json' } }] }), { status: 200 })
    ) as typeof fetch;
    await expect(
      generateStructuredConsultationDraft({
        consultationDate: '2026-12-12',
        mainConcern: 'Checkup',
        consultationNotes: 'Notes',
      })
    ).rejects.toMatchObject({ statusCode: 502, code: 'AI_INVALID_OUTPUT' });

    // Timeout (AbortError)
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    globalThis.fetch = vi.fn().mockRejectedValueOnce(abortErr) as typeof fetch;
    await expect(
      generateStructuredConsultationDraft({
        consultationDate: '2026-12-12',
        mainConcern: 'Checkup',
        consultationNotes: 'Notes',
      })
    ).rejects.toMatchObject({ statusCode: 504, code: 'AI_TIMEOUT' });

    globalThis.fetch = originalFetch;
  });
});

describe('CareBridge Phase 3 AI Consultation Workflow & Security', () => {
  it('executes full workflow: generate -> review -> edit -> reject -> approve -> patient visible', async () => {
    (env as { GROQ_API_KEY?: string }).GROQ_API_KEY = 'test-groq-key';
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('api.groq.com')) {
        return new Response(
          JSON.stringify({ choices: [{ message: { content: JSON.stringify(VALID_AI_OUTPUT) } }] }),
          { status: 200 }
        );
      }
      return realFetch(input, init);
    }) as typeof fetch;

    // 1. Unrelated doctor & patient cannot generate AI summary
    const patGen = await apiRequest('POST', '/api/ai/generate-summary', {
      token: 'token-pat1',
      body: { consultation_id: CONSULT1_ID },
    });
    expect(patGen.status).toBe(403);

    const doc2Gen = await apiRequest('POST', '/api/ai/generate-summary', {
      token: 'token-doc2',
      body: { consultation_id: CONSULT1_ID },
    });
    expect(doc2Gen.status).toBe(403);

    // 2. Authorized doctor generates AI draft
    const gen = await apiRequest('POST', '/api/ai/generate-summary', {
      token: 'token-doc1',
      body: { consultation_id: CONSULT1_ID },
    });
    expect(gen.status).toBe(201);
    expect(gen.body.draft.approval_status).toBe('draft');
    // Original consultation notes remain intact
    expect(consultations[0].consultation_notes).toBe(
      'BP 122/78 mmHg. Continue current medication. Repeat BP check at next visit.'
    );

    // 3. Patient cannot view unapproved draft
    const patDraftEndpoint = await apiRequest('GET', `/api/consultations/${CONSULT1_ID}/draft`, {
      token: 'token-pat1',
    });
    expect(patDraftEndpoint.status).toBe(403);

    const patConsultBefore = await apiRequest('GET', '/api/patient/consultations', {
      token: 'token-pat1',
    });
    expect(patConsultBefore.status).toBe(200);
    expect(patConsultBefore.body.consultations[0].approved_summary).toBeNull();

    // 4. Doctor edits and saves draft
    const edited = await apiRequest('PUT', `/api/consultations/${CONSULT1_ID}/draft`, {
      token: 'token-doc1',
      body: {
        ...VALID_AI_OUTPUT,
        patient_friendly_explanation: 'Clinician-edited patient explanation.',
      },
    });
    expect(edited.status).toBe(200);
    expect(edited.body.draft.patient_friendly_explanation).toBe('Clinician-edited patient explanation.');
    expect(edited.body.draft.last_edited_by).toBe(DOC1_ID);

    // 5. Doctor rejects draft -> still hidden from patient
    const rejected = await apiRequest('POST', `/api/consultations/${CONSULT1_ID}/reject`, {
      token: 'token-doc1',
      body: { rejection_reason: 'Needs clearer instructions' },
    });
    expect(rejected.status).toBe(200);
    expect(rejected.body.draft.approval_status).toBe('rejected');

    const patConsultRejected = await apiRequest('GET', '/api/patient/consultations', {
      token: 'token-pat1',
    });
    expect(patConsultRejected.body.consultations[0].approved_summary).toBeNull();

    // 6. Doctor approves draft -> visible to PAT1, never to PAT2
    const approved = await apiRequest('POST', `/api/consultations/${CONSULT1_ID}/approve`, {
      token: 'token-doc1',
    });
    expect(approved.status).toBe(200);
    expect(approved.body.draft.approval_status).toBe('approved');
    expect(approved.body.draft.approved_by).toBe(DOC1_ID);

    const patConsultAfter = await apiRequest('GET', '/api/patient/consultations', {
      token: 'token-pat1',
    });
    expect(patConsultAfter.status).toBe(200);
    expect(patConsultAfter.body.consultations[0].approved_summary.approval_status).toBe('approved');
    expect(patConsultAfter.body.consultations[0].approved_summary.patient_friendly_explanation).toBe(
      'Clinician-edited patient explanation.'
    );

    const pat2Consults = await apiRequest('GET', '/api/patient/consultations', {
      token: 'token-pat2',
    });
    expect(pat2Consults.status).toBe(200);
    expect(pat2Consults.body.consultations).toHaveLength(0);

    globalThis.fetch = realFetch;
  });
});
