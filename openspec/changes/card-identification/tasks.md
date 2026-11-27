## 1. Shared contract

- [x] 1.1 Add the error codes `no_api_key`, `auth_failed`, `network`, `timeout`, `rate_limited`, `quota_exceeded`, `model_not_found`, `invalid_response` and `cancelled`, and an optional typed `details` (`provider`, `retryAfterSeconds`) on failure results; verify the existing `handle` tests still pass and a new test round-trips each code with details
- [x] 1.2 Add `ProviderIdSchema` (`anthropic`, `openai`), `DEFAULT_MODELS` (`claude-sonnet-5-5`, `gpt-6.1-terra`) and the per-provider `SettingsView` with the new settings request schemas (set active provider, set/clear key, set/restore model, test connection); verify schema tests reject unknown providers and empty models
- [x] 1.3 Replace the stub identify schemas with `IdentifyRequestSchema` (strict: `requestId` uuid, `image` bytes up to 20 MB), the flat `RecordCardWireSchema`, the discriminated `IdentifyResultSchema` (with `provider` and `model`) and `LOW_CONFIDENCE_THRESHOLD`; verify tests for valid replies, blank-to-null normalization, missing `game`/`name`, out-of-range confidence, oversized strings and rejection of extra request fields such as `provider` or `model`
- [x] 1.4 Add `ScanSaveRequestSchema` (strict, no `image_path`), the `{ card, merged }` response and the channels `scan:identify`, `scan:cancel`, `scan:save` plus the new settings channels in the contract; verify `npm run typecheck` and a schema test that rejects an `image_path` in the save request

## 2. Settings store per provider

- [x] 2.1 Rework `src/main/settings/store.ts` to the v2 layout (active provider, per-provider key, hint and model) with `setActiveProvider`, `setApiKey(p)`, `clearApiKey(p)`, `setModel(p, model | null)`, `view()` and main-only `readProviderConfig(p)`; verify tests for per-provider independence, encrypted-only storage of both keys, refusal when secure storage is unavailable, and that `view()` never contains a key
- [x] 2.2 Implement migration on read from the MVP layout (move ciphertext and hint under Anthropic, keep a custom model, drop `claude-sonnet-4-5`, Anthropic active) with no write at startup; verify tests with an MVP fixture file, a retired-default fixture, and an unreadable file that is left untouched until the next save
- [x] 2.3 Register the settings channels (active provider, key, model, restore default) and update the preload API; verify handler tests and that no settings response contains a key

## 3. Image preparation

- [x] 3.1 Define the `ImagePreparer` port and a JPEG validator (magic bytes, size limit) shared by identify and save; verify tests for valid JPEG, PNG bytes, empty data and oversize data
- [x] 3.2 Implement the production preparer with Electron's image API (longest side at most 1568 px, never enlarge, JPEG quality 85) with the dimension math in a pure function; verify unit tests for the math (landscape, portrait, small image) and, in a real Electron run, that a 3840×2160 capture becomes 1568×882 and is smaller in bytes

## 4. Provider port and adapters

- [x] 4.1 Create `identify-prompt.ts` with the system prompt and the JSON Schema generated from `RecordCardWireSchema`; verify a test that the schema has every property required, `additionalProperties: false` on objects, no root `anyOf`, and exactly the wire schema's fields
- [x] 4.2 Define the `IdentifyProvider` port, `ProviderFailure` and the factory signature `(apiKey, options) => IdentifyProvider`; verify `npm run typecheck`
- [x] 4.3 Implement the Anthropic adapter (Messages API, image block, `output_config.format` JSON schema, `max_tokens` 4096, no sampling or thinking parameters, text block read by type, `stop_reason` refusal/max_tokens handling, `models.retrieve` for the connection test, `classify` per the design table); verify unit tests with a mocked client for request shape, reply extraction, refusal, truncation and every classified error built from the SDK's real error classes
- [x] 4.4 Add the `openai` dependency and implement the OpenAI adapter (Responses API, `input_image` data URL with `detail: 'high'`, strict `text.format` JSON schema, `max_output_tokens` 4096, `store: false`, no sampling or reasoning parameters, `output_text` extraction, refusal and `incomplete` handling, `models.retrieve`, `classify` including `insufficient_quota`); verify unit tests with a mocked client mirroring 4.3
- [x] 4.5 Write the shared provider contract suite and run it against both adapters; verify equivalent fake replies give identical normalized results and equivalent failures give identical codes
- [x] 4.6 Make both factories pass official base URLs when packaged and honor `ANTHROPIC_BASE_URL` / `OPENAI_BASE_URL` only in development, with keys always passed explicitly; verify tests for both modes and that an environment key is never used

## 5. Identification orchestrator

