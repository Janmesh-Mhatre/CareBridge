import { createSupabaseUserClient } from '../config/supabase.js';
import { syncFollowUpToJira } from '../integrations/atlassian/jiraService.js';
import type { Consultation, DoctorPatientRelationship, FollowUp, Profile } from '../types/index.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { CreateConsultationInput } from '../validators/consultation.js';
import type { CreateFollowUpInput, DoctorUpdateFollowUpInput } from '../validators/followUp.js';
import { recordAuditLog } from './auditService.js';

interface RelationshipWithPatient {
  id: string;
  relationship_status: DoctorPatientRelationship['relationship_status'];
  created_at: string;
  patient: Pick<Profile, 'id' | 'carebridge_id' | 'full_name' | 'role'> | null;
}

interface ConsultationWithPatient extends Consultation {
  patient?: Pick<Profile, 'id' | 'carebridge_id' | 'full_name'> | null;
}

interface FollowUpWithPatient extends FollowUp {
  patient?: Pick<Profile, 'id' | 'carebridge_id' | 'full_name'> | null;
}

async function assertActivePatientLink(
  doctorId: string,
  patientId: string,
  accessToken: string
): Promise<void> {
  const client = createSupabaseUserClient(accessToken);
  const { data, error } = await client
    .from('doctor_patient_relationships')
    .select('id')
    .eq('doctor_id', doctorId)
    .eq('patient_id', patientId)
    .eq('relationship_status', 'active')
    .maybeSingle();

  if (error || !data) {
    throw new ForbiddenError('You are not authorized to access or manage this patient');
  }
}

export async function getDoctorPatients(doctorId: string, accessToken: string, query?: string) {
  const client = createSupabaseUserClient(accessToken);

  const { data, error } = await client
    .from('doctor_patient_relationships')
    .select(
      `
      id,
      relationship_status,
      created_at,
      patient:profiles!doctor_patient_relationships_patient_id_fkey (
        id,
        carebridge_id,
        full_name,
        role
      )
    `
    )
    .eq('doctor_id', doctorId)
    .eq('relationship_status', 'active')
    .returns<RelationshipWithPatient[]>();

  if (error) {
    throw new BadRequestError('Failed to retrieve authorized patients');
  }

  await recordAuditLog({
    actorId: doctorId,
    action: 'doctor.patients.list',
    resourceType: 'doctor_patient_relationship',
  });

  const normalizedQuery = query?.trim().toLowerCase();

  return (data ?? [])
    .filter((row) => row.patient !== null)
    .filter((row) => {
      if (!normalizedQuery || !row.patient) return true;
      return (
        row.patient.full_name.toLowerCase().includes(normalizedQuery) ||
        row.patient.carebridge_id.toLowerCase().includes(normalizedQuery)
      );
    })
    .map((row) => ({
      relationship_id: row.id,
      relationship_status: row.relationship_status,
      linked_at: row.created_at,
      patient: row.patient!,
    }));
}

export async function getDoctorPatientDetail(
  doctorId: string,
  patientId: string,
  accessToken: string
) {
  await assertActivePatientLink(doctorId, patientId, accessToken);
  const client = createSupabaseUserClient(accessToken);

  const [patientRes, consultationsRes, followUpsRes] = await Promise.all([
    client
      .from('profiles')
      .select('id, carebridge_id, full_name, role, created_at')
      .eq('id', patientId)
      .single<Pick<Profile, 'id' | 'carebridge_id' | 'full_name' | 'role' | 'created_at'>>(),
    client
      .from('consultations')
      .select('id, doctor_id, patient_id, consultation_date, reason_for_visit, consultation_notes, consultation_status, patient_visible, created_at, updated_at')
      .eq('doctor_id', doctorId)
      .eq('patient_id', patientId)
      .order('consultation_date', { ascending: false })
      .returns<Consultation[]>(),
    client
      .from('follow_ups')
      .select('id, consultation_id, doctor_id, patient_id, title, instructions, due_date, status, patient_visible, created_at, updated_at')
      .eq('doctor_id', doctorId)
      .eq('patient_id', patientId)
      .order('due_date', { ascending: true })
      .returns<FollowUp[]>(),
  ]);

  if (patientRes.error || !patientRes.data) {
    throw new NotFoundError('Patient not found');
  }

  await recordAuditLog({
    actorId: doctorId,
    action: 'doctor.patient.view',
    resourceType: 'profile',
    resourceId: patientId,
  });

  return {
    patient: patientRes.data,
    consultations: consultationsRes.data ?? [],
    follow_ups: followUpsRes.data ?? [],
  };
}

export async function getDoctorConsultations(doctorId: string, accessToken: string) {
  const client = createSupabaseUserClient(accessToken);

  const { data, error } = await client
    .from('consultations')
    .select(
      `
      id,
      doctor_id,
      patient_id,
      consultation_date,
      reason_for_visit,
      consultation_notes,
      consultation_status,
      patient_visible,
      created_at,
      updated_at,
      patient:profiles!consultations_patient_id_fkey (
        id,
        carebridge_id,
        full_name
      )
    `
    )
    .eq('doctor_id', doctorId)
    .order('consultation_date', { ascending: false })
    .returns<ConsultationWithPatient[]>();

  if (error) {
    throw new BadRequestError('Failed to retrieve doctor consultations');
  }

  await recordAuditLog({
    actorId: doctorId,
    action: 'doctor.consultations.list',
    resourceType: 'consultation',
  });

  return data ?? [];
}

