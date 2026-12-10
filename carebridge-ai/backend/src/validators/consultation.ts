import { z } from 'zod';

export const consultationIdParamsSchema = z.object({
  id: z.string().uuid('Consultation ID must be a valid UUID'),
});

export const createConsultationSchema = z.object({
  patient_id: z.string().uuid('Patient ID must be a valid UUID'),
  consultation_date: z.string().datetime('Consultation date must be a valid ISO-8601 timestamp'),
  consultation_notes: z.string().trim().max(5000).default(''),
  consultation_status: z.enum(['scheduled', 'completed', 'cancelled']).optional().default('scheduled'),
});

export type CreateConsultationInput = z.infer<typeof createConsultationSchema>;
