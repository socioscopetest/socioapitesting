# Digest Step 2 — Google News Native Cards

## Goal
Render the live Google News Indonesia, Dunia, and Bisnis feeds as native topic/story cards. Google News is the source of card boundaries and article ordering. SocioScope must not use Gemini or another clustering step to create or merge cards.

## User experience
- Initial validation enables Indonesia only; Dunia and Bisnis remain visibly disabled until Indonesia extraction is verified.
- Indonesia uses the exact topic URL supplied by the user: https://news.google.com/topics/CAAqIQgKIhtDQkFTRGdvSUwyMHZNRE55ZVc0U0FtbGtLQUFQAQ?hl=id&gl=ID&ceid=ID%3Aid.
- Each tab has an explicit user-triggered "Ambil Berita Live" / refresh action.
- Display the fetched timestamp, feed label, card count, article count, and extraction status.
- Render each Google News card independently, preserving page order.
- Within a card, article position 1 is the lead story; following positions are related coverage in original order.
- Do not impose an artificial four-source cap. Preserve all article links returned by the supported extractor, subject only to provider/page limits documented in the UI.
- Each article has an independent checkbox; each card has select-all / clear-all.
- Show source publisher, publication time when available, headline, image when available, and original article link.
- Keep the Google News "more coverage" / cluster link where available.
- A selection summary is visible across tabs. Selected articles are imported to the current edition's Article Pool once, with duplicate links ignored or reconciled without repeating extraction.
- Preserve the existing Step 2 editorial category/topic controls below the source-card selection area so current editorial validation and the Step 3 generation contract remain intact.

## Feed identity
- Indonesia: Google News Indonesia home feed (hl=id, gl=ID, ceid=ID:id).
- Dunia: Google News World feed (hl=id, gl=ID, ceid=ID:id) using Google's World section URL.
- Bisnis: Google News Business feed (hl=id, gl=ID, ceid=ID:id) using Google's Business section URL.
- Keep the exact source URL and fetched timestamp on every snapshot.

## Data model
Use a shared snapshot model rather than Business-only tables:
- snapshots: owner, edition, feed_key, source_url, fetched_at, status, extraction metadata, card/article counts.
- cards: snapshot, owner, stable order, cluster/more-coverage URL, optional native card label.
- articles: snapshot/card, owner, stable order, lead/related role, title, original Google News URL, publisher, published timestamp, image URL, resolved article URL when available.
- selected source links are associated with the current Digest edition/article pool. Preserve source provenance and Google News card identifiers.

## Extraction requirements
- Authenticated server-side Decodo Web Data API capture using POST https://data.decodo.com/v1/scrape with Bearer DECODO_API_KEY and headless: html; the API key never reaches the browser.
- Parse the returned rendered HTML in the backend. Do not use Firecrawl, SocioAPI, Gemini, or AI clustering for this capture.
- Fail closed if the rendered HTML does not expose defensible native card boundaries; do not save a guessed or flattened grouping as a successful snapshot.
- The first validation feed is Indonesia only. Enable Dunia and Bisnis only after the Indonesia feed passes card-boundary, lead/related order, and source metadata checks.
- Extract actual rendered native Google News card boundaries. Do not infer clusters with AI.
- Preserve all visible article anchors per card in DOM order; never silently truncate to four. If provider response limits the extraction, expose the limitation in snapshot metadata/UI.
- Validate URLs, card ordering, non-empty lead stories, and publisher/date metadata.
- Fail the capture without saving a success snapshot when extraction does not satisfy the schema.
- Capture each feed independently. Refresh creates a new immutable snapshot; it does not overwrite historical snapshots.
- Use no SocioAPI or Firecrawl credits. Decodo usage is user-triggered and must be disclosed before capture.

## Acceptance criteria
1. Indonesia loads its own latest snapshot; Dunia and Bisnis remain disabled until Indonesia validation succeeds.
2. Refreshing one feed does not overwrite another feed's snapshot.
3. Card boundaries and order match the captured Google News page.
4. Lead and related article order is preserved.
5. Every returned source can be selected individually; select-all/clear-all works per card.
6. No arbitrary four-source truncation exists in extraction, persistence, or rendering.
7. Selected sources import to the active Digest edition without duplicate article records.
8. Existing Step 1 manual intake, category/topic editing, editorial confirmation, and Steps 3–5 remain functional and unchanged in business behavior.
9. No Google News result is represented as a live result unless a fresh user-triggered snapshot exists.
10. Tests cover schema validation, URL validation, order preservation, selection, import idempotency, and feed isolation.