export async function createDoctorConsultation(
  doctorId: string,
  accessToken: string,
  input: CreateConsultationInput
) {
  await assertActivePatientLink(doctorId, input.patient_id, accessToken);
  const client = createSupabaseUserClient(accessToken);

  const normalizedDate = input.consultation_date.includes('T')
    ? input.consultation_date
    : `${input.consultation_date}T09:00:00.000Z`;

  const { data, error } = await client
    .from('consultations')
    .insert({
      doctor_id: doctorId,
      patient_id: input.patient_id,
      consultation_date: normalizedDate,
      reason_for_visit: input.reason_for_visit,
      consultation_notes: input.consultation_notes,
      consultation_status: input.consultation_status,
      patient_visible: input.patient_visible,
    })
    .select(
      `
      id,
      doctor_id,
      patient_id,
      consultation_date,
      reason_for_visit,
      consultation_notes,
      consultation_status,
      patient_visible,
      created_at,
      updated_at,
      patient:profiles!consultations_patient_id_fkey (
        id,
        carebridge_id,
        full_name
      )
    `
    )
    .single<ConsultationWithPatient>();

  if (error || !data) {
    throw new BadRequestError(error?.message || 'Failed to create consultation');
  }

  await recordAuditLog({
    actorId: doctorId,
    action: 'doctor.consultation.create',
    resourceType: 'consultation',
    resourceId: data.id,
  });

  return data;
}

export async function getDoctorFollowUps(doctorId: string, accessToken: string) {
  const client = createSupabaseUserClient(accessToken);

  const { data, error } = await client
    .from('follow_ups')
    .select(
      `
      id,
      consultation_id,
      doctor_id,
      patient_id,
      title,
      instructions,
      due_date,
      status,
      patient_visible,
      created_at,
      updated_at,
      patient:profiles!follow_ups_patient_id_fkey (
        id,
        carebridge_id,
        full_name
      )
    `
    )
    .eq('doctor_id', doctorId)
    .order('created_at', { ascending: false })
    .returns<FollowUpWithPatient[]>();

  if (error) {
    throw new BadRequestError('Failed to retrieve follow-ups');
  }

  await recordAuditLog({
    actorId: doctorId,
    action: 'doctor.follow_ups.list',
    resourceType: 'follow_up',
  });

  return data ?? [];
}

export async function createDoctorFollowUp(
  doctorId: string,
  accessToken: string,
  input: CreateFollowUpInput
) {
  await assertActivePatientLink(doctorId, input.patient_id, accessToken);
  const client = createSupabaseUserClient(accessToken);

  if (input.consultation_id) {
    const { data: consult } = await client
      .from('consultations')
      .select('id, doctor_id, patient_id')
      .eq('id', input.consultation_id)
      .maybeSingle<Pick<Consultation, 'id' | 'doctor_id' | 'patient_id'>>();

    if (!consult || consult.doctor_id !== doctorId || consult.patient_id !== input.patient_id) {
      throw new BadRequestError('Consultation does not match the selected patient and doctor');
    }
  }

  const { data, error } = await client
    .from('follow_ups')
    .insert({
      doctor_id: doctorId,
      patient_id: input.patient_id,
      consultation_id: input.consultation_id ?? null,
      title: input.title,
      instructions: input.instructions,
      due_date: input.due_date ?? null,
      status: input.status,
      patient_visible: input.patient_visible,
    })
    .select(
      `
      id,
      consultation_id,
      doctor_id,
      patient_id,
      title,
      instructions,
      due_date,
      status,
      patient_visible,
      created_at,
      updated_at,
      patient:profiles!follow_ups_patient_id_fkey (
        id,
        carebridge_id,
        full_name
      )
    `
    )
    .single<FollowUpWithPatient>();

  if (error || !data) {
    throw new BadRequestError(error?.message || 'Failed to create follow-up');
  }

  await recordAuditLog({
    actorId: doctorId,
    action: 'doctor.follow_up.create',
    resourceType: 'follow_up',
    resourceId: data.id,
  });

  await syncFollowUpToJira(data.id);

  return data;
}

export async function updateDoctorFollowUp(
  doctorId: string,
  followUpId: string,
  accessToken: string,
  input: DoctorUpdateFollowUpInput
) {
  const client = createSupabaseUserClient(accessToken);

  const { data: existing, error: fetchError } = await client
    .from('follow_ups')
    .select('id, doctor_id, patient_id')
    .eq('id', followUpId)
    .maybeSingle<Pick<FollowUp, 'id' | 'doctor_id' | 'patient_id'>>();

  if (fetchError || !existing) {
    throw new NotFoundError('Follow-up not found');
  }
  if (existing.doctor_id !== doctorId) {
    throw new ForbiddenError('You are not authorized to update this follow-up');
  }

  const { data, error } = await client
    .from('follow_ups')
    .update(input)
    .eq('id', followUpId)
    .eq('doctor_id', doctorId)
    .select(
      `
      id,
      consultation_id,
      doctor_id,
      patient_id,
      title,
      instructions,
      due_date,
      status,
      patient_visible,
      created_at,
      updated_at,
      patient:profiles!follow_ups_patient_id_fkey (
        id,
        carebridge_id,
        full_name
      )
    `
    )
    .single<FollowUpWithPatient>();

  if (error || !data) {
    throw new BadRequestError(error?.message || 'Failed to update follow-up');
  }

  await recordAuditLog({
    actorId: doctorId,
    action: 'doctor.follow_up.update',
    resourceType: 'follow_up',
    resourceId: data.id,
  });

  await syncFollowUpToJira(data.id);

  return data;
}
