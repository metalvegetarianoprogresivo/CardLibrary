## Why

Identification reads a card from a photo, so its set, number and rarity can be wrong, and it knows nothing about the official artwork or what the card is worth. The data layer already has the columns for that (`external_id`, `official_image_url`, `price_ref`, `price_currency`, `price_updated_at`) and the scaffold left typed stubs for the Scryfall and Pokémon lookups. This change fills them in so a saved card is confirmed against an official catalog and carries a reference price, without ever blocking the fast scan-and-save flow.

A research pass on 2026-11-27 changed one premise: the Pokémon TCG API (pokemontcg.io) is deprecated, issues no new keys and goes offline on 2027-03-01, and its paid successor is not suitable for a free personal tool. The Pokémon side therefore uses TCGdex, a free, keyless, multilingual catalog that embeds Cardmarket and TCGplayer prices. As a consequence there is no Pokémon API key to store (see `design.md`, D2).

## What Changes

- **Verification from main only.** After identification succeeds (and on demand while editing, or on a saved card), main looks the card up in the catalog for its game: Scryfall for Magic, TCGdex for Pokémon. The renderer sends only card text fields and a request id; it never sends URLs, hosts or credentials and the CSP stays `connect-src 'self'`. The `scryfall` and `pokemontcg` stubs are replaced by a catalog-provider port with one adapter per game and an orchestrator, mirroring the identification design.
- **Match strategy.** Set code plus number first; then name (fuzzy, English name, card language) with the set as a filter; finally the list of printings of the name. Numbers and codes are normalized (zero padding, `58/102`, case, accents).
- **Three states.** `verified` (one consistent print), `ambiguous` (several prints or a print that differs from what was read) and `unverified` (nothing found, game not supported, verification disabled, or a service failure with a reason). At most 8 candidates are returned.
- **Review screen.** The review form shows a verification panel with the candidates and a field-by-field comparison against the identified data, an official-image preview, and the reference price. The user applies a candidate or ignores it. **Guardar is never disabled by verification**, and a card saved without verification stays valid.
- **Saved fields.** Applying a candidate fills set name, set code, number, rarity, English name, `external_id` (namespaced by source), `official_image_url`, `price_ref`, `price_currency` and `price_updated_at`. The user's own data (finish, condition, quantity, folder, position, notes, language) is never overwritten.
- **Price.** One reference price per card, chosen by finish (Normal, Foil/Holo, Reverse holo) in the currency chosen in Ajustes (USD or EUR, default USD). A missing price is stored as null with an explanation; a finish the print does not exist in is flagged.
- **Politeness and errors.** Required `User-Agent`/`Accept` headers, one request at a time per service with at least 100 ms between requests and at least 500 ms for Scryfall search endpoints, honor of `429`/`Retry-After`, per-request timeouts, a local response cache, no automatic retry on client errors. Network down, 404, 429, timeouts and service outages map to stable Spanish messages and never block saving.
- **Cancellation.** Verification has its own request id; Cancelar aborts in-flight and queued calls, and a late result is ignored.
- **Saved cards.** An individual **Verificar** action on a card in Colección runs the same flow (directly by `external_id` when present) and can refresh the price and complete the data. Colección shows the reference price and its age. A bulk price refresh is not included.
- **Ajustes.** New "Verificación" section: enable/disable verification and choose the price currency. No credential is requested for either service.
- **MODIFIED** `settings`: the requirement that kept the Scryfall and Pokémon services as stubs is removed and replaced by one stating that all outbound calls (identification and catalog) come from main; adds the verification settings.
- **MODIFIED** `inventory`: identical-card merge now defines what happens to catalog data; the Colección page shows the reference price.
- Tests use mocked `fetch` and a local fake catalog server; no test performs a real network call.

### Out of scope (later changes)

- Bulk move of cards and a folder-management UI: change `bulk-move-and-folders-ui`.
- Backup, CSV/JSON export and import (the response cache and image previews are not part of any backup): change `backup-import-export`.
- Code signing and release pipeline: change `packaging-and-signing`.
- Bulk price refresh of the whole collection (a later change can use Scryfall's batch lookup and TCGdex's list endpoints), price history or charts, collection value totals, and price alerts.
- Downloading official images into the local image store or showing them in Colección; this change stores only the official image URL and previews it during review.
- Other games, other catalogs (Scrydex, Cardmarket or TCGplayer APIs directly), Japanese-only Magic or Pokémon sets beyond what TCGdex and Scryfall return, graded-card pricing, and 1st-edition or stamped variants as separate finishes.
- Fuzzy matching that Scryfall or TCGdex do not provide themselves (for example edit-distance search of Pokémon names).
- A user-supplied Pokémon API key: dropped because the service it would unlock is being shut down.

### Future changes (already proposed, not created)

- `bulk-move-and-folders-ui`, `backup-import-export`, `packaging-and-signing`.

## Capabilities

### New Capabilities

- `card-verification`: main-process lookup of a card in the official catalog of its game: matching strategy and normalization, verified/ambiguous/unverified states, candidates, official image preview, reference price by finish and currency, request politeness, cache, error handling, cancellation, privacy and re-verification of saved cards.

### Modified Capabilities

- `scan-review-save`: the review form gains the verification panel, the comparison, applying or ignoring a candidate, and the guarantee that verification never blocks saving; saving persists the catalog fields.
- `inventory`: "Merge identical cards" gains the rule for catalog data of a merged card; "Colección page" shows the reference price and a Verificar action.
- `settings`: "Main-only external services" is replaced; new verification settings (enabled, currency) and the statement that catalog services need no credentials.
- `storage`: a local cache of catalog responses (new migration), separate from inventory data.

## Impact

- Code: `src/main/services/scryfall.ts` and `pokemontcg.ts` are replaced by `src/main/services/catalog/` (port, orchestrator, matching and price rules, rate-limited HTTP client, response cache, Scryfall and TCGdex adapters); `pokemontcg.ts` is deleted and `services.test.ts` is rewritten. `src/shared` gains verification schemas and channels (`catalog:verify`, `catalog:verify-saved`, `catalog:cancel`, `catalog:preview-image`); the stub `CardLookup*` schemas are replaced. `src/preload` exposes `window.api.catalog`; the Escanear review form, Colección and Ajustes pages change in `src/renderer`; `src/main/settings/store.ts` gains an additive `verification` block (no version bump).
- Data: new migration `003` creating a `catalog_cache` table; no change to the `cards` table (all needed columns exist). `external_id` values become namespaced (`scryfall:<uuid>`, `tcgdex:<lang>:<id>`).
- Dependencies: none new (global `fetch` from Node 22 or Electron's network stack, `zod` already present).
- Network: outbound HTTPS from main to `api.scryfall.com`, `cards.scryfall.io`, `api.tcgdex.net` and `assets.tcgdex.net`. The renderer CSP stays unchanged; image previews reach the page as in-memory blobs through the existing `img-src blob:`.
- Privacy: only card text fields (name, set, number, language) leave the machine toward the catalogs; no photo and no key. Ajustes and the review panel say which service is queried.
- Docs: README gets the verification flow, the price rules, the currency setting, the data sources and their usage terms, and the development base-URL overrides.
