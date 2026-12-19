# SocioScope

SocioScope is a social-media monitoring and intelligence application built with TanStack Start, React, TypeScript, Supabase, and Vercel.

## Engineering workflow

GitHub is the source of truth for application code and database migrations. Development and deployment are performed through the repository, Supabase, and Vercel. Lovable tokens and editor workflows are not required.

- Repository: https://github.com/socioscopetest/socioapitesting
- Production: https://socioapitesting.vercel.app
- Database/Auth: Supabase project configured in `supabase/config.toml`
- Hosting: Vercel, connected to the `main` branch

## Local development

Requirements: Bun (recommended; the CI workflow uses Bun).

```sh
git clone https://github.com/socioscopetest/socioapitesting.git
cd socioapitesting
bun install --frozen-lockfile
bun run dev
```

## Validation

```sh
bun run test
bun run lint
bun run build
```

GitHub Actions runs the frozen dependency install, unit tests, and production build on pushes and pull requests targeting `main`.

## Environment variables

Configure secrets in Vercel Project Settings, not in Git:

- `SOCIOAPI_API_KEY` — server-only SocioAPI credential
- `SOCIOAPI_BASE_URL` — SocioAPI API base URL
- `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` — Supabase server connection
- `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` — browser-safe Supabase connection
- `APIFY_API_TOKEN` — server-only Apify credential for Daily Digest
- `FIRECRAWL_API_KEY` — server-only browser extraction credential; QA use should remain in Preview
- `GEMINI_API_KEY` — server-only Gemini credential shared by Digest Generation, Topic Discovery, and Custom Tools
- `GEMINI_MODEL` — optional shared model override; defaults to `gemini-3.5-flash-lite`

All three AI features call the shared server-only Gemini Interactions client (`/v1beta/interactions`) with stateless requests (`store: false`). Keep provider credentials server-side; never use `VITE_*` for provider secrets. Never commit real secret values, service-role keys, or database passwords.

## Database changes

Store every schema change as a new SQL migration in `supabase/migrations/`. Apply it through Supabase, verify the resulting schema and RLS policies, and commit the exact migration file to GitHub. Keep local migration history aligned with the remote project.
