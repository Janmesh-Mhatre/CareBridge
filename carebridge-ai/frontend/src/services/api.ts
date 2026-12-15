import type { FollowUpStatus, Role } from '../types';

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') ||
  'http://localhost:5000/api';

export interface AuthUser {
  id: string;
  carebridge_id?: string;
  carebridgeId?: string;
  full_name?: string;
  fullName?: string;
  role: Role;
}

export interface ProfileRecord {
  id: string;
  carebridge_id: string;
  full_name: string;
  role: Role;
  created_at: string;
  updated_at: string;
}

export interface DoctorPatientLink {
  relationship_id: string;
  relationship_status: 'active' | 'inactive' | 'pending';
  linked_at: string;
  patient: {
    id: string;
    carebridge_id: string;
    full_name: string;
    role: Role;
  };
}

export interface PatientDoctorLink {
  relationship_id: string;
  relationship_status: 'active' | 'inactive' | 'pending';
  linked_at: string;
  doctor: {
    id: string;
    carebridge_id: string;
    full_name: string;
    role: Role;
  };
}

export interface ProposedFollowUp {
  action: string;
  due_date: string | null;
  description: string;
}

export type AiApprovalStatus = 'draft' | 'approved' | 'rejected';

export interface ConsultationAiDraftRecord {
  id: string;
  consultation_id: string;
  doctor_id: string;
  patient_id: string;
  main_concern: string;
  consultation_summary: string;
  recorded_observations: string[];
  doctor_recorded_instructions: string[];
  patient_friendly_explanation: string;
  proposed_followups: ProposedFollowUp[];
  missing_information: string[];
  uncertainties: string[];
  ai_model: string;
  generated_at: string;
  last_edited_by: string | null;
  last_edited_at: string | null;
  approval_status: AiApprovalStatus;
  approved_by: string | null;
  approved_at: string | null;
  rejected_by: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  patient?: { id: string; carebridge_id: string; full_name: string } | null;
  consultation?: { id: string; consultation_date: string; reason_for_visit: string } | null;
}

export type RequestStatus = 'new' | 'in_progress' | 'answered' | 'resolved';

export type RequestCategory =
  | 'Consultation clarification'
  | 'Instructions clarification'
  | 'Follow-up question'
  | 'Test/report-related question'
  | 'Other';

export interface RequestMessageRecord {
  id: string;
  request_id: string;
  sender_id: string;
  message: string;
  created_at: string;
  sender?: {
    id: string;
    carebridge_id: string;
    full_name: string;
    role: Role;
  } | null;
}

export interface PatientRequestRecord {
  id: string;
  patient_id: string;
  consultation_id: string | null;
  subject: string;
  category: RequestCategory;
  status: RequestStatus;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  patient?: { id: string; carebridge_id: string; full_name: string } | null;
  assignee?: { id: string; carebridge_id: string; full_name: string } | null;
  consultation?: { id: string; consultation_date: string; reason_for_visit: string } | null;
  latest_message?: RequestMessageRecord | null;
}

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

export interface DoctorOperationalBriefing {
  provider_status: {
    rovo_direct_api: boolean;
    provider: string;
    reason: string;
  };
  metrics: {
    unanswered_requests: number;
    requests_waiting_over_24h: number;
    overdue_follow_ups: number;
    pending_ai_approvals: number;
  };
  suggested_knowledge: KnowledgePageSummary[];
}

export interface AssignableStaffMember {
  id: string;
  carebridge_id: string;
  full_name: string;
}

export interface ApprovedConsultationSummary {
  consultation_id: string;
  main_concern: string;
  consultation_summary: string;
  doctor_recorded_instructions: string[];
  patient_friendly_explanation: string;
  proposed_followups: ProposedFollowUp[];
  approval_status: 'approved';
  approved_at: string;
  approver?: { full_name: string; carebridge_id: string } | null;
}

export interface ConsultationRecord {
  id: string;
  doctor_id: string;
  patient_id: string;
  consultation_date: string;
  reason_for_visit: string;
  consultation_notes: string;
  consultation_status: 'scheduled' | 'completed' | 'cancelled';
  patient_visible: boolean;
  created_at: string;
  updated_at: string;
  patient?: { id: string; carebridge_id: string; full_name: string } | null;
  doctor?: { id: string; carebridge_id: string; full_name: string } | null;
  approved_summary?: ApprovedConsultationSummary | null;
}

