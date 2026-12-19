# Shared Gemini integration

The server-only Gemini client is centralized in `src/integrations/gemini.ts`.

## Configuration
- `GEMINI_API_KEY`: required server-side API key. Never expose it through a `VITE_*` variable.
- `GEMINI_MODEL`: optional model override. Default: `gemini-3.5-flash-lite`.

## API behavior
- Endpoint: Gemini Developer API `POST /v1beta/interactions`.
- Authentication: `x-goog-api-key` request header.
- Requests are synchronous and stateless with `store: false`; the application does not ask Gemini to retain interaction history.
- JSON output is requested with `response_format`; each feature continues to validate the returned JSON with its existing Zod schema.
- The helper owns configuration validation, request timeout, provider error normalization, and extraction of text from Interactions response envelopes.

## Feature boundaries
- Digest Generation owns its editorial prompt, source eligibility rules, output schema, run lifecycle, and database updates.
- Topic Discovery owns its SocioAPI retrieval, 24-hour window, clustering rules, relevance thresholds, maximum four sources per topic, and persistence.
- Custom Tools owns its saved-monitoring-data selection, analysis prompt, output schema, and response metadata.

Only the transport layer is shared. Do not move feature prompts, database queries, validation rules, or business decisions into the shared client.
