<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI provider.** This project intentionally uses Google Gemini Developer API Free Tier for Custom Tools analysis instead of Lovable AI Gateway. Keep all Gemini calls in authenticated TanStack server functions; keep `GEMINI_API_KEY` server-side in Vercel Environment Variables and never expose it to browser code. `GEMINI_MODEL` may select the model. Do not add Lovable AI Gateway dependencies or require Lovable credits for this feature.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Derive monitoring history sync metadata from stored response JSON, HTTP status, and creation time; the existing table has no separate sync columns, so reads and inserts must use its actual schema.
- Keep monitoring types and null-preserving display helpers in a browser-safe module; preserve upstream JSON separately from presentation.
- Proxy SocioAPI through an authenticated TanStack server function using server-only secrets, not new Edge Functions, to match the project's runtime and protect API credits.
- Keep illustrative preview data explicitly labeled and separate from live results and billing; never charge or imply a live request for previews.
- Detect outbound IP in a server-only helper before each SocioAPI call and keep it outside the upstream payload; ipify diagnostics must not alter response data or imply a fixed provider-visible IP.
- Persist successful Instagram searches as private, user-owned history and reload saved responses without another SocioAPI request; failed responses and TikTok searches stay out of that history.
