# Repository guidance

## Source of truth and workflow
- GitHub is the source of truth. Make code, configuration, and migration changes directly in the repository.
- Do not use Lovable tokens, Lovable editor workflows, or Lovable MCP actions for development.
- Do not force-push or rewrite published history.
- Keep changes scoped, reviewable, and committed with descriptive messages.
- Use the existing GitHub Actions workflow as the baseline: frozen Bun install, unit tests, and production build.

## Database and migrations
- Supabase is the active Auth and PostgreSQL platform.
- Every database schema change must be represented by a versioned SQL file under `supabase/migrations/` and committed to GitHub.
- Apply DDL through the Supabase migration workflow, then verify the remote migration history and actual schema.
- Keep local migration files and remote migration history in parity. Never mark an un-applied migration as applied or edit an already-applied migration.
- Preserve row-level security and user ownership checks. Review policies and foreign keys whenever related tables are changed.
- Do not expose service-role keys, database passwords, or provider secrets in browser code or repository files.

## Application architecture
- Stack: TanStack Start, React, TypeScript, Supabase Auth/PostgreSQL, and Vercel.
- Proxy SocioAPI requests through authenticated server functions. Keep `SOCIOAPI_API_KEY` server-only.
- Keep browser-safe types and display helpers separate from server-only integrations.
- Preserve upstream API payloads separately from presentation transformations.
- Keep illustrative/mock data clearly labeled and separate from live results, persistence, and billing.
- Never spend provider credits in automated tests. Live tests must be explicit, bounded, and report actual provider-reported usage.
- Google News Business browser extraction is a separate workflow from Apify flat-article ingestion and SocioAPI. Keep its QA capture isolated from production until end-to-end validation and approval.
- Firecrawl credentials are server-only. Use Preview for QA workflows unless Production use is explicitly approved.

- Render platform navigation through the shared Dashboard sidebar menu and retain its UI selection in the root provider, so route changes cannot substitute a different sidebar.

## Generated and sensitive files
- Do not edit generated files unless the task specifically requires replacing the generator or removing that generated integration.
- Never commit real environment values, access tokens, cookies, or private keys. Update `.env.example` with placeholders only.
