## Context

Identification (`card-identification`) returns what a vision model read from a photo. Nothing confirms it, and the card has no official image or price. The schema already has `external_id`, `official_image_url`, `price_ref`, `price_currency` and `price_updated_at`, and `src/main/services/scryfall.ts` and `pokemontcg.ts` are typed stubs that throw `NotImplementedError`. The settings store, the typed IPC (`Result<T>`, zod, `domain:action` channels), the requestId→`AbortController` cancellation pattern and the dev-only base-URL overrides were all built for identification and are reused here.

Constraints: Electron main/preload/renderer split, CSP `connect-src 'self'` (and `img-src 'self' blob: data:`) unchanged, no secrets in the renderer, Node 22, tests without real network.

### State of the external APIs (checked 2026-11-27, including live requests)

**Scryfall** (`https://api.scryfall.com`, free, no key)

- Required headers: `User-Agent` (descriptive, with app and version) and `Accept`. Live tests with an empty `User-Agent` and with an empty `Accept` both returned HTTP 400.
- Limits: 2 requests/s (500 ms spacing) for `/cards/search`, `/cards/named` and `/cards/collection`; 10 requests/s (100 ms) for the other endpoints, including `/cards/:id` and `/cards/:set/:number[/:lang]`. A `429` is followed by a temporary block; the guidance is to cache for at least 24 hours and not to repeat calls.
- Card object: `id` (UUID), `set`, `set_name`, `collector_number`, `lang`, `rarity`, `finishes` (`nonfoil`, `foil`, `etched`), `printed_name`, `image_uris` (`small`, `normal`, `large`, `png`, …) or per-face images, and `prices` with string values or null for `usd`, `usd_foil`, `usd_etched`, `eur`, `eur_foil`, `eur_etched`, `tix`. Prices refresh once a day; there is no per-card timestamp.
- Observed quirk: `GET /cards/lea/161` without a query string returned an HTML `400 Bad Request` page, while `/cards/lea/161?format=json` and `/cards/lea/161/` returned the card. `/cards/:uuid` worked both ways. The adapter always adds `?format=json` and treats an HTML body as `invalid_response`.
- Errors are JSON with `object: "error"`, `code`, `status`, `details`; `/cards/named?fuzzy=` answers 404 with `type: "ambiguous"` when several cards match.
- Card images come from `cards.scryfall.io` with a cache-busting query string, and are not rate limited like the API.

**Pokémon TCG API (pokemontcg.io)**: deprecated; it issues no new keys and goes offline on 2027-03-01. Its successor Scrydex is a paid service. Building a new feature on it now would ship a dead integration, so it is not used and the optional key setting requested for it is dropped.

**TCGdex** (`https://api.tcgdex.net/v2/{lang}`, free, no key, open source, 18 languages)

- `GET /cards?name=…&localId=…` returns brief cards (`id`, `localId`, `name`, `image`); filters are laxist (substring, case-insensitive) unless prefixed with `eq:`; `pagination:page` and `pagination:itemsPerPage` are optional.
- `GET /cards/{id}` returns the full card: `rarity`, `set` (brief), `variants` (`normal`, `holo`, `reverse`, `firstEdition`, `wPromo`), and `pricing` with `cardmarket` (`unit: "EUR"`, `updated`, `avg`, `low`, `trend`, `avg7`, `avg30` and `-holo` variants) and `tcgplayer` (`unit: "USD"`, `updated`, and `normal`, `holofoil`, `reverse-holofoil`, … each with `lowPrice`, `midPrice`, `marketPrice`). Prices were updated the day before the check. Pricing is the same for the same product in other language catalogs (`es` returned it for `swsh3-136`).
- `GET /sets/{id}` returns `abbreviation.official` (for example `SVI` for `sv01`), `tcgOnline` when it exists, `name` and `releaseDate`. The brief set inside a card and the set list do **not** include the abbreviation.
- `localId` is zero padded in modern sets (`sv01-058` has `localId` `"058"`), so numbers must be compared normalized.
- Images: the card's `image` is a base address; append `/high.webp` (about 68 KB), `/low.webp` (about 16 KB) or `/high.png` (about 327 KB), served from `assets.tcgdex.net`.
- `Cache-Control: no-cache, no-store` on API responses (the app needs its own cache) and an `ETag`. No published rate limit; the service is run by a community project.
- Known weaknesses: price fields can be absent or approximate for promos and some mappings, and the project offers no uptime guarantee.

