# Refinement baseline — 6 December 2026

## Operating model
- GitHub repository: `socioscopetest/socioapitesting`
- Production branch: `main`
- Hosting: Vercel project `socioapitesting`
- Database/Auth: Supabase project `hisknlpxgfglrhkcjxhv`
- Development workflow: GitHub + Supabase + Vercel. No Lovable token or Lovable editor workflow is used for repository access or changes.

## Verified baseline
- Supabase project status: `ACTIVE_HEALTHY`.
- Vercel production deployment for the documentation update: `READY`.
- GitHub Actions run 259 (commit `bf3ace49e81368f26a16381f0434f88099c924f4`): `SUCCESS`.
- Existing public-schema tables have RLS enabled.
- Supabase migration history contains 16 applied versions after the two Google News Business hardening migrations.
- Google News Business data currently present: 2 snapshots, 4 cards, 3 articles.

## Changes made during this refinement
1. Replaced repository guidance that required Lovable-managed workflows with direct GitHub/Supabase migration guidance.
2. Replaced the README's Lovable editor instructions with GitHub/Bun/Supabase/Vercel setup instructions.
3. Corrected the Google News Business article INSERT policy so the article's `card_id`, `snapshot_id`, and `user_id` must match the parent card.
4. Revoked anonymous privileges on Google News Business tables.
5. Removed `TRUNCATE`, `REFERENCES`, and `TRIGGER` privileges from `authenticated`, retaining CRUD access controlled by RLS.
6. Verified after the changes that anonymous SELECT/INSERT/DELETE are denied, authenticated TRUNCATE is denied, all three tables retain authenticated CRUD, and existing article/card ownership relationships are consistent.

## Known follow-up items
- **Google News Business schema provenance:** the three Google News Business tables exist in the live database but their original CREATE TABLE DDL is not present in the repository's earlier migration history. The current hardening migrations are tracked, but a clean database rebuild is not yet proven reproducible. Reconstruct and validate a complete baseline schema migration before any reset or fresh-environment deployment; do not drop or recreate the live tables.
- **Firecrawl environment scope:** Vercel currently has a `FIRECRAWL_API_KEY` entry targeted to Production as well as Preview entries. The QA documentation says the credential should be Preview-only. Reconcile this in Vercel after confirming whether any Production feature is intentionally using it. Do not expose or print the secret value.
- **Legacy Lovable runtime integration:** the app still contains legacy Lovable OAuth, preview-session broker, telemetry, and Vite configuration references. These are not being used for GitHub access or this refinement. Removing them safely requires a separate authentication/build migration and verification; do not delete packages or auth code blindly.
- **Google News live E2E:** verify authenticated live capture in Vercel Preview, persistence/readback, partial-failure handling, and the rendered cards. Do not infer live capture readiness from the successful build alone.
- **Broader endpoint audit:** continue checking SocioAPI endpoint coverage, request/response contracts, credit reporting, Supabase persistence, and frontend rendering with bounded live probes.

## Safety rules
- Never commit real secrets or use provider secrets in browser code.
- Keep SocioAPI credentials server-only.
- Automated tests must not spend SocioAPI, Apify, or Firecrawl credits.
- Keep QA captures separate from production Daily Digest data.
- Use additive, versioned migrations and preserve existing user data.
