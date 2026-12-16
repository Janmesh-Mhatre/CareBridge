import { z } from 'zod';

const CAREBRIDGE_ID_REGEX = /^CB-(DOC|PAT)-\d{4,}$/i;

export const registerSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(120, 'Full name must not exceed 120 characters'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must not exceed 128 characters'),
  role: z.enum(['patient', 'doctor']).optional().default('patient'),
});

export const loginSchema = z.object({
  carebridge_id: z
    .string()
    .trim()
    .regex(CAREBRIDGE_ID_REGEX, 'Enter a valid CareBridge ID (e.g. CB-DOC-1001 or CB-PAT-2001)')
    .transform((val) => val.toUpperCase()),
  password: z.string().min(1, 'Password is required'),
});

export const atlassianMappingSchema = z
  .object({
    carebridge_id: z
      .string()
      .trim()
      .regex(/^CB-DOC-\d{4,}$/i, 'Atlassian mapping is restricted to doctor CareBridge IDs (e.g. CB-DOC-1001)')
      .transform((val) => val.toUpperCase()),
    atlassian_account_id: z
      .string()
      .trim()
      .min(5, 'Atlassian accountId must be at least 5 characters')
      .max(128, 'Atlassian accountId must not exceed 128 characters')
      .nullable(),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type AtlassianMappingInput = z.infer<typeof atlassianMappingSchema>;
