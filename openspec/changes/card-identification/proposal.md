## Why

The MVP can show a live camera and capture a still image, but the captured image goes nowhere: cards still have to be typed in by hand, which defeats the purpose of the app. The scaffold already left the pieces in place (camera capture, the encrypted Anthropic API key, a configurable model setting, the `identify` service stub, the card/folder data layer and the image store). This change connects them so a captured card becomes a reviewed, saved inventory entry in a few seconds.

## What Changes

- Pressing **Capturar** on Escanear sends the captured image to Claude's vision API **from the main process**; the renderer never sees the API key and cannot choose the prompt or model. The `identify` stub is replaced by a real implementation that uses the model configured in Ajustes.
- Before sending, main downsizes and recompresses a copy of the image (cost and latency); the original full-resolution capture is untouched.
- Claude answers through a forced, structured tool call; the reply is validated with zod in main and returned as card fields (`game`, `name`, `name_en`, `set_name`, `set_code`, `number`, `rarity`, `type`, `lang`, `finish`, optional estimated `condition`) plus a confidence score and a list of uncertain fields. Unrecognized or unreadable images are a normal outcome, not a crash.
- A loading indicator with a **Cancelar** button covers the request; cancellation aborts the network call.
- Explicit, Spanish error handling for: no API key, no network, timeout, rate limit, invalid key, unknown model, invalid or malformed model output, card not recognized, and low confidence. Every error offers retry and manual entry.
- A review form shows the captured image next to the editable fields. Low-confidence results and uncertain fields are highlighted. The user chooses folder and position and presses **Guardar**.
- Saving writes the full-resolution JPEG under `userData/images`, creates the card with its relative `image_path`, and merges into an identical card by summing `qty` (the existing merge rule). Failed saves leave no orphan file.
- **Escaneo continuo**: **Guardar y escanear otra** saves and returns to a live preview without reopening the camera, keeping folder and position as defaults for the next card.
- **MODIFIED** `camera-capture`: a capture is no longer display-only; it feeds identification and is persisted only when the user saves.
- **MODIFIED** `inventory`: identical-card merge now defines what happens to the image of a merged card.
- **MODIFIED** `settings`: only the Scryfall and Pokémon TCG services remain stubs.
- Tests mock the Anthropic SDK at the client boundary; no test performs a network call.

### Out of scope (later changes)

- Verifying or enriching the result against Scryfall or the Pokémon TCG API (set/number confirmation, official image, price): change `card-verification`. This change stores whatever Claude read, as reviewed by the user.
- Bulk move of cards and a folder-management UI (create, rename, delete folders): change `bulk-move-and-folders-ui`. The save form can only pick existing folders.
- Backup, CSV/JSON export and import: change `backup-import-export`.
- Code signing and release pipeline: change `packaging-and-signing`.
- Detecting several cards in one photo, automatic card-edge cropping, condition grading beyond a rough estimate, editing the saved image, and a "test API key" button in Ajustes.

### Future changes (already proposed, not created)

- `card-verification`, `bulk-move-and-folders-ui`, `backup-import-export`, `packaging-and-signing`.

## Capabilities

### New Capabilities

- `card-identification`: main-process identification of a captured card image with Claude vision: image preparation, structured and validated output, confidence, cancellation, error handling and privacy disclosure.
- `scan-review-save`: reviewing and correcting identified data, choosing folder and position, saving the card with its image, discarding, manual entry fallback and continuous scanning.

### Modified Capabilities

- `camera-capture`: "Full-resolution capture" no longer forbids storing or sending the image; the capture feeds identification and is persisted only on save.
- `inventory`: "Merge identical cards" gains the rule for the image of a merged card.
- `settings`: "Main-only external services" now requires a working identification service while keeping the other two services as stubs.

## Impact

- Code: `src/main/services/identify.ts` (real implementation), a new image-preparation helper and IPC handlers in `src/main`, new channels and schemas in `src/shared`, a `window.api` group in `src/preload`, and the Escanear page plus new review components in `src/renderer`. `src/main/index.ts` wires the service with the settings store and the image store.
- Dependencies: `@anthropic-ai/sdk` is already a production dependency; no new packages (image resizing uses Electron's built-in image API).
- Data: no database migration (`cards.image_path` already exists); new JPEG files under `userData/images`.
- Network: the app now makes outbound HTTPS calls to Anthropic from the main process only. The renderer CSP stays unchanged (`connect-src 'self'`).
- Privacy and cost: card photos are sent to Anthropic and each identification consumes API credits; the UI says so.
