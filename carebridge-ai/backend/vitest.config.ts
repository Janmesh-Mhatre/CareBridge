import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['../tests/backend/**/*.test.ts', 'src/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_ANON_KEY: 'test-anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
      FRONTEND_URL: 'http://localhost:5173',
      DOCTOR_PROVISION_SECRET: 'test-doctor-provision-secret-1234',
      GROQ_API_KEY: '',
      ATLASSIAN_SITE_URL: '',
      ATLASSIAN_USER_EMAIL: '',
      ATLASSIAN_API_TOKEN: '',
      JSM_SERVICE_DESK_ID: '',
      JSM_REQUEST_TYPE_ID: '',
      CONFLUENCE_SPACE_KEY: 'CCK',
      FORGE_SHARED_SECRET: 'test-forge-shared-secret-1234',
    },
  },
});
