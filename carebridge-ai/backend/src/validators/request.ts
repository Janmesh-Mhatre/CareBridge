import { z } from 'zod';

export const REQUEST_CATEGORIES = [
  'Consultation clarification',
  'Instructions clarification',
  'Follow-up question',
  'Test/report-related question',
  'Other',
] as const;

export const REQUEST_STATUSES = ['new', 'in_progress', 'answered', 'resolved'] as const;

export const requestIdParamsSchema = z.object({
  id: z.string().uuid('Request ID must be a valid UUID'),
});

export const createRequestSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(2, 'Subject must be at least 2 characters')
    .max(200, 'Subject must not exceed 200 characters'),
  category: z.enum(REQUEST_CATEGORIES),
  consultation_id: z.string().uuid('Consultation ID must be a valid UUID').nullable().optional(),
  message: z
    .string()
    .trim()
    .min(1, 'Please enter your question')
    .max(3000, 'Message must not exceed 3000 characters'),
});

export const addMessageSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(3000, 'Message must not exceed 3000 characters'),
});

export const updateRequestStatusSchema = z
  .object({
    status: z.enum(REQUEST_STATUSES),
  })
  .strict();

export const assignRequestSchema = z
  .object({
    assigned_to: z.string().uuid('Assignee ID must be a valid UUID').nullable(),
  })
  .strict();

export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type AddMessageInput = z.infer<typeof addMessageSchema>;
export type UpdateRequestStatusInput = z.infer<typeof updateRequestStatusSchema>;
export type AssignRequestInput = z.infer<typeof assignRequestSchema>;
