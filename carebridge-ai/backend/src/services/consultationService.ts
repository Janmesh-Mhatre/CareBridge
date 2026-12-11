import { createSupabaseUserClient } from '../config/supabase.js';
import type { AuthenticatedUser, Consultation } from '../types/index.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from './auditService.js';

export async function getConsultationById(
  consultationId: string,
  user: AuthenticatedUser,
  accessToken: string
): Promise<Consultation> {
  const client = createSupabaseUserClient(accessToken);

  const { data, error } = await client
    .from('consultations')
    .select(
      'id, doctor_id, patient_id, consultation_date, reason_for_visit, consultation_notes, consultation_status, patient_visible, created_at, updated_at'
    )
    .eq('id', consultationId)
    .maybeSingle<Consultation>();

  if (error || !data) {
    throw new NotFoundError('Consultation not found');
  }

  // Defense-in-depth alongside RLS
  if (user.role === 'doctor' && data.doctor_id !== user.id) {
    throw new ForbiddenError('You are not authorized to view this consultation');
  }
  if (user.role === 'patient' && (data.patient_id !== user.id || !data.patient_visible)) {
    throw new ForbiddenError('You are not authorized to view this consultation');
  }

  await recordAuditLog({
    actorId: user.id,
    action: 'consultation.view',
    resourceType: 'consultation',
    resourceId: data.id,
  });

  return data;
}
