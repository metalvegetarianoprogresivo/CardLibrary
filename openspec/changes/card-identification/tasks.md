## 1. Shared contract

- [ ] 1.1 Add the error codes `no_api_key`, `auth_failed`, `network`, `timeout`, `rate_limited`, `model_not_found`, `invalid_response` and `cancelled` to `ERROR_CODES`; verify the existing `handle` tests still pass and a new test accepts each code in a failure result
- [ ] 1.2 Replace the stub identify schemas with `IdentifyRequestSchema` (strict: `requestId` uuid, `image` bytes up to 20 MB), the discriminated `IdentifyResultSchema` (identified / not_a_card / unreadable, confidence, uncertain fields, `type`, optional `condition`) and the `LOW_CONFIDENCE_THRESHOLD` constant; verify schema tests for valid replies, blank-to-null normalization, missing `game`/`name`, out-of-range confidence, oversized strings and rejection of extra request fields
- [ ] 1.3 Add `ScanSaveRequestSchema` (strict: card fields without `image_path`, plus `image` bytes) and the `{ card, merged }` response type, and the channels `scan:identify`, `scan:cancel`, `scan:save` with their contract entries; verify `npm run typecheck` and a schema test that rejects an `image_path` in the save request

## 2. Image preparation

- [ ] 2.1 Define the `ImagePreparer` port and a JPEG validator (magic bytes, size limit) used by both identify and save; verify tests for valid JPEG, PNG bytes, empty data and oversize data
- [ ] 2.2 Implement the production preparer with Electron's image API (resize so the longest side is at most 1568 px, never enlarge, JPEG quality 85) with the dimension math in a pure tested function; verify unit tests for the dimension math (landscape, portrait, small image) and, in a real Electron run, that a 3840×2160 capture becomes 1568×882 and is smaller in bytes

## 3. Identification service

- [ ] 3.1 Create the system prompt and `record_card` tool definition from `design.md` in one module; verify a test that the tool schema lists exactly the fields of the shared result schema
- [ ] 3.2 Implement `identifyCard` in `src/main/services/identify.ts`: read key and model at call time, refuse without a key before creating a client, prepare the image, call the API with the forced tool and a single image block, extract the `tool_use` input and validate it with zod; verify tests with a mocked client for request shape (model, forced tool, one image, no key in logs), each status, missing key making no client call, and the model being read on every call
- [ ] 3.3 Map SDK failures to stable codes and Spanish messages (connection, timeout, 401/403, 404, 429 with `retry-after`, 5xx/529, malformed or missing tool output) and configure `maxRetries: 1` and a 45 s timeout; verify one test per mapping and that no message contains the key or image data
- [ ] 3.4 Add the in-flight request registry with `AbortController` per `requestId` and `cancel(requestId)`; verify tests that cancel aborts the call and returns `cancelled`, a late result is dropped, and an unknown id is a no-op

## 4. Save pipeline

- [ ] 4.1 Add an internal `createOrMergeCard` returning `{ card, merged }` (public `createCard` unchanged) and the image rules for merged cards; verify tests for merge keeping an existing image, merge filling a missing image, and no change to identity comparison
- [ ] 4.2 Implement `saveScannedCard` (validate image, write file, create-or-merge, delete the new file when it is not kept or when anything fails); verify tests on in-memory SQLite and a temp directory for new card, identical card with image, identical card without image, database failure leaving no file, missing folder, invalid image, and `image_path` stored as a relative path

## 5. IPC and preload

- [ ] 5.1 Register `scan:identify`, `scan:cancel` and `scan:save` through the validated `handle` helper and wire the real service, settings store, image preparer and image store in `src/main/index.ts`; verify handler tests for invalid payloads without side effects, extra fields rejected, and responses never containing the key
- [ ] 5.2 Expose typed `window.api.scan.{identify, cancel, save}` in the preload; verify the preload API test lists the new methods and a type-level check fails on a wrong call
- [ ] 5.3 Confirm the renderer still has no network access and the CSP is unchanged; verify in a real run that `fetch` to the API host from the page is blocked while identification works through main

## 6. Escanear flow

- [ ] 6.1 Implement the pure scan-flow reducer (`live`, `identifying`, `review`, `notRecognized`, `failed`, `saving`, `saved`) including retry, manual entry, discard, continuous mode defaults and stale-request handling; verify unit tests for every transition, for Reintentar reusing the capture, and for ignoring a result with an old request id
- [ ] 6.2 Connect Capturar to identification: show the captured image, a Spanish loading indicator with Cancelar, disable capture while identifying, and cancel on page unmount; verify in a real run (against the fake server from 7.1) that cancel aborts the request and returns to the capture with Repetir and Rellenar a mano
- [ ] 6.3 Build the result and error screens: not recognized and unreadable (with the model's reason), no key (with a link to Ajustes), invalid key, no network, timeout, rate limit with wait time, invalid response, unknown model; each with Reintentar and Rellenar a mano; verify each screen against the fake server and that retry resends the same image
- [ ] 6.4 Build the review form: captured image beside editable fields, defaults (Normal, NM, qty 1), estimated-condition label, Spanish validation messages, low-confidence warning and highlighted uncertain fields cleared on edit; verify unit tests for validation and flag logic and a manual check with a low-confidence fake reply
- [ ] 6.5 Add the folder picker with full-path labels, "Sin carpeta" and the no-folders hint, plus the free-text position; verify with seeded folders that labels show ancestors and the chosen folder and position are saved
- [ ] 6.6 Implement Guardar, Guardar y escanear otra (camera stays open, folder and position carried over, session counter), the saved confirmation including the merged-quantity message, Descartar, and the unsaved-capture confirmation when navigating away or capturing again; verify saving a new card and an identical one in a real run, that the camera is not restarted in continuous mode, and that declining the confirmation keeps the form
- [ ] 6.7 Add the image-transmission disclosure to Escanear and to the API key section of Ajustes; verify both pages show the Spanish note

## 7. Verification and documentation

- [ ] 7.1 Add a dev-only fake Anthropic server script (canned identified, not-a-card, low-confidence, 429, 401, malformed, slow replies) selectable by request content or an env variable; verify the app reaches it through `ANTHROPIC_BASE_URL` and the script is excluded from packaged files
- [ ] 7.2 Walk the full flow in the real app with the fake camera and the fake server (capture, identify, edit, choose folder, save, merge, continuous scan, each error screen) and record pass/fail per spec scenario in `verification.md`; mark anything needing a real API key or real camera as manual
- [ ] 7.3 Update the README with the identification flow, the privacy and cost note, the model setting, the `ANTHROPIC_BASE_URL` developer override and how to run the fake server; verify the documented commands run as written
- [ ] 7.4 Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`, then `openspec validate card-identification --strict`; verify all pass
