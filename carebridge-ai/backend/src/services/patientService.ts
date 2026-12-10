import { createSupabaseUserClient } from '../config/supabase.js';
import type { Consultation, DoctorPatientRelationship, Profile } from '../types/index.js';
import { BadRequestError } from '../utils/errors.js';
import { recordAuditLog } from './auditService.js';

interface RelationshipWithDoctor {
  id: string;
  relationship_status: DoctorPatientRelationship['relationship_status'];
  created_at: string;
  doctor: Pick<Profile, 'id' | 'carebridge_id' | 'full_name' | 'role'> | null;
}

export async function getPatientConsultations(patientId: string, accessToken: string) {
  const client = createSupabaseUserClient(accessToken);

  const { data, error } = await client
    .from('consultations')
    .select('id, doctor_id, patient_id, consultation_date, consultation_notes, consultation_status, created_at, updated_at')
    .eq('patient_id', patientId)
    .order('consultation_date', { ascending: false })
    .returns<Consultation[]>();

  if (error) {
    throw new BadRequestError('Failed to retrieve consultations');
  }

  await recordAuditLog({
    actorId: patientId,
    action: 'patient.consultations.list',
    resourceType: 'consultation',
  });

  return data ?? [];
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
