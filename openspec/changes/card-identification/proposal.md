## Why

The MVP can show a live camera and capture a still image, but the captured image goes nowhere: cards still have to be typed in by hand, which defeats the purpose of the app. The scaffold already left the pieces in place (camera capture, an encrypted API key, a configurable model setting, the `identify` service stub, the card/folder data layer and the image store). This change connects them so a captured card becomes a reviewed, saved inventory entry in a few seconds.

Users differ in which AI account they already pay for, so identification must work with either Anthropic (Claude) or OpenAI, chosen in Ajustes. Supporting both from the start, behind one internal interface, costs less than retrofitting a second provider into a Claude-shaped service later.

## What Changes

- Pressing **Capturar** on Escanear sends the captured image to the **active vision provider** (Anthropic or OpenAI) **from the main process**. The renderer never sees an API key and cannot choose the provider, prompt or model; main resolves them from Ajustes. The `identify` stub is replaced by an orchestrator plus one adapter per provider.
- Before sending, main downsizes and recompresses a copy of the image (cost and latency); the original full-resolution capture is untouched.
- Both providers get the same instructions and the same output schema and are required to answer in structured form; the reply is validated with the same zod schema in main and normalized to one result: card fields (`game`, `name`, `name_en`, `set_name`, `set_code`, `number`, `rarity`, `type`, `lang`, `finish`, optional estimated `condition`), a confidence score, a list of uncertain fields, and which provider and model answered. Unrecognized or unreadable images are a normal outcome, not a crash.
- Stable error codes, timeout, retry policy and cancellation are identical for both providers: no API key for the active provider (naming it), no network, timeout, rate limit, exhausted credit/quota, invalid key, unknown model, invalid model output, card not recognized, and low confidence. Every error offers retry and manual entry.
- A loading indicator with **Cancelar** covers the request; cancellation aborts the network call.
- A review form shows the captured image next to the editable fields, says which provider suggested the data, and highlights low-confidence results and uncertain fields. The user chooses folder and position and presses **Guardar**.
- Saving writes the full-resolution JPEG under `userData/images`, creates the card with its relative `image_path`, and merges into an identical card by summing `qty`. Failed saves leave no orphan file.
- **Escaneo continuo**: **Guardar y escanear otra** saves and returns to a live preview without reopening the camera, keeping folder and position as defaults for the next card.
- **Ajustes**: active-provider selector (Anthropic | OpenAI), one encrypted API key per provider (same rules as today: never sent to the renderer, only "has key" and a masked hint, refuse to store without OS encryption), one editable model per provider with current defaults (`claude-sonnet-5-5`, `gpt-6.1-terra`), and **Probar conexión** per provider (checks key and model without sending an image).
- **Migration**: the Anthropic key and model saved by the MVP keep working with no user action. A saved model equal to the MVP default `claude-sonnet-4-5` (retired by Anthropic on November 30, 2026) is replaced by the new default.
- **MODIFIED** `camera-capture`: a capture is no longer display-only; it feeds identification and is persisted only when the user saves.
- **MODIFIED** `inventory`: identical-card merge now defines what happens to the image of a merged card.
- **MODIFIED** `settings`: per-provider keys and models, active provider, connection test, migration of MVP settings; only the Scryfall and Pokémon TCG services remain stubs. **BREAKING** (internal only): the settings IPC payloads and `SettingsView` gain a provider dimension; the only consumer is the Ajustes page, updated in this change.
- Tests mock both SDKs at the client boundary; end-to-end checks use a local fake server for both providers. No test performs a real network call.

### Out of scope (later changes)

- Verifying or enriching the result against Scryfall or the Pokémon TCG API (set/number confirmation, official image, price): change `card-verification`. This change stores whatever the model read, as reviewed by the user.
- Bulk move of cards and a folder-management UI (create, rename, delete folders): change `bulk-move-and-folders-ui`. The save form can only pick existing folders.
- Backup, CSV/JSON export and import: change `backup-import-export`.
- Code signing and release pipeline: change `packaging-and-signing`.
- Providers other than Anthropic and OpenAI (Gemini, local models, OpenAI-compatible endpoints, Azure/Bedrock), automatic fallback to the other provider on failure, comparing both providers on one capture, and storing which provider identified a saved card.
- Detecting several cards in one photo, automatic card-edge cropping, condition grading beyond a rough estimate, editing the saved image, a model picker that lists models from the provider, and usage/cost tracking.

### Future changes (already proposed, not created)

- `card-verification`, `bulk-move-and-folders-ui`, `backup-import-export`, `packaging-and-signing`.

## Capabilities

### New Capabilities

- `card-identification`: main-process identification of a captured card image with the active provider: image preparation, structured and validated output identical across providers, confidence, cancellation, error handling and privacy disclosure.
- `scan-review-save`: reviewing and correcting identified data, choosing folder and position, saving the card with its image, discarding, manual entry fallback and continuous scanning.

### Modified Capabilities

- `camera-capture`: "Full-resolution capture" no longer forbids storing or sending the image; the capture feeds identification and is persisted only on save.
- `inventory`: "Merge identical cards" gains the rule for the image of a merged card.
- `settings`: keys, key removal, secure-storage refusal and key secrecy become per provider; "Configurable Claude model" is replaced by a per-provider model; new active-provider selection, connection test and migration of MVP settings; "Main-only external services" now covers Anthropic and OpenAI as implemented services.

## Impact

- Code: `src/main/services/identify.ts` becomes the provider-independent orchestrator, with adapters in `src/main/services/providers/` (Anthropic, OpenAI), shared prompt and output schema, an image-preparation helper, new IPC handlers, and a reworked settings store (`src/main/settings/store.ts`) with per-provider data and migration. `src/shared` gains provider, identify and scan schemas and channels; `src/preload` exposes the new `window.api` methods; the Escanear and Ajustes pages change in `src/renderer`.
- Dependencies: `@anthropic-ai/sdk` (already present, 1.14) and the official `openai` SDK (new production dependency, 7.x, requires Node 22 which the project already requires). No image library (Electron's built-in image API).
- Data: no database migration (`cards.image_path` already exists); settings file gains a versioned per-provider layout, migrated on read; new JPEG files under `userData/images`.
- Network: the app now makes outbound HTTPS calls to `api.anthropic.com` and `api.openai.com`, from the main process only. The renderer CSP stays unchanged (`connect-src 'self'`).
- Privacy and cost: card photos are sent to the active provider and each identification consumes that provider's API credits; the UI names the provider.
