import { createSupabaseUserClient, supabaseAdmin } from '../config/supabase.js';
import { syncPatientRequestToJsm } from '../integrations/atlassian/jsmService.js';
import type { AuthenticatedUser, Profile, RequestStatus } from '../types/index.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { CreateRequestInput } from '../validators/request.js';
import { recordAuditLog } from './auditService.js';

interface RequestRow {
  id: string;
  patient_id: string;
  consultation_id: string | null;
  subject: string;
  category: string;
  status: RequestStatus;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  patient?: Pick<Profile, 'id' | 'carebridge_id' | 'full_name'> | null;
  assignee?: Pick<Profile, 'id' | 'carebridge_id' | 'full_name'> | null;
  consultation?: { id: string; consultation_date: string; reason_for_visit: string } | null;
}

interface MessageRow {
  id: string;
  request_id: string;
  sender_id: string;
  message: string;
  created_at: string;
  sender?: Pick<Profile, 'id' | 'carebridge_id' | 'full_name' | 'role'> | null;
}

const REQUEST_SELECT = `
  id,
  patient_id,
  consultation_id,
  subject,
  category,
  status,
  assigned_to,
  created_at,
  updated_at,
  resolved_at,
  patient:profiles!patient_requests_patient_id_fkey (
    id,
    carebridge_id,
    full_name
  ),
  assignee:profiles!patient_requests_assigned_to_fkey (
    id,
    carebridge_id,
    full_name
  ),
  consultation:consultations!patient_requests_consultation_id_fkey (
    id,
    consultation_date,
    reason_for_visit
  )
`;

async function assertDoctorCanAccessPatient(
  doctorId: string,
  patientId: string,
  assignedTo: string | null,
  accessToken: string
): Promise<void> {
  if (assignedTo === doctorId) return;
  const client = createSupabaseUserClient(accessToken);
  const { data } = await client
    .from('doctor_patient_relationships')
    .select('id')
    .eq('doctor_id', doctorId)
    .eq('patient_id', patientId)
    .eq('relationship_status', 'active')
    .maybeSingle();

  if (!data) {
    throw new ForbiddenError('You are not authorized to access this patient request');
  }
}

async function fetchAuthorizedRequest(
  requestId: string,
  user: AuthenticatedUser,
  accessToken: string
): Promise<RequestRow> {
  const client = createSupabaseUserClient(accessToken);
  const { data, error } = await client
    .from('patient_requests')
    .select(REQUEST_SELECT)
    .eq('id', requestId)
    .maybeSingle<RequestRow>();

  if (error || !data) {
    throw new NotFoundError('Request not found');
  }

  if (user.role === 'patient' && data.patient_id !== user.id) {
    throw new ForbiddenError('You are not authorized to access this request');
  }

  if (user.role === 'doctor') {
    await assertDoctorCanAccessPatient(user.id, data.patient_id, data.assigned_to, accessToken);
  }

  return data;
}

async function attachLatestMessages(
  requests: RequestRow[],
  accessToken: string
): Promise<Array<RequestRow & { latest_message: MessageRow | null }>> {
  if (requests.length === 0) return [];
  const client = createSupabaseUserClient(accessToken);
  const ids = requests.map((r) => r.id);

  const { data: msgs } = await client
    .from('request_messages')
    .select(
      `
      id,
      request_id,
      sender_id,
      message,
      created_at,
      sender:profiles!request_messages_sender_id_fkey (
        id,
        carebridge_id,
        full_name,
        role
      )
    `
    )
    .in('request_id', ids)
    .order('created_at', { ascending: false })
    .returns<MessageRow[]>();

  const latestByReq = new Map<string, MessageRow>();
  for (const m of msgs ?? []) {
    if (!latestByReq.has(m.request_id)) {
      latestByReq.set(m.request_id, m);
    }
  }

  return requests.map((r) => ({
    ...r,
    latest_message: latestByReq.get(r.id) ?? null,
  }));
}

