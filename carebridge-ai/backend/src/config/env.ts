import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const isTest = process.env.NODE_ENV === 'test';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  SUPABASE_URL: isTest
    ? z.string().url().default('https://example.supabase.co')
    : z.string().url('SUPABASE_URL must be a valid URL'),
  SUPABASE_ANON_KEY: isTest
    ? z.string().min(1).default('test-anon-key')
    : z.string().min(1, 'SUPABASE_ANON_KEY is required'),
  SUPABASE_SERVICE_ROLE_KEY: isTest
    ? z.string().min(1).default('test-service-role-key')
    : z.string().min(1, 'SUPABASE_SERVICE_ROLE_KEY is required'),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),
  CORS_ORIGINS: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().optional()
  ),
  DOCTOR_PROVISION_SECRET: z.string().min(16).optional(),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  GROQ_API_KEY: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().min(1).optional()
  ),
  GROQ_MODEL: z.string().min(1).default('openai/gpt-oss-120b'),
  GROQ_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),
  ATLASSIAN_SITE_URL: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().url('ATLASSIAN_SITE_URL must be a valid URL').optional()
  ),
  ATLASSIAN_USER_EMAIL: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().email('ATLASSIAN_USER_EMAIL must be a valid email').optional()
  ),
  ATLASSIAN_API_TOKEN: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().min(1).optional()
  ),
  JIRA_PROJECT_KEY: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().min(1).default('CBF')
  ),
  JIRA_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
  JSM_SERVICE_DESK_ID: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().min(1).optional()
  ),
  JSM_REQUEST_TYPE_ID: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().min(1).optional()
  ),
  JSM_PROJECT_KEY: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().min(1).default('CBP')
  ),
  CONFLUENCE_SPACE_KEY: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().min(1).default('CCK')
  ),
  FORGE_SHARED_SECRET: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().min(16).optional()
  ),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
