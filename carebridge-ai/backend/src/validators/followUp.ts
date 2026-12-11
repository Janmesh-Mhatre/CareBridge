import { z } from 'zod';

export const patientIdParamsSchema = z.object({
  patientId: z.string().uuid('Patient ID must be a valid UUID'),
});

export const followUpIdParamsSchema = z.object({
  id: z.string().uuid('Follow-up ID must be a valid UUID'),
});

export const createFollowUpSchema = z.object({
  patient_id: z.string().uuid('Patient ID must be a valid UUID'),
  consultation_id: z.string().uuid('Consultation ID must be a valid UUID').nullable().optional(),
  title: z.string().trim().min(2, 'Follow-up title is required').max(300),
  instructions: z.string().trim().max(2000).optional().default(''),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be YYYY-MM-DD')
    .nullable()
    .optional(),
  status: z.enum(['pending', 'in_progress', 'overdue', 'resolved']).optional().default('pending'),
  patient_visible: z.boolean().optional().default(true),
});

export const doctorUpdateFollowUpSchema = z
  .object({
    title: z.string().trim().min(2).max(300).optional(),
    instructions: z.string().trim().max(2000).optional(),
    due_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be YYYY-MM-DD')
      .nullable()
      .optional(),
    status: z.enum(['pending', 'in_progress', 'overdue', 'resolved']).optional(),
    patient_visible: z.boolean().optional(),
  })
  .strict();

export const patientUpdateFollowUpSchema = z
  .object({
    status: z.enum(['resolved']),
  })
  .strict();

export type CreateFollowUpInput = z.infer<typeof createFollowUpSchema>;
export type DoctorUpdateFollowUpInput = z.infer<typeof doctorUpdateFollowUpSchema>;
export type PatientUpdateFollowUpInput = z.infer<typeof patientUpdateFollowUpSchema>;