## Goals / Non-Goals

**Goals:**
- Confirm set and number and obtain the official image, a catalog id and a reference price for Magic and Pokémon cards, from main only.
- Make ambiguity visible and let the user decide; never overwrite user-owned data; never block saving.
- Respect both services' usage rules and survive their failures.
- Allow checking a single saved card later.

**Non-Goals:**
- Bulk refresh, price history or collection totals, local storage of official images, other games or catalogs, valuations (see proposal).

## Decisions

### D1. A catalog-provider port with one adapter per game
Main gets `src/main/services/catalog/` with a `CatalogProvider` port (`lookupByIdentifier`, `lookupByPrint`, `lookupByName`), a Scryfall adapter (Magic), a TCGdex adapter (Pokémon) and an orchestrator `verifyCard` that runs the matching steps, classifies the state, ranks candidates and applies the price rule. Adapters only fetch and map raw data to a shared `CatalogCard` (identifier, names, set, number, rarity, language, finishes, image URL, prices by finish and currency); matching, states and price choice are pure functions shared by both games and unit-tested on `CatalogCard` fixtures.

Alternatives: keep one ad hoc function per game as the stubs suggest (duplicates the state and price logic and cannot be tested uniformly); a single paid aggregator covering both games (a credential and a cost for a free personal tool); calling the catalogs from the renderer (breaks the CSP and privacy rules).

### D2. TCGdex for Pokémon; no Pokémon API key setting
TCGdex is free, keyless, multilingual and carries both TCGplayer (USD) and Cardmarket (EUR) prices in the card. `pokemontcg.ts` is deleted instead of renamed, to avoid a misleading name.

| Option | Decision | Reason |
| --- | --- | --- |
| pokemontcg.io | rejected | deprecated, no new keys, offline 2027-03-01 |
| Scrydex (successor) | rejected | paid, needs a key; reconsider if TCGdex quality is not enough |
| TCGdex | chosen | free, no key, multilingual, prices included |
| Cardmarket or TCGplayer APIs directly | rejected | account approval and keys; TCGdex already embeds their prices |
| Community price APIs (PokéWallet, PkmnPrices, JustTCG, TCGCSV dumps) | rejected | keys or quotas, or bulk files unsuited to single lookups |

The port in D1 keeps a later switch to another Pokémon source local to one adapter. The requested "optional Pokémon API key in Ajustes (safeStorage)" is therefore not built; Ajustes only gains the enable switch and currency (D9). This is the main assumption for the user to confirm.

### D3. Scryfall request strategy
Order of steps for Magic: (1) `GET /cards/{set}/{number}/{lang}?format=json`, then without the language, with the number as identified and then without leading zeros; (2) `GET /cards/named?fuzzy={name}&set={set}` using `name_en` first, then `name`; (3) `GET /cards/search?q=!"{exact name}" unique:prints&order=released&dir=desc`, first page only, capped at 8 candidates. A `type: "ambiguous"` 404 from step 2 moves to step 3 with a non-exact name search (`q={name} unique:prints`). Non-English names are searched with `lang:any` and `printed:`, since the English name may be missing. A saved card with `external_id` uses `GET /cards/{uuid}?format=json` only. Step 1 and the uuid lookup are in the 10/s class; steps 2 and 3 are in the 2/s class.

Alternatives: always use search (simple, but always the slow 2/s class and returns 175-card pages); `/cards/collection` (75 identifiers per call, ideal for bulk refresh, deferred with the bulk feature).

### D4. Pokémon request strategy
`GET /v2/{lang}/cards?name={name}` plus `localId={number without padding}` when the number is known (the filter is laxist, so results are re-filtered locally with the normalized comparison); if empty, retry in `en` with `name_en`. Results are grouped by set; for each candidate set (at most 8) the set detail is fetched (cached 7 days) to read `abbreviation.official`, `tcgOnline` and `name`, then narrowed by the identified set code or set name. Details of at most 8 candidate cards are then fetched in order to get rarity, variants and pricing. Without a number and with common names (Pikachu has over a hundred prints), only the first 8 by catalog order are detailed and the state is `ambiguous`.

