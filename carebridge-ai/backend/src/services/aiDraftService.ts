import { generateStructuredConsultationDraft } from '../ai/groqService.js';
import { createSupabaseUserClient } from '../config/supabase.js';
import { syncFollowUpToJira } from '../integrations/atlassian/jiraService.js';
import type { Consultation, ConsultationAiDraft, Profile } from '../types/index.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { GenerateSummaryRequest, UpdateDraftInput } from '../validators/ai.js';
import { recordAuditLog } from './auditService.js';

interface DraftWithRelations extends ConsultationAiDraft {
  patient?: Pick<Profile, 'id' | 'carebridge_id' | 'full_name'> | null;
  consultation?: Pick<Consultation, 'id' | 'consultation_date' | 'reason_for_visit'> | null;
}

const DRAFT_SELECT = `
  id,
  consultation_id,
  doctor_id,
  patient_id,
  main_concern,
  consultation_summary,
  recorded_observations,
  doctor_recorded_instructions,
  patient_friendly_explanation,
  proposed_followups,
  missing_information,
  uncertainties,
  ai_model,
  generated_at,
  last_edited_by,
  last_edited_at,
  approval_status,
  approved_by,
  approved_at,
  rejected_by,
  rejected_at,
  rejection_reason,
  created_at,
  updated_at,
  patient:profiles!consultation_ai_drafts_patient_id_fkey (
    id,
    carebridge_id,
    full_name
  ),
  consultation:consultations!consultation_ai_drafts_consultation_id_fkey (
    id,
    consultation_date,
    reason_for_visit
  )
`;

async function assertDoctorOwnsConsultation(
  consultationId: string,
  doctorId: string,
  accessToken: string
): Promise<Consultation> {
  const client = createSupabaseUserClient(accessToken);

  const { data: consultation, error } = await client
    .from('consultations')
    .select(
      'id, doctor_id, patient_id, consultation_date, reason_for_visit, consultation_notes, consultation_status, patient_visible, created_at, updated_at'
    )
    .eq('id', consultationId)
    .maybeSingle<Consultation>();

  if (error || !consultation) {
    throw new NotFoundError('Consultation not found');
  }

  if (consultation.doctor_id !== doctorId) {
    throw new ForbiddenError('You are not authorized to manage AI drafts for this consultation');
  }

  const { data: rel } = await client
    .from('doctor_patient_relationships')
    .select('id')
    .eq('doctor_id', doctorId)
    .eq('patient_id', consultation.patient_id)
    .eq('relationship_status', 'active')
    .maybeSingle();

  if (!rel) {
    throw new ForbiddenError('No active doctor-patient relationship for this consultation');
  }

  return consultation;
}

export async function generateConsultationDraft(
  doctorId: string,
  accessToken: string,
  input: GenerateSummaryRequest
): Promise<DraftWithRelations> {
  const consultation = await assertDoctorOwnsConsultation(
    input.consultation_id,
    doctorId,
    accessToken
  );

  const mainConcern = input.main_concern?.trim() || consultation.reason_for_visit;
  const notes = input.consultation_notes?.trim() || consultation.consultation_notes;

  if (!notes) {
    throw new BadRequestError('Consultation notes are required to generate an AI summary');
  }

  const { output, model } = await generateStructuredConsultationDraft({
    consultationDate: consultation.consultation_date,
    mainConcern,
    consultationNotes: notes,
    observations: input.observations,
    instructions: input.instructions,
    nextSteps: input.next_steps,
  });

  const client = createSupabaseUserClient(accessToken);
  const now = new Date().toISOString();

  const { data: existing } = await client
    .from('consultation_ai_drafts')
    .select('id')
    .eq('consultation_id', consultation.id)
    .maybeSingle<{ id: string }>();

  const payload = {
    consultation_id: consultation.id,
    doctor_id: doctorId,
    patient_id: consultation.patient_id,
    main_concern: output.main_concern || mainConcern,
    consultation_summary: output.consultation_summary,
    recorded_observations: output.recorded_observations,
    doctor_recorded_instructions: output.doctor_recorded_instructions,
    patient_friendly_explanation: output.patient_friendly_explanation,
    proposed_followups: output.proposed_followups,
    missing_information: output.missing_information,
    uncertainties: output.uncertainties,
    ai_model: model,
    generated_at: now,
    approval_status: 'draft' as const,
    approved_by: null,
    approved_at: null,
    rejected_by: null,
    rejected_at: null,
    rejection_reason: null,
  };

  const query = existing
    ? client
        .from('consultation_ai_drafts')
        .update(payload)
        .eq('id', existing.id)
        .eq('doctor_id', doctorId)
    : client.from('consultation_ai_drafts').insert(payload);

  const { data: saved, error: saveError } = await query
    .select(DRAFT_SELECT)
    .single<DraftWithRelations>();

  if (saveError || !saved) {
    throw new BadRequestError(saveError?.message || 'Failed to save AI draft');
  }

  await recordAuditLog({
    actorId: doctorId,
    action: 'ai.draft.generate',
    resourceType: 'consultation_ai_draft',
    resourceId: saved.id,
  });

  return saved;
}

