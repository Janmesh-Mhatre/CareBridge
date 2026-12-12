import { z } from 'zod';

export const proposedFollowUpSchema = z.object({
  action: z.string().trim().min(1, 'Follow-up action is required').max(300),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be YYYY-MM-DD')
    .nullable()
    .optional()
    .default(null),
  description: z.string().trim().max(1000).optional().default(''),
});

export const structuredAiOutputSchema = z.object({
  main_concern: z.string().trim().max(500).default(''),
  consultation_summary: z.string().trim().min(1, 'Consultation summary is required').max(4000),
  recorded_observations: z.array(z.string().trim().max(500)).default([]),
  doctor_recorded_instructions: z.array(z.string().trim().max(500)).default([]),
  patient_friendly_explanation: z
    .string()
    .trim()
    .min(1, 'Patient-friendly explanation is required')
    .max(4000),
  proposed_followups: z.array(proposedFollowUpSchema).default([]),
  missing_information: z.array(z.string().trim().max(500)).default([]),
  uncertainties: z.array(z.string().trim().max(500)).default([]),
});

export const generateSummaryRequestSchema = z.object({
  consultation_id: z.string().uuid('Consultation ID must be a valid UUID'),
  main_concern: z.string().trim().max(300).optional(),
  consultation_notes: z.string().trim().max(5000).optional(),
  observations: z.string().trim().max(3000).optional(),
  instructions: z.string().trim().max(3000).optional(),
  next_steps: z.string().trim().max(3000).optional(),
});

export const updateDraftSchema = z
  .object({
    main_concern: z.string().trim().max(500),
    consultation_summary: z.string().trim().min(1, 'Consultation summary is required').max(4000),
    recorded_observations: z.array(z.string().trim().max(500)),
    doctor_recorded_instructions: z.array(z.string().trim().max(500)),
    patient_friendly_explanation: z
      .string()
      .trim()
      .min(1, 'Patient-friendly explanation is required')
      .max(4000),
    proposed_followups: z.array(proposedFollowUpSchema),
    missing_information: z.array(z.string().trim().max(500)).optional().default([]),
    uncertainties: z.array(z.string().trim().max(500)).optional().default([]),
  })
  .strict();

export const rejectDraftSchema = z
  .object({
    rejection_reason: z.string().trim().max(500).optional(),
  })
  .strict();

export type ProposedFollowUp = z.infer<typeof proposedFollowUpSchema>;
export type StructuredAiOutput = z.infer<typeof structuredAiOutputSchema>;
export type GenerateSummaryRequest = z.infer<typeof generateSummaryRequestSchema>;
export type UpdateDraftInput = z.infer<typeof updateDraftSchema>;
export type RejectDraftInput = z.infer<typeof rejectDraftSchema>;
