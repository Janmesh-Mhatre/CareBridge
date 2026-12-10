import { createSupabaseUserClient } from '../config/supabase.js';
import type { Consultation, DoctorPatientRelationship, Profile } from '../types/index.js';
import { BadRequestError } from '../utils/errors.js';
import { recordAuditLog } from './auditService.js';

interface RelationshipWithPatient {
  id: string;
  relationship_status: DoctorPatientRelationship['relationship_status'];
  created_at: string;
  patient: Pick<Profile, 'id' | 'carebridge_id' | 'full_name' | 'role'> | null;
}

export async function getDoctorPatients(doctorId: string, accessToken: string) {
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

  return (data ?? [])
    .filter((row) => row.patient !== null)
    .map((row) => ({
      relationship_id: row.id,
      relationship_status: row.relationship_status,
      linked_at: row.created_at,
      patient: row.patient,
    }));
}

export async function getDoctorConsultations(doctorId: string, accessToken: string) {
  const client = createSupabaseUserClient(accessToken);

  const { data, error } = await client
    .from('consultations')
    .select('id, doctor_id, patient_id, consultation_date, consultation_notes, consultation_status, created_at, updated_at')
    .eq('doctor_id', doctorId)
    .order('consultation_date', { ascending: false })
    .returns<Consultation[]>();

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