export interface FollowUpRecord {
  id: string;
  consultation_id: string | null;
  doctor_id: string;
  patient_id: string;
  title: string;
  instructions: string;
  due_date: string | null;
  status: FollowUpStatus;
  patient_visible: boolean;
  created_at: string;
  updated_at: string;
  patient?: { id: string; carebridge_id: string; full_name: string } | null;
  doctor?: { id: string; carebridge_id: string; full_name: string } | null;
}

export interface PatientDetailResponse {
  patient: {
    id: string;
    carebridge_id: string;
    full_name: string;
    role: Role;
    created_at: string;
  };
  consultations: ConsultationRecord[];
  follow_ups: FollowUpRecord[];
}

export interface AuthResponse {
  user: AuthUser;
  session: {
    access_token: string;
    refresh_token: string;
    expires_at?: number;
  } | null;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError('Unable to reach the CareBridge backend server.', 0, 'NETWORK_ERROR');
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token && unauthorizedHandler) {
      unauthorizedHandler();
    }
    const message = data?.error?.message || `Request failed (${res.status})`;
    const code = data?.error?.code || 'API_ERROR';
    throw new ApiError(message, res.status, code);
  }

  return data as T;
}

export const authApi = {
  login(carebridge_id: string, password: string) {
    return request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ carebridge_id, password }),
    });
  },

  register(full_name: string, password: string) {
    return request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ full_name, password, role: 'patient' }),
    });
  },

  me(token: string) {
    return request<{ user: AuthUser }>('/auth/me', { method: 'GET' }, token);
  },

  logout(token: string) {
    return request<{ message: string }>('/auth/logout', { method: 'POST' }, token);
  },
};

export const profileApi = {
  getMe(token: string) {
    return request<{ profile: ProfileRecord }>('/profiles/me', { method: 'GET' }, token);
  },
  updateMe(token: string, full_name: string) {
    return request<{ profile: ProfileRecord }>(
      '/profiles/me',
      { method: 'PATCH', body: JSON.stringify({ full_name }) },
      token
    );
  },
};

