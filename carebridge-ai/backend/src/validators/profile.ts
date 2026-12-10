import { z } from 'zod';

export const updateProfileSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(120, 'Full name must not exceed 120 characters'),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