export async function createPatientRequest(
  patientId: string,
  accessToken: string,
  input: CreateRequestInput
) {
  const client = createSupabaseUserClient(accessToken);

  if (input.consultation_id) {
    const { data: consult } = await client
      .from('consultations')
      .select('id, patient_id, patient_visible')
      .eq('id', input.consultation_id)
      .maybeSingle<{ id: string; patient_id: string; patient_visible: boolean }>();

    if (!consult || consult.patient_id !== patientId || !consult.patient_visible) {
      throw new BadRequestError('Selected consultation is invalid or unavailable');
    }
  }

  const { data: created, error: reqError } = await client
    .from('patient_requests')
    .insert({
      patient_id: patientId,
      consultation_id: input.consultation_id ?? null,
      subject: input.subject,
      category: input.category,
      status: 'new',
      assigned_to: null,
    })
    .select(REQUEST_SELECT)
    .single<RequestRow>();

  if (reqError || !created) {
    throw new BadRequestError(reqError?.message || 'Failed to create request');
  }

  const { data: firstMsg, error: msgError } = await client
    .from('request_messages')
    .insert({
      request_id: created.id,
      sender_id: patientId,
      message: input.message,
    })
    .select(
      `
      id,
      request_id,
      sender_id,
      message,
      created_at,
      sender:profiles!request_messages_sender_id_fkey (
        id,
        carebridge_id,
        full_name,
        role
      )
    `
    )
    .single<MessageRow>();

  if (msgError || !firstMsg) {
    throw new BadRequestError(msgError?.message || 'Failed to save initial message');
  }

  await supabaseAdmin.from('request_status_history').insert({
    request_id: created.id,
    previous_status: null,
    new_status: 'new',
    changed_by: patientId,
  });

  await recordAuditLog({
    actorId: patientId,
    action: 'request.create',
    resourceType: 'patient_request',
    resourceId: created.id,
  });

  await syncPatientRequestToJsm(created.id);

  return {
    request: {
      ...created,
      latest_message: firstMsg,
    },
    messages: [firstMsg],
  };
}

export async function listPatientRequests(patientId: string, accessToken: string) {
  const client = createSupabaseUserClient(accessToken);

  const { data, error } = await client
    .from('patient_requests')
    .select(REQUEST_SELECT)
    .eq('patient_id', patientId)
    .order('updated_at', { ascending: false })
    .returns<RequestRow[]>();

  if (error) {
    throw new BadRequestError('Failed to retrieve your questions');
  }

  return attachLatestMessages(data ?? [], accessToken);
}

export async function listDoctorRequests(
  doctorId: string,
  accessToken: string,
  filters: { status?: RequestStatus; q?: string }
) {
  const client = createSupabaseUserClient(accessToken);

  let query = client
    .from('patient_requests')
    .select(REQUEST_SELECT)
    .order('updated_at', { ascending: false });

  if (filters.status) {
    query = query.eq('status', filters.status);
  }

  const { data, error } = await query.returns<RequestRow[]>();
  if (error) {
    throw new BadRequestError('Failed to retrieve patient requests');
  }

  const normalizedQ = filters.q?.trim().toLowerCase();
  const filtered = (data ?? []).filter((r) => {
    if (!normalizedQ) return true;
    return (
      r.subject.toLowerCase().includes(normalizedQ) ||
      (r.patient?.full_name ?? '').toLowerCase().includes(normalizedQ) ||
      (r.patient?.carebridge_id ?? '').toLowerCase().includes(normalizedQ)
    );
  });

  const enriched = await attachLatestMessages(filtered, accessToken);

  // Also return assignable doctors for the inbox owner dropdown
  const { data: doctors } = await supabaseAdmin
    .from('profiles')
    .select('id, carebridge_id, full_name')
    .eq('role', 'doctor')
    .order('full_name', { ascending: true });

  await recordAuditLog({
    actorId: doctorId,
    action: 'doctor.requests.list',
    resourceType: 'patient_request',
  });

  return {
    requests: enriched,
    assignable_staff: doctors ?? [],
  };
}

export async function getRequestDetail(
  requestId: string,
  user: AuthenticatedUser,
  accessToken: string
) {
  const reqRow = await fetchAuthorizedRequest(requestId, user, accessToken);
  const client = createSupabaseUserClient(accessToken);

  const { data: messages, error } = await client
    .from('request_messages')
    .select(
      `
      id,
      request_id,
      sender_id,
      message,
      created_at,
      sender:profiles!request_messages_sender_id_fkey (
        id,
        carebridge_id,
        full_name,
        role
      )
    `
    )
    .eq('request_id', requestId)
    .order('created_at', { ascending: true })
    .returns<MessageRow[]>();

  if (error) {
    throw new BadRequestError('Failed to retrieve conversation messages');
  }

  return {
    request: reqRow,
    messages: messages ?? [],
  };
}