export const doctorApi = {
  getPatients(token: string, query?: string) {
    const qs = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    return request<{ patients: DoctorPatientLink[] }>(`/doctor/patients${qs}`, { method: 'GET' }, token);
  },
  getPatientDetail(token: string, patientId: string) {
    return request<PatientDetailResponse>(`/doctor/patients/${patientId}`, { method: 'GET' }, token);
  },
  getConsultations(token: string) {
    return request<{ consultations: ConsultationRecord[] }>('/doctor/consultations', { method: 'GET' }, token);
  },
  createConsultation(
    token: string,
    payload: {
      patient_id: string;
      consultation_date: string;
      reason_for_visit: string;
      consultation_notes: string;
      consultation_status: 'scheduled' | 'completed' | 'cancelled';
      patient_visible: boolean;
    }
  ) {
    return request<{ consultation: ConsultationRecord }>(
      '/doctor/consultations',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },
  getFollowUps(token: string) {
    return request<{ follow_ups: FollowUpRecord[] }>('/doctor/follow-ups', { method: 'GET' }, token);
  },
  createFollowUp(
    token: string,
    payload: {
      patient_id: string;
      consultation_id?: string | null;
      title: string;
      instructions?: string;
      due_date?: string | null;
      status?: FollowUpStatus;
      patient_visible?: boolean;
    }
  ) {
    return request<{ follow_up: FollowUpRecord }>(
      '/doctor/follow-ups',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },
  updateFollowUp(
    token: string,
    followUpId: string,
    payload: {
      status?: FollowUpStatus;
      due_date?: string | null;
      instructions?: string;
      patient_visible?: boolean;
    }
  ) {
    return request<{ follow_up: FollowUpRecord }>(
      `/doctor/follow-ups/${followUpId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    );
  },
};

export const patientApi = {
  getDoctors(token: string) {
    return request<{ doctors: PatientDoctorLink[] }>('/patient/doctors', { method: 'GET' }, token);
  },
  getConsultations(token: string) {
    return request<{ consultations: ConsultationRecord[] }>('/patient/consultations', { method: 'GET' }, token);
  },
  getFollowUps(token: string) {
    return request<{ follow_ups: FollowUpRecord[] }>('/patient/follow-ups', { method: 'GET' }, token);
  },
  markFollowUpDone(token: string, followUpId: string) {
    return request<{ follow_up: FollowUpRecord }>(
      `/patient/follow-ups/${followUpId}`,
      { method: 'PATCH', body: JSON.stringify({ status: 'resolved' }) },
      token
    );
  },
};

export const aiApi = {
  generateSummary(
    token: string,
    payload: {
      consultation_id: string;
      main_concern?: string;
      consultation_notes?: string;
      observations?: string;
      instructions?: string;
      next_steps?: string;
    }
  ) {
    return request<{ draft: ConsultationAiDraftRecord }>(
      '/ai/generate-summary',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },
  listDrafts(token: string) {
    return request<{ drafts: ConsultationAiDraftRecord[] }>('/ai/drafts', { method: 'GET' }, token);
  },
  getDraft(token: string, consultationId: string) {
    return request<{ draft: ConsultationAiDraftRecord }>(
      `/consultations/${consultationId}/draft`,
      { method: 'GET' },
      token
    );
  },
  updateDraft(
    token: string,
    consultationId: string,
    payload: {
      main_concern: string;
      consultation_summary: string;
      recorded_observations: string[];
      doctor_recorded_instructions: string[];
      patient_friendly_explanation: string;
      proposed_followups: ProposedFollowUp[];
      missing_information?: string[];
      uncertainties?: string[];
    }
  ) {
    return request<{ draft: ConsultationAiDraftRecord }>(
      `/consultations/${consultationId}/draft`,
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    );
  },
  approveDraft(token: string, consultationId: string) {
    return request<{ draft: ConsultationAiDraftRecord }>(
      `/consultations/${consultationId}/approve`,
      { method: 'POST' },
      token
    );
  },
  rejectDraft(token: string, consultationId: string, rejection_reason?: string) {
    return request<{ draft: ConsultationAiDraftRecord }>(
      `/consultations/${consultationId}/reject`,
      { method: 'POST', body: JSON.stringify(rejection_reason ? { rejection_reason } : {}) },
      token
    );
  },
};

export const requestsApi = {
  create(
    token: string,
    payload: {
      subject: string;
      category: RequestCategory;
      consultation_id?: string | null;
      message: string;
    }
  ) {
    return request<{ request: PatientRequestRecord; messages: RequestMessageRecord[] }>(
      '/requests',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },
  listMy(token: string) {
    return request<{ requests: PatientRequestRecord[] }>('/requests/my', { method: 'GET' }, token);
  },
  listDoctorInbox(token: string, status?: RequestStatus, q?: string) {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (q?.trim()) params.set('q', q.trim());
    const qs = params.toString() ? `?${params.toString()}` : '';
    return request<{
      requests: PatientRequestRecord[];
      assignable_staff: AssignableStaffMember[];
    }>(`/doctor/requests${qs}`, { method: 'GET' }, token);
  },
  getById(token: string, requestId: string) {
    return request<{ request: PatientRequestRecord; messages: RequestMessageRecord[] }>(
      `/requests/${requestId}`,
      { method: 'GET' },
      token
    );
  },
  sendMessage(token: string, requestId: string, message: string) {
    return request<{ message: RequestMessageRecord; request: PatientRequestRecord }>(
      `/requests/${requestId}/messages`,
      { method: 'POST', body: JSON.stringify({ message }) },
      token
    );
  },
  updateStatus(token: string, requestId: string, status: RequestStatus) {
    return request<{ request: PatientRequestRecord }>(
      `/requests/${requestId}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      token
    );
  },
  assign(token: string, requestId: string, assigned_to: string | null) {
    return request<{ request: PatientRequestRecord }>(
      `/requests/${requestId}/assign`,
      { method: 'PATCH', body: JSON.stringify({ assigned_to }) },
      token
    );
  },
};

export const knowledgeApi = {
  listPages(token: string, query?: string) {
    const qs = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    return request<{ pages: KnowledgePageSummary[] }>(`/knowledge/pages${qs}`, { method: 'GET' }, token);
  },
  getPage(token: string, pageId: string) {
    return request<{ page: KnowledgePageDetail }>(`/knowledge/pages/${pageId}`, { method: 'GET' }, token);
  },
  getDoctorBriefing(token: string) {
    return request<DoctorOperationalBriefing>('/doctor/intelligence/briefing', { method: 'GET' }, token);
  },
};
