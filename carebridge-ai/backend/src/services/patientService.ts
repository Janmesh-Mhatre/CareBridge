import { createSupabaseUserClient } from '../config/supabase.js';
import type { Consultation, DoctorPatientRelationship, FollowUp, FollowUpStatus, Profile } from '../types/index.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from './auditService.js';

interface RelationshipWithDoctor {
  id: string;
  relationship_status: DoctorPatientRelationship['relationship_status'];
  created_at: string;
  doctor: Pick<Profile, 'id' | 'carebridge_id' | 'full_name' | 'role'> | null;
}

interface ConsultationWithDoctor extends Consultation {
  doctor?: Pick<Profile, 'id' | 'carebridge_id' | 'full_name'> | null;
}

interface FollowUpWithDoctor extends FollowUp {
  doctor?: Pick<Profile, 'id' | 'carebridge_id' | 'full_name'> | null;
}

export async function getPatientConsultations(patientId: string, accessToken: string) {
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
      doctor:profiles!consultations_doctor_id_fkey (
        id,
        carebridge_id,
        full_name
      )
    `
    )
    .eq('patient_id', patientId)
    .eq('patient_visible', true)
    .order('consultation_date', { ascending: false })
    .returns<ConsultationWithDoctor[]>();

  if (error) {
    throw new BadRequestError('Failed to retrieve consultations');
  }

  await recordAuditLog({
    actorId: patientId,
    action: 'patient.consultations.list',
    resourceType: 'consultation',
  });

  const list = data ?? [];
  if (list.length === 0) return [];

  const consultationIds = list.map((c) => c.id);
  const { data: approvedDrafts } = await client
    .from('consultation_ai_drafts')
    .select(
      `
      consultation_id,
      main_concern,
      consultation_summary,
      doctor_recorded_instructions,
      patient_friendly_explanation,
      proposed_followups,
      approval_status,
      approved_at,
      approver:profiles!consultation_ai_drafts_approved_by_fkey (
        full_name,
        carebridge_id
      )
    `
    )
    .in('consultation_id', consultationIds)
    .eq('patient_id', patientId)
    .eq('approval_status', 'approved');

  const summaryByConsult = new Map<string, Record<string, unknown>>();
  for (const row of approvedDrafts ?? []) {
    summaryByConsult.set(String((row as { consultation_id: string }).consultation_id), row as Record<string, unknown>);
  }

  return list.map((c) => ({
    ...c,
    approved_summary: summaryByConsult.get(c.id) ?? null,
  }));
}

export async function getPatientDoctors(patientId: string, accessToken: string) {
  const client = createSupabaseUserClient(accessToken);

  const { data, error } = await client
    .from('doctor_patient_relationships')
    .select(
      `
      id,
      relationship_status,
      created_at,
      doctor:profiles!doctor_patient_relationships_doctor_id_fkey (
        id,
        carebridge_id,
        full_name,
        role
      )
    `
    )
    .eq('patient_id', patientId)
    .eq('relationship_status', 'active')
    .returns<RelationshipWithDoctor[]>();

  if (error) {
    throw new BadRequestError('Failed to retrieve assigned doctors');
  }

  await recordAuditLog({
    actorId: patientId,
    action: 'patient.doctors.list',
    resourceType: 'doctor_patient_relationship',
  });

  return (data ?? [])
    .filter((row) => row.doctor !== null)
    .map((row) => ({
      relationship_id: row.id,
      relationship_status: row.relationship_status,
      linked_at: row.created_at,
      doctor: row.doctor,
    }));
}

export async function getPatientFollowUps(patientId: string, accessToken: string) {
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
      doctor:profiles!follow_ups_doctor_id_fkey (
        id,
        carebridge_id,
        full_name
      )
    `
    )
    .eq('patient_id', patientId)
    .eq('patient_visible', true)
    .order('due_date', { ascending: true })
    .returns<FollowUpWithDoctor[]>();

  if (error) {
    throw new BadRequestError('Failed to retrieve follow-ups');
  }

  await recordAuditLog({
    actorId: patientId,
    action: 'patient.follow_ups.list',
    resourceType: 'follow_up',
  });

  return data ?? [];
}

export async function updatePatientFollowUpStatus(
  patientId: string,
  followUpId: string,
  accessToken: string,
  status: FollowUpStatus
) {
  const client = createSupabaseUserClient(accessToken);

  const { data: existing, error: fetchError } = await client
    .from('follow_ups')
    .select('id, patient_id, patient_visible')
    .eq('id', followUpId)
    .maybeSingle<Pick<FollowUp, 'id' | 'patient_id' | 'patient_visible'>>();

  if (fetchError || !existing) {
    throw new NotFoundError('Follow-up not found');
  }
  if (existing.patient_id !== patientId || !existing.patient_visible) {
    throw new ForbiddenError('You are not authorized to update this follow-up');
  }

  const { data, error } = await client
    .from('follow_ups')
    .update({ status })
    .eq('id', followUpId)
    .eq('patient_id', patientId)
    .eq('patient_visible', true)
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
      doctor:profiles!follow_ups_doctor_id_fkey (
        id,
        carebridge_id,
        full_name
      )
    `
    )
    .single<FollowUpWithDoctor>();

  if (error || !data) {
    throw new BadRequestError(error?.message || 'Failed to update follow-up');
  }

  await recordAuditLog({
    actorId: patientId,
    action: 'patient.follow_up.update',
    resourceType: 'follow_up',
    resourceId: data.id,
  });

  return data;
}
