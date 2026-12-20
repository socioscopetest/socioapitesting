# Daily Digest Builder

## Routes
- `/digest-builder`: manual editorial workflow.
- `/digest-data`: searchable archive of the user's digest editions.
- `/daily-digest`: existing SocioAPI query-validation workspace; retained unchanged.
- `/digest-apify`: existing Apify QA workspace; retained unchanged.

## Workflow steps
1. Step 1 — Input bahan: manual URL/file intake and optional saved SocioAPI News materials.
2. Step 2 — Pilih berita: user-triggered Google News Indonesia capture through Decodo; only explicitly selected native-card articles are imported into the active edition's Article Pool.
3. Step 3 — Penyusunan TOC: Gemini reads only Step 1 intake records, selected Step 2 Google News imports, and existing TOC-linked sources for the active edition. It suggests categories, Topik Ide Pokok, and primary article assignments; the user reviews and edits the expanded Category → Topic → Source hierarchy before confirming.
4. Step 4 — Generate Digest: Gemini writes separate factual Summary and analytical Insight only after TOC confirmation.
5. Step 5 — Edit & Export: user edits the generated Summary/Insight and exports/copies the Digest.

## Step 3 TOC behavior
- The fixed category master contains Politik Nasional, Hukum & Regulasi, Ekonomi Nasional, Investasi & Korporasi, Energi & Komoditas, Sosial, and Internasional. AI cannot create another category; empty categories are removed before confirmation.
- Every Topik Ide Pokok must have at least one Tier 1 national source. Tier 1 is resolved against the maintained `digest_source_domains` registry using the publisher domain or Google News publisher label.
- The TOC editor shows all source cards expanded, including publisher, title, date, source type, Tier 1 status, article link, and whether article text is sufficiently extracted.
- Users can edit category/topic names, reorder categories and topics with drag-and-drop, move sources/topics, add or remove sources, merge topics, split a topic by selected sources, and add manual topics/categories.
- AI suggestions are stored separately in `digest_toc_runs`; applying a suggestion adds missing structure and sources but never overwrites existing user-edited names, category assignments, order, or source links.
- User removals are recorded in `digest_toc_exclusions` so a later AI analysis does not silently reintroduce removed articles/topics/categories.
- Google News articles without extracted body text remain visible as `Konten belum lengkap`; users can trigger article extraction from the source card. Step 4 still requires at least one source body of 250+ characters per topic.
- Confirmation checks at least 3 populated categories, at least 1 source per topic, and at least 1 Tier 1 source per topic. Empty categories are removed before the edition is marked `confirmed`.

## Source responsibilities
- Digest Step 2 Google News: the Indonesia feed is captured on explicit user action through the authenticated server-side Decodo Web Data API. Dunia and Bisnis remain disabled until Indonesia validation succeeds. Native card boundaries, card order, lead article, related-source order, publisher, publication time, image, and more-coverage URL are preserved. No Gemini clustering and no four-source cap; snapshots are immutable and feed-specific.
- Google News snapshots use `digest_google_news_snapshots`, `digest_google_news_cards`, and `digest_google_news_articles`; selections import idempotently into the edition's `digest_articles` Article Pool while retaining source provenance. Category/topic editorial controls now live in Step 3 TOC Editor; Step 2 is limited to native Google News source selection and import.\n- Apify Article Store: import from the existing `apify_digest_articles` table. The current stored rows are QA-only, so the UI labels them QA and does not represent them as production-approved.
- SocioAPI News: import from the user's saved `monitoring_searches` rows where platform=news and action=search_post. This import does not issue a new SocioAPI request or spend SocioAPI credits.
- Manual URL: Firecrawl server extraction for title and article text. The API key is server-only.
- Manual URL intake: bulk URL paste, server-side Firecrawl extraction, metadata capture, canonical URL duplicate warnings, and user choice to reuse the existing article or save a separate copy.
- Manual file intake: multi-file private upload for PDF/DOCX/TXT/JPG/PNG/WEBP (20 MB each), queue/status tracking, PDF text extraction with OCR fallback, DOCX text extraction, image OCR, file-hash duplicate warnings, View/Edit metadata, Retry extraction/Re-upload, and delete from the intake queue. Extraction runs server-side through Firecrawl using a short-lived signed URL; the Firecrawl key is never sent to the browser. PDF parsing is capped at 100 pages per file. Upload and processing states use an indeterminate progress indicator (not a fabricated byte percentage) because the current Supabase Storage upload client does not expose per-byte progress callbacks.
- Manual intake records are stored in `digest_article_intake`; successfully extracted/accepted records link to `digest_articles`. Removing an intake item does not delete an article already used elsewhere.

## Editorial rules
1. One edition requires at least 3 categories.
2. Every category requires at least 1 Topik Ide Pokok.
3. Every topic requires at least 1 source classified Tier 1 in `digest_source_domains`.
4. AI generation is blocked until the user confirms the grouping.
5. AI generation also requires at least one source body with 250+ characters per topic, to avoid generating a factual summary from headlines alone.
6. The Gemini server function revalidates ownership, category/topic counts, Tier 1 source membership, and source IDs. It saves a generation run and writes separate Summary and Insight fields.
7. Regeneration accepts editorial feedback and creates a new generation run.

## Database
The Supabase migrations create:
- `digest_editions`, `digest_categories`, `digest_topics`
- `digest_articles`, `digest_topic_sources`
- `digest_source_domains`, `digest_generation_runs`, `digest_article_intake`\n- `digest_toc_runs`, `digest_toc_exclusions` and AI/manual provenance fields on categories/topics
- Private `digest-source-files` Storage bucket

RLS isolates records by `auth.uid()`. Composite ownership foreign keys prevent a user's topic-source link from pointing at another user's article/topic.

The initial Tier 1 registry includes detik.com, kompas.com, kompas.id, kontan.co.id and bisnis.com as examples supplied by the editorial specification. This is an initial policy registry managed by the database owner and should be reviewed by the editorial owner; it is not a universal ranking or certification.

## Environment prerequisites
Server-side secrets only:
- `FIRECRAWL_API_KEY`: required for live Google News capture and URL/article extraction.
- `GEMINI_API_KEY`: required for AI generation.
- `GEMINI_MODEL`: optional; defaults to `gemini-3.5-flash-lite`.

All Gemini features use the shared server-side client in `src/integrations/gemini.ts`, which calls the Gemini Interactions API with `store: false`. Digest prompts, validation schemas, editorial checks, database writes, and regeneration behavior remain feature-owned and unchanged.

For Preview testing, ensure these variables are available to the feature branch. Existing branch-scoped Preview variables do not automatically apply to a different Git branch.

## Known follow-ups
- Optional extraction quality review for unusual layouts, encrypted PDFs, and low-resolution images.
- WYSIWYG editor, DOCX/PDF export, clipboard export and autosave debounce.
- Drag-and-drop TOC ordering.
- Apify production environment promotion policy; QA rows remain explicitly labeled.
- Import SocioAPI data only from saved successful News searches; live search is a separate user-triggered workflow.
- Confirm the Firecrawl and Gemini Preview environment configuration and complete authenticated end-to-end tests before promoting to Production.