- [x] 5.1 Implement `identifyCard` in `src/main/services/identify.ts`: resolve active provider, key and model per call, fail with `no_api_key` (with provider) before building a client, prepare the image, call `extract`, validate and normalize with the shared schema, attach provider and model, compute `low_confidence`; verify tests for each status, provider switching between calls, and no client creation without a key
- [x] 5.2 Add the uniform policy: `maxRetries: 1`, 45 s per attempt, 60 s overall deadline combined with the user's signal, Spanish messages naming the provider, logging limited to provider, category and status; verify tests for deadline, retry-after propagation and that no log or message contains a key or image data
- [x] 5.3 Add the request registry with an `AbortController` per `requestId` and `cancel(requestId)`; verify tests that cancel aborts the call for both adapters, a late result is dropped, and an unknown id is a no-op
- [x] 5.4 Implement `testConnection(provider)` through the adapters' `testConnection` and the same code table; verify tests for success, `auth_failed`, `model_not_found` and no key

## 6. Save pipeline and IPC

- [x] 6.1 Add an internal `createOrMergeCard` returning `{ card, merged }` (public `createCard` unchanged) with the image rules for merged cards; verify tests for merge keeping an existing image, merge filling a missing image, and unchanged identity comparison
- [x] 6.2 Implement `saveScannedCard` (validate image, write file, create-or-merge, delete the new file when not kept or on failure); verify tests on in-memory SQLite and a temp directory for new card, identical card with and without image, database failure leaving no file, missing folder, invalid image, and a relative `image_path`
- [x] 6.3 Register `scan:identify`, `scan:cancel`, `scan:save` and `settings:test-connection`, wire services, settings store, preparer and image store in `src/main/index.ts`, and expose `window.api.scan` and `window.api.settings.testConnection`; verify handler tests for invalid payloads without side effects, the preload API test listing the new methods, and responses never containing a key
- [x] 6.4 Confirm the renderer still has no network access and the CSP is unchanged; verify in a real run that `fetch` to either provider host from the page is blocked while identification works through main

## 7. Renderer: Ajustes and Escanear

- [x] 7.1 Rework Ajustes: provider selector with warning when the active provider has no key, one key section per provider (save, replace, remove, masked hint), one model field per provider with its default and Restaurar, Probar conexión per provider, and the per-provider privacy note; verify manually against the fake server (success, 401, 404) and with an MVP settings file that the Anthropic key shows its hint with no action
- [x] 7.2 Implement the pure scan-flow reducer (`live`, `identifying`, `review`, `notRecognized`, `failed`, `saving`, `saved`) with retry, manual entry, discard, continuous defaults and stale-request handling; verify unit tests for every transition, Reintentar reusing the capture, and ignoring a result with an old request id
- [x] 7.3 Connect Capturar to identification with the loading indicator, Cancelar, capture disabled while identifying, cancel on unmount, and the Escanear notice naming the active provider; verify against the fake server that cancel aborts the request and that the notice changes after switching provider
- [x] 7.4 Build the result and error screens (not recognized, unreadable, `no_api_key` naming the provider with a link to Ajustes and a hint when only the other provider has a key, `auth_failed`, `network`, `timeout`, `rate_limited` with wait time, `quota_exceeded`, `invalid_response`, `model_not_found`), each with Reintentar and Rellenar a mano; verify each screen against the fake server for both providers
- [x] 7.5 Build the review form (captured image, editable fields, defaults, estimated-condition label, "Sugerido por <proveedor> · <modelo>", validation messages, low-confidence warning, uncertain-field highlights cleared on edit); verify unit tests for validation and flag logic and a manual check with a low-confidence fake reply
- [x] 7.6 Add the folder picker (full-path labels, "Sin carpeta", no-folders hint) and free-text position; verify with seeded folders that labels show ancestors and the chosen values are saved
- [x] 7.7 Implement Guardar, Guardar y escanear otra (camera stays open, folder and position carried over, session counter), the merged-quantity confirmation, Descartar, and the unsaved-capture confirmation; verify in a real run saving a new and an identical card, no camera restart in continuous mode, and that declining the confirmation keeps the form

## 8. Verification and documentation

- [x] 8.1 Add the dev-only `scripts/fake-vision-server.mjs` (Anthropic `/v1/messages`, OpenAI `/v1/responses`, `/v1/models/:id`; canned identified, not-a-card, low-confidence, 401, 404, 429, quota, 5xx, malformed and slow replies selected by an environment variable); verify both SDKs reach it through `ANTHROPIC_BASE_URL` / `OPENAI_BASE_URL` and the script is excluded from packaged files
- [x] 8.2 Walk the full flow in the real app with the fake camera and the fake server for each provider (capture, identify, edit, choose folder, save, merge, continuous scan, each error screen, provider switch, connection test, MVP settings migration), note the observed latency, and record pass/fail per spec scenario in `verification.md`; mark anything needing real keys or a real camera as manual
- [x] 8.3 Update the README with the identification flow, provider choice and default models, the privacy and cost note per provider, the development base-URL overrides and how to run the fake server; verify the documented commands run as written
- [x] 8.4 Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`, then `openspec validate card-identification --strict`; verify all pass