Resolving the printed abbreviation lazily from the candidate sets avoids two worse options: a static table of codes that goes stale with every release, or crawling about 200 set details to index abbreviations at startup. Cost: up to 8 set detail requests the first time, then served from the cache.

Alternatives: filtering by `set.id` after guessing the id from the code (not derivable: `SVI` is `sv01`); an offline snapshot of the catalog (large, stale, licensing questions).

### D5. Matching, normalization and states
Normalization (spec: Input normalization) is a pure module. Classification: `verified` iff exactly one candidate is consistent on set, number and name (each compared only when identified); `ambiguous` for several candidates or one that differs; `unverified` otherwise with a reason code (`not_found`, `unsupported_game`, `disabled`, `network`, `timeout`, `rate_limited`, `service_unavailable`, `invalid_response`, `cancelled`). Candidates are ranked by: set and number both equal, number equal, name exact, then release date descending. Name consistency accepts equality of the normalized `name`, `name_en` or `printed_name` against any of the identified `name` and `name_en`.

A single fuzzy hit is `ambiguous`, not `verified`, because the user should confirm a corrected spelling. Verified is never applied automatically either (spec): applying is always an explicit user action, which keeps the review flow predictable and the saved data in the user's hands.

Alternatives: auto-apply verified results (faster, but silently rewrites data the user may have just corrected); a numeric match score (opaque; three states are what the user asked for).

### D6. Which price
One reference price per card, chosen by finish and currency from settings, no conversion.

| Game | USD | EUR |
| --- | --- | --- |
| Magic | `usd` (Normal), `usd_foil` (Foil), `usd_etched` (Otro when the print has etched) | `eur`, `eur_foil`, `eur_etched` |
| Pokémon | TCGplayer `marketPrice` of `normal` (Normal), `holofoil` (Holo, Foil), `reverse-holofoil` (Reverse holo) | Cardmarket `trend` (Normal), `trend-holo` (Holo, Foil, Reverse holo) |

Rules: a finish the print does not offer yields a null price and a difference flag (identification often guesses Normal for a foil card, and a silent wrong price is worse than none); a missing price stays null and never erases a stored one; `price_updated_at` is the source's `updated` for Pokémon and the lookup time for Scryfall; the UI says "precio de referencia" with source, currency and age. The default currency is USD (the user is in Mexico, where USD market prices are the usual reference), and EUR is one setting away.

Assumptions to review: TCGplayer `marketPrice` and Cardmarket `trend` as the representative metric; mapping Reverse holo to `trend-holo` on Cardmarket, whose "holo" fields do not distinguish holo from reverse; 1st-edition and stamped variants priced as their base finish; non-English prints priced from the shared product. These are isolated in one pure `pickPrice` function with a table-driven test.

Alternatives: mid or low price (noisier); average of several sources (hides provenance); converting USD and EUR with an exchange rate (needs another network dependency and is wrong in the spirit of "reference").

### D7. HTTP layer: queue, politeness, errors, timeouts
A small `CatalogHttp` in main takes an injected `fetch`, the service's base URL, headers (`User-Agent: CardInventory/<version> (+personal inventory app)`, `Accept: application/json`) and a clock, and exposes `get(path, { signal, spacingClass })`. One serial queue per service with a minimum start-to-start gap per class (500 ms for Scryfall search class, 100 ms otherwise, 100 ms for TCGdex) shared by all verifications, so continuous scanning never makes overlapping requests. A `429` pauses the service for `Retry-After` (30 s default) and queued and new requests fail immediately with `rate_limited`; no automatic retry. One retry after 1 s on connection error or 502/503/504 only. Per-request timeout 10 s; overall deadline 30 s per verification, combined with the user's cancel signal through `AbortSignal.any`. The production `fetch` is chosen in task 2.1 between Electron's `net.fetch` (follows the system proxy) and Node's global `fetch`, whichever allows setting `User-Agent`; everything else depends only on the injected function.

