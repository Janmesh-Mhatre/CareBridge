import { z } from 'zod';

export const consultationIdParamsSchema = z.object({
  id: z.string().uuid('Consultation ID must be a valid UUID'),
});

export const createConsultationSchema = z.object({
  patient_id: z.string().uuid('Patient ID must be a valid UUID'),
  consultation_date: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Consultation date must be a valid date'),
  reason_for_visit: z.string().trim().min(1, 'Reason for visit is required').max(300),
  consultation_notes: z.string().trim().min(1, 'Consultation notes are required').max(5000),
  consultation_status: z.enum(['scheduled', 'completed', 'cancelled']).optional().default('completed'),
  patient_visible: z.boolean().optional().default(true),
});

export type CreateConsultationInput = z.infer<typeof createConsultationSchema>;