export async function listDoctorDrafts(
  doctorId: string,
  accessToken: string
): Promise<DraftWithRelations[]> {
  const client = createSupabaseUserClient(accessToken);
  const { data, error } = await client
    .from('consultation_ai_drafts')
    .select(DRAFT_SELECT)
    .eq('doctor_id', doctorId)
    .order('updated_at', { ascending: false })
    .returns<DraftWithRelations[]>();

  if (error) {
    throw new BadRequestError('Failed to retrieve AI drafts');
  }

  return data ?? [];
}

export async function getConsultationDraft(
  consultationId: string,
  doctorId: string,
  accessToken: string
): Promise<DraftWithRelations> {
  await assertDoctorOwnsConsultation(consultationId, doctorId, accessToken);
  const client = createSupabaseUserClient(accessToken);

  const { data, error } = await client
    .from('consultation_ai_drafts')
    .select(DRAFT_SELECT)
    .eq('consultation_id', consultationId)
    .eq('doctor_id', doctorId)
    .maybeSingle<DraftWithRelations>();

  if (error || !data) {
    throw new NotFoundError('AI draft not found for this consultation');
  }

  return data;
}

export async function updateConsultationDraft(
  consultationId: string,
  doctorId: string,
  accessToken: string,
  input: UpdateDraftInput
): Promise<DraftWithRelations> {
  await assertDoctorOwnsConsultation(consultationId, doctorId, accessToken);
  const client = createSupabaseUserClient(accessToken);

  const { data: existing, error: fetchError } = await client
    .from('consultation_ai_drafts')
    .select('id')
    .eq('consultation_id', consultationId)
    .eq('doctor_id', doctorId)
    .maybeSingle<{ id: string }>();

  if (fetchError || !existing) {
    throw new NotFoundError('AI draft not found for this consultation');
  }

  const now = new Date().toISOString();
  const { data: updated, error: updateError } = await client
    .from('consultation_ai_drafts')
    .update({
      main_concern: input.main_concern,
      consultation_summary: input.consultation_summary,
      recorded_observations: input.recorded_observations,
      doctor_recorded_instructions: input.doctor_recorded_instructions,
      patient_friendly_explanation: input.patient_friendly_explanation,
      proposed_followups: input.proposed_followups,
      missing_information: input.missing_information,
      uncertainties: input.uncertainties,
      last_edited_by: doctorId,
      last_edited_at: now,
      approval_status: 'draft',
      approved_by: null,
      approved_at: null,
      rejected_by: null,
      rejected_at: null,
      rejection_reason: null,
    })
    .eq('id', existing.id)
    .eq('doctor_id', doctorId)
    .select(DRAFT_SELECT)
    .single<DraftWithRelations>();

  if (updateError || !updated) {
    throw new BadRequestError(updateError?.message || 'Failed to update AI draft');
  }

  await recordAuditLog({
    actorId: doctorId,
    action: 'ai.draft.edit',
    resourceType: 'consultation_ai_draft',
    resourceId: updated.id,
  });

  return updated;
}