The user asked for 50-100 ms between requests; that holds for Scryfall's 10/s endpoints and for TCGdex, but Scryfall's documented 500 ms applies to name lookup and search, so the limiter is per endpoint class.

Alternatives: parallel requests with a token bucket (more complex, gains nothing at this volume); retry with backoff on 429 (against Scryfall's guidance and risks a longer block); per-verification rather than global queues (two windows of work would double the request rate).

### D8. Local response cache
A `catalog_cache` table (migration `003`: `key TEXT PRIMARY KEY`, `body TEXT`, `kind TEXT`, `fetched_at INTEGER`) in the existing SQLite database. TTLs: 24 h card data, 7 d Pokémon set details, 1 h for a 404. Keys are service plus normalized path and query. Errors, 429s and image bytes are never cached. A user-requested refresh of a saved card skips a cache entry only if it is older than 1 hour, which prevents hammering and matches the daily price refresh of both sources. Entries older than 30 days are pruned at startup. The cache is not part of any backup.

Alternatives: in-memory only (simplest, but loses the Pokémon set details and every repeat verification after restart); a JSON file per entry under `userData` (needs its own locking and cleanup); honoring `ETag` revalidation (TCGdex sends `ETag` but `no-store`; useful later, not needed now).

### D9. Settings: additive `verification` block, no keys
`verification: { enabled: boolean, currency: 'USD' | 'EUR' }` is added to the existing v2 settings file as optional fields with defaults (`true`, `USD`); the non-strict zod object means no version bump and the file is not rewritten until a save. `SettingsView` gains `verification`. No secret is involved, so `safeStorage` is not used here. New channel `settings:set-verification`.

Alternatives: derive currency from the OS locale (surprising and hard to test); one currency per game; a settings version bump (unneeded for additive optional fields).

### D10. IPC contract and trust boundary
New channels: `catalog:verify` (`requestId` uuid plus `VerifyInput`, strict: game, name, name_en, set_name, set_code, number, lang, finish), `catalog:verify-saved` (`requestId`, `cardId`; main loads the card from the database), `catalog:cancel` (`requestId`), `catalog:preview-image` (`url`, `requestId`; main refuses anything outside the allowed hosts and returns bytes with a content type). Responses are `Result<VerificationResult>` with `status`, `reason`, `source`, `candidates[]` (each with `external_id`, names, set, number, rarity, lang, finishes, `image_url`, `price { value | null, currency, updated_at, reason }`), and flags for language fallback. A request registry maps `requestId` to an `AbortController`, as in identification.

Applying a candidate stays in the renderer and goes through the existing `cards:create`, `cards:update` and `scan:save` payloads, which already validate `external_id`, `official_image_url` and price fields; the user can type those fields by hand anyway, so no new write privilege is created. `scan:save` and `cards:create` are extended only if needed to carry the catalog fields (they are already in the card schema). `external_id` values are namespaced strings: `scryfall:<uuid>` and `tcgdex:<lang>:<id>`, since TCGdex ids are scoped to a language catalog.

Alternatives: main-side `catalog:apply` that writes the card itself (more channels and duplicate validation for no new safety); letting the renderer pass the image URL for the preview unchecked (an SSRF-style hole, hence the allowlist).

### D11. Official images: preview only
`official_image_url` stores the remote address (Scryfall `normal` JPEG; TCGdex card `image` + `/high.webp`). During review main downloads the selected candidate's image (HTTPS, host in `cards.scryfall.io` or `assets.tcgdex.net`, `image/*`, at most 2 MB, 10 s), returns bytes, and the renderer shows an object URL; a small in-memory LRU (20 images) avoids refetching while comparing candidates. Nothing is written to disk. In development an override extends the allowlist to the fake server's origin only.

Alternatives: show the remote URL directly in `<img>` (needs a CSP change, which the product forbids); download and store official images under `userData/images/official` (offline display and Colección thumbnails, but storage growth, a second image lifecycle, backup implications and licensing considerations; left for a future change); store only the photo.

### D12. Renderer UX
The review form gets a `VerificationPanel`: state badge (verificada, ambigua, sin verificar), the selected candidate with image beside the photo, a comparison table (field, identified, official, equal/different/missing), a candidate list (set, number, rarity, finishes, price), Aplicar, Ignorar, Verificar de nuevo and Cancelar, and the privacy note. It starts automatically once after identification, and again only on user action (editing the form marks the result as outdated), which avoids a request per keystroke and keeps the queue free for the next scan. A pure `verificationFlow` reducer (idle, verifying, result, failed, outdated) handles stale request ids and unmount, like `scanFlow`. Colección rows get a price cell and a Verificar action opening a dialog that reuses the same panel with a saved card; for a card with `external_id` the result is one candidate whose only meaningful difference is usually the price, so the dialog highlights old and new price.

Alternatives: verify on every field edit with debounce (more requests, flicker, 2/s limit pressure); a full card detail page (a larger UI change outside this scope).

### D13. Test strategy
- Pure unit tests for normalization, matching, state classification, ranking and `pickPrice` using `CatalogCard` fixtures.
- Adapter tests with an injected `fetch` returning fixtures trimmed from real 2026-11-27 responses (Scryfall `lea/161`, `named` ambiguous 404, a foil-only print, TCGdex `swsh3-136`, `sv01` set detail, an empty list, HTML 400).
- HTTP layer tests with fake timers: spacing per class, serial order, 429 pause, single retry, timeout, deadline, cancel dropping queued calls.
- Cache tests on in-memory SQLite.
- Handler tests for strict payloads, cancel registry and the preview allowlist.
- `scripts/fake-catalog-server.mjs` (dev only, excluded from packaged files) serving canned Scryfall and TCGdex shapes and images, with a scenario selected by an environment variable (verified, ambiguous, not found, 429, 503, slow, HTML error, no price); `SCRYFALL_BASE_URL` and `TCGDEX_BASE_URL` are honored only when `!app.isPackaged`, the same pattern as the provider base URLs.
- An opt-in `npm run catalog:smoke` script performs a few real lookups to detect API drift; it is never part of `npm test`.

## Risks / Trade-offs

- **TCGdex is community-run** and has no published limits or uptime promise → polite 100 ms spacing, cache, non-blocking failures, a port that allows swapping the source.
- **Pokémon price quality** (missing or approximate, especially promos) → null with a reason and a visible "reference" label; never auto-overwrite a stored price with null.
- **Printed set code cannot be resolved directly in TCGdex** → lazy set detail lookups bounded at 8 per verification and cached for a week; if the code is unknown the name and number still match.
- **Scryfall path quirk** (HTML 400 without a query string) may be transient or a regression on their edge → always send `?format=json`, treat HTML as `invalid_response`, and cover it with a fixture and the smoke script.
- **Wrong catalog match applied by habit** → nothing is applied without a click, differences are marked, ambiguous results are never preselected.
- **Rate limit stress during continuous scanning** (one verification per card, 2/s class) → one shared queue; Pokémon lookups take several requests, so a burst of scans can queue; verification is non-blocking and is cancelled on save.
- **Non-English cards** have thinner catalog data and prices → English fallback is reported in the result; price comes from the shared product and is labelled as a reference.
- **Image host allowlist** must follow the services' CDNs → centralized constants, covered by tests and the smoke script.

## Migration Plan

1. Migration `003` creates `catalog_cache`; it runs at startup and touches no other table.
2. The settings file is read as before; missing `verification` means enabled and USD; nothing is rewritten until a save.
3. Existing cards keep null catalog fields until verified; no backfill job.
4. Rollback: the table and the extra settings fields are inert for the previous version (it ignores unknown settings fields and never queries the table).

## Open Questions

- Is dropping the Pokémon TCG API key setting and using TCGdex acceptable? (Assumed yes because of the 2027-03-01 shutdown.)
- Is USD the right default currency, and are TCGplayer market price (USD) and Cardmarket trend (EUR) the metrics the user wants?
- Should the Colección row action be an inline Verificar button with a dialog (assumed) or wait for the card detail page planned elsewhere?
- Should `Foil` for Pokémon be treated as Holo (assumed) or flagged as a finish mismatch?