export async function sendMessage(
  requestId: string,
  user: AuthenticatedUser,
  accessToken: string,
  messageText: string
) {
  const reqRow = await fetchAuthorizedRequest(requestId, user, accessToken);
  const client = createSupabaseUserClient(accessToken);

  const { data: savedMsg, error: msgError } = await client
    .from('request_messages')
    .insert({
      request_id: requestId,
      sender_id: user.id,
      message: messageText,
    })
    .select(
      `
      id,
      request_id,
      sender_id,
      message,
      created_at,
      sender:profiles!request_messages_sender_id_fkey (
        id,
        carebridge_id,
        full_name,
        role
      )
    `
    )
    .single<MessageRow>();

  if (msgError || !savedMsg) {
    throw new BadRequestError(msgError?.message || 'Failed to send message');
  }

  let nextStatus: RequestStatus = reqRow.status;
  if (user.role === 'doctor') {
    nextStatus = 'answered';
  } else if (user.role === 'patient' && (reqRow.status === 'answered' || reqRow.status === 'resolved')) {
    nextStatus = 'new';
  }

  const now = new Date().toISOString();
  const updateFields: Record<string, unknown> = {
    updated_at: now,
  };
  if (nextStatus !== reqRow.status) {
    updateFields.status = nextStatus;
    updateFields.resolved_at = null;
  }

  // Use supabaseAdmin for status transition so patient follow-up reopening works safely
  // without allowing patients to arbitrarily PATCH status directly.
  const { data: updatedReq } = await supabaseAdmin
    .from('patient_requests')
    .update(updateFields)
    .eq('id', requestId)
    .select(REQUEST_SELECT)
    .single<RequestRow>();

  if (nextStatus !== reqRow.status) {
    await supabaseAdmin.from('request_status_history').insert({
      request_id: requestId,
      previous_status: reqRow.status,
      new_status: nextStatus,
      changed_by: user.id,
    });
  }

  await recordAuditLog({
    actorId: user.id,
    action: 'request.message.send',
    resourceType: 'patient_request',
    resourceId: requestId,
  });

  if (nextStatus !== reqRow.status) {
    await syncPatientRequestToJsm(requestId);
  }

  return {
    message: savedMsg,
    request: updatedReq ?? { ...reqRow, status: nextStatus, updated_at: now },
  };
}

export async function updateRequestStatus(
  requestId: string,
  user: AuthenticatedUser,
  accessToken: string,
  newStatus: RequestStatus
) {
  const reqRow = await fetchAuthorizedRequest(requestId, user, accessToken);
  const client = createSupabaseUserClient(accessToken);

  const now = new Date().toISOString();
  const { data: updated, error } = await client
    .from('patient_requests')
    .update({
      status: newStatus,
      resolved_at: newStatus === 'resolved' ? now : null,
    })
    .eq('id', requestId)
    .select(REQUEST_SELECT)
    .single<RequestRow>();

  if (error || !updated) {
    throw new BadRequestError(error?.message || 'Failed to update request status');
  }

  if (newStatus !== reqRow.status) {
    await supabaseAdmin.from('request_status_history').insert({
      request_id: requestId,
      previous_status: reqRow.status,
      new_status: newStatus,
      changed_by: user.id,
    });
  }

  await recordAuditLog({
    actorId: user.id,
    action: 'request.status.update',
    resourceType: 'patient_request',
    resourceId: requestId,
  });

  await syncPatientRequestToJsm(requestId);

  return updated;
}

export async function assignRequest(
  requestId: string,
  user: AuthenticatedUser,
  accessToken: string,
  assignedTo: string | null
) {
  await fetchAuthorizedRequest(requestId, user, accessToken);

  if (assignedTo !== null) {
    const { data: targetProfile } = await supabaseAdmin
      .from('profiles')
      .select('id, role')
      .eq('id', assignedTo)
      .maybeSingle<{ id: string; role: string }>();

    if (!targetProfile || targetProfile.role !== 'doctor') {
      throw new BadRequestError('Requests can only be assigned to an authorized doctor');
    }
  }

  const client = createSupabaseUserClient(accessToken);
  const { data: updated, error } = await client
    .from('patient_requests')
    .update({ assigned_to: assignedTo })
    .eq('id', requestId)
    .select(REQUEST_SELECT)
    .single<RequestRow>();

  if (error || !updated) {
    throw new BadRequestError(error?.message || 'Failed to assign request');
  }

  await recordAuditLog({
    actorId: user.id,
    action: 'request.assign',
    resourceType: 'patient_request',
    resourceId: requestId,
  });

  await syncPatientRequestToJsm(requestId);

  return updated;
}