export async function approveConsultationDraft(
  consultationId: string,
  doctorId: string,
  accessToken: string
): Promise<DraftWithRelations> {
  const consultation = await assertDoctorOwnsConsultation(consultationId, doctorId, accessToken);
  const client = createSupabaseUserClient(accessToken);

  const { data: draft, error: fetchError } = await client
    .from('consultation_ai_drafts')
    .select(DRAFT_SELECT)
    .eq('consultation_id', consultationId)
    .eq('doctor_id', doctorId)
    .maybeSingle<DraftWithRelations>();

  if (fetchError || !draft) {
    throw new NotFoundError('AI draft not found for this consultation');
  }

  if (!draft.consultation_summary.trim() || !draft.patient_friendly_explanation.trim()) {
    throw new BadRequestError(
      'Consultation summary and patient-friendly explanation must be non-empty before approval'
    );
  }

  const now = new Date().toISOString();
  const { data: approved, error: approveError } = await client
    .from('consultation_ai_drafts')
    .update({
      approval_status: 'approved',
      approved_by: doctorId,
      approved_at: now,
      rejected_by: null,
      rejected_at: null,
      rejection_reason: null,
    })
    .eq('id', draft.id)
    .eq('doctor_id', doctorId)
    .select(DRAFT_SELECT)
    .single<DraftWithRelations>();

  if (approveError || !approved) {
    throw new BadRequestError(approveError?.message || 'Failed to approve AI draft');
  }

  // Ensure the consultation is marked visible to the patient upon approval
  if (!consultation.patient_visible) {
    await client
      .from('consultations')
      .update({ patient_visible: true })
      .eq('id', consultation.id)
      .eq('doctor_id', doctorId);
  }

  // Publish approved follow-ups if any proposed follow-ups are present and not yet created
  if (Array.isArray(approved.proposed_followups) && approved.proposed_followups.length > 0) {
    const { data: existingFollowUps } = await client
      .from('follow_ups')
      .select('id')
      .eq('consultation_id', consultation.id)
      .limit(1);

    if (!existingFollowUps || existingFollowUps.length === 0) {
      const rows = approved.proposed_followups
        .filter((f) => f.action?.trim())
        .map((f) => ({
          consultation_id: consultation.id,
          doctor_id: doctorId,
          patient_id: consultation.patient_id,
          title: f.action.trim(),
          instructions: f.description?.trim() ?? '',
          due_date: f.due_date ?? null,
          status: 'pending' as const,
          patient_visible: true,
        }));

      if (rows.length > 0) {
        const { data: insertedFollowUps } = await client
          .from('follow_ups')
          .insert(rows)
          .select('id');

        for (const fu of insertedFollowUps ?? []) {
          await syncFollowUpToJira(String((fu as { id: string }).id));
        }
      }
    }
  }

  await recordAuditLog({
    actorId: doctorId,
    action: 'ai.draft.approve',
    resourceType: 'consultation_ai_draft',
    resourceId: approved.id,
  });

  return approved;
}

export async function rejectConsultationDraft(
  consultationId: string,
  doctorId: string,
  accessToken: string,
  rejectionReason?: string
): Promise<DraftWithRelations> {
  await assertDoctorOwnsConsultation(consultationId, doctorId, accessToken);
  const client = createSupabaseUserClient(accessToken);

  const { data: draft, error: fetchError } = await client
    .from('consultation_ai_drafts')
    .select('id')
    .eq('consultation_id', consultationId)
    .eq('doctor_id', doctorId)
    .maybeSingle<{ id: string }>();

  if (fetchError || !draft) {
    throw new NotFoundError('AI draft not found for this consultation');
  }

  const now = new Date().toISOString();
  const { data: rejected, error: rejectError } = await client
    .from('consultation_ai_drafts')
    .update({
      approval_status: 'rejected',
      rejected_by: doctorId,
      rejected_at: now,
      rejection_reason: rejectionReason?.trim() || null,
      approved_by: null,
      approved_at: null,
    })
    .eq('id', draft.id)
    .eq('doctor_id', doctorId)
    .select(DRAFT_SELECT)
    .single<DraftWithRelations>();

  if (rejectError || !rejected) {
    throw new BadRequestError(rejectError?.message || 'Failed to reject AI draft');
  }

  await recordAuditLog({
    actorId: doctorId,
    action: 'ai.draft.reject',
    resourceType: 'consultation_ai_draft',
    resourceId: rejected.id,
  });

  return rejected;
}
