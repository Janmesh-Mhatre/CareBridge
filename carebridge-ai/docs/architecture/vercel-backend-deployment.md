# CareBridge AI — Backend Deployment on Vercel

## Vercel Project Settings
- **Root Directory:** `carebridge-ai/backend`
- **Framework Preset:** Other
- **Install Command:** `npm install --include=dev` *(required when `NODE_ENV=production` is set in Vercel so `typescript` and `@types/*` in `devDependencies` are installed)*
- **Build Command:** `npm run build` (runs `tsc` and outputs to `dist/`)
- **Output Directory:** `dist` (created by `tsc`; serverless entry point is `api/index.ts`, routed via `vercel.json`)
- **Node.js Version:** 22.x (or 20.x+)

## Required Environment Variables (Set in Vercel Project Settings, never in Git)
- `NODE_ENV=production`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` *(server-side only)*
- `FRONTEND_URL` *(e.g. `https://your-carebridge-frontend.vercel.app`)*
- `CORS_ORIGINS` *(optional comma-separated additional origins)*
- `DOCTOR_PROVISION_SECRET` *(min 16 characters)*
- `GROQ_API_KEY`
- `GROQ_MODEL` *(default `openai/gpt-oss-120b`)*
- `ATLASSIAN_SITE_URL`, `ATLASSIAN_USER_EMAIL`, `ATLASSIAN_API_TOKEN`
- `JIRA_PROJECT_KEY=CBF`
- `JSM_SERVICE_DESK_ID=1`, `JSM_REQUEST_TYPE_ID=2`, `JSM_PROJECT_KEY=CBP`
- `CONFLUENCE_SPACE_KEY=CCK`
- `FORGE_SHARED_SECRET` *(min 16 characters, matching Forge `CAREBRIDGE_FORGE_SECRET`)*

## Verification After Deployment
1. Verify health check: `GET https://<your-backend>.vercel.app/api/health` → `200 { "status": "ok", "service": "carebridge-backend" }`.
2. Update `atlassian/carebridge-forge-app/manifest.yml` `permissions.external.fetch.backend` with your `*.vercel.app` domain, then run `forge deploy`, `forge install`, and `forge variables set CAREBRIDGE_BACKEND_URL https://<your-backend>.vercel.app CAREBRIDGE_FORGE_SECRET <secret>`.
