# Design

## Context

Greenfield desktop app for macOS, Windows and Linux. See `proposal.md` for motivation and scope and `specs/` for the behavioral requirements. This design records the technical choices that shape the scaffold; later changes (identification, verification, backup, packaging) build on them and must not need to revisit them.

Constraints: strict security posture (isolated renderer, all secrets and network in main), local-only data, Spanish UI with English code, a native module (`better-sqlite3`) that must work under both Electron and Node (tests).

## Goals / Non-Goals

**Goals:**
- A secure, typed boundary between renderer and main that later features reuse unchanged.
- A migration-driven SQLite schema that already includes the final shape of `folders`, `cards` and the FTS index.
- Testable main-process logic: handlers are thin wrappers over pure functions that take a `Database` handle.

**Non-Goals:**
- Real network integrations, scan-to-save flow, import/export, signing/notarization, auto-update.
- Multi-user or cloud sync; the database is single-user and local.
- Text search by folder name inside FTS (folder is a filter in the scaffold; revisit in `bulk-move-and-folders-ui`).

## Decisions

### D1. Build tooling: electron-vite (not Electron Forge)
Use `electron-vite` for dev/build and `electron-builder` for packaging (mandated by the stack).
- Why: one Vite-based config for main, preload and renderer; fast HMR; first-class TypeScript and React template; clean separation with electron-builder, which we need anyway for dmg/nsis/AppImage.
- Alternatives: **Electron Forge** (+ Vite plugin) bundles its own makers and packaging, which would duplicate or conflict with electron-builder, and its Vite plugin is still labelled experimental. **Hand-rolled Vite/esbuild** means maintaining three configs for no benefit.

### D2. SQLite: better-sqlite3 in main, own migration runner
Synchronous `better-sqlite3`, opened once in main with `foreign_keys=ON`, WAL journal, and a small in-house migration runner (ordered `NNN_name.sql` files / TS strings, version stored in `PRAGMA user_version`, each migration in a transaction).
- Why: synchronous API fits main-process handlers and makes transactions trivial; SQLite bundled with FTS5 enabled; excellent performance for a personal inventory; no ORM means the schema in specs is the schema in code.
- Alternatives: **node:sqlite** (still experimental, FTS5 build flags not guaranteed in Electron's Node); **sql.js** (WASM, whole DB in memory, manual persistence); **Drizzle/Prisma** (extra layer, heavier packaging, migrations tooling we do not need for ~2 tables).
- Native module handling: `electron-builder install-app-deps` rebuilds for Electron before `dev` and `dist:*`; `better-sqlite3` is `asarUnpack`ed. Tests run under plain Node, so `pretest` rebuilds for the Node ABI. Scripts guard the switch so each command leaves the right binary in place.
- Ids are `INTEGER PRIMARY KEY` (rowid); dates are ISO-8601 UTC strings; `condition`/`finish`/`game` enforced with `CHECK` constraints; `folders.parent_id` and `cards.folder_id` are foreign keys with `ON DELETE RESTRICT`.

### D3. Search: FTS5 external-content table + triggers
`cards_fts` is an FTS5 table (`content='cards'`, `content_rowid='id'`) over `name, name_en, set_name, set_code, number, rarity, position`, tokenizer `unicode61 remove_diacritics 2`, `prefix='2 3'`. Insert/update/delete triggers on `cards` keep it in sync. The search function turns user text into `"term"*` tokens joined by AND after stripping/escaping FTS syntax, so user input is always plain text.
- Why: accent- and case-insensitive prefix matching is built in; external content avoids storing text twice.
- Alternatives: `LIKE '%x%'` (no accent folding, slow at scale); a separate normalized column (manual maintenance); trigram tokenizer (larger index, substring semantics we do not need).

### D4. Preload API: domain-grouped, invoke-only, typed from shared contract
`src/shared` defines (a) channel name constants (`domain:action`), (b) zod schemas for each request, and (c) a single `ApiContract` type mapping each channel to `{ request, response }`. Preload builds `window.api = { folders: {...}, cards: {...}, settings: {...}, camera: {...} }` where every function is `ipcRenderer.invoke(channel, payload)` and returns `Result<T>`. Main registers handlers through one `handle(channel, schema, fn)` helper that parses with zod, runs `fn`, converts exceptions to `{ ok:false, error:{code,message} }`, and logs details only in main. The renderer gets `window.api` types from the same contract (`declare global`), so wrong calls fail compilation.
- Why: a narrow, explicit surface; the contract is a single source of truth so renderer, preload and handlers cannot drift; validation is impossible to forget because registration requires a schema.
- Alternatives: exposing `ipcRenderer` or a generic `invoke(channel, ...)` (lets compromised renderer call anything and loses typing); `electron-trpc` or similar (extra dependency and abstractions for a small surface); throwing errors across IPC (Electron serializes messages and loses codes).
- Events main-to-renderer are not needed in the scaffold; if added later they use a dedicated subscribe function returning an unsubscribe, never raw `on`.

### D5. Camera permissions per operating system
Renderer uses `navigator.mediaDevices.getUserMedia` and `enumerateDevices`, listens to `devicechange`, requests `{ width: { ideal: 4096 }, height: { ideal: 2160 } }` so the driver picks its maximum, and captures with canvas at `videoWidth × videoHeight` then `toBlob('image/jpeg', 0.92)`.
In main, `session.setPermissionRequestHandler` and `setPermissionCheckHandler` allow only `media` with `mediaTypes` containing only `video` when the requesting origin equals the app origin; everything else is denied. The app origin is the dev server URL in development and a custom privileged `app://renderer` scheme in production (not `file://`, whose origin is opaque and cannot be checked meaningfully).
- **macOS**: `mac.extendInfo.NSCameraUsageDescription` (Spanish text) in electron-builder; `build/entitlements.mac.plist` with `com.apple.security.device.camera` used for both `entitlements` and `entitlementsInherit` with `hardenedRuntime: true`. Before opening the stream, renderer calls `camera:ensureAccess`; main checks `systemPreferences.getMediaAccessStatus('camera')` and calls `askForMediaAccess('camera')` when `not-determined`. If `denied`/`restricted`, the page shows steps for Configuración del Sistema > Privacidad y seguridad > Cámara. Note that in `dev` the prompt is attributed to the Electron/terminal host app, and a denied choice is only resettable via `tccutil` or System Settings.
- **Windows**: no manifest declaration is needed for unpackaged (NSIS) desktop apps; Windows applies the "Let desktop apps access your camera" privacy switch, which surfaces as `NotAllowedError`/`NotReadableError`. The UI maps those errors to a message pointing at Configuración > Privacidad > Cámara.
- **Linux**: there is no OS prompt for AppImage; failures are usually device permissions (user not in `video` group) or the camera being in use. The UI shows the corresponding message; README documents it. Sandboxed formats (snap/flatpak) are out of scope.
- Last camera: `deviceId` stored in renderer `localStorage`; if it is no longer present, fall back to a label match, then to the default device.
- Alternatives: native camera modules (per-OS code, heavy); enabling all `media` permissions (violates security rule); `electron-store` for last camera (main round trip with no security gain).

### D6. Styling: CSS Modules (not Tailwind)
Use CSS Modules with CSS custom properties for design tokens; light/dark through `@media (prefers-color-scheme)` (and `color-scheme`), no JS theme state.
- Why: zero extra build dependencies or config; fully compatible with the strict CSP (no runtime style injection; extracted CSS file loaded from the app origin); scoped class names fit a five-page app with a small set of shared components; tokens make theming one place.
- Alternatives: **Tailwind** is excellent for speed and consistency but adds PostCSS/plugin config, a utility-class vocabulary every contributor must know, and noisy markup for a UI that is mostly forms and tables; it pays off with a larger design system. **CSS-in-JS** injects styles at runtime, which fights a strict `style-src`.

### D7. API key storage: safeStorage-encrypted blob in a settings file
`settings.json` in `userData` holds non-secret options (model) in plain JSON and the API key as base64 of `safeStorage.encryptString(key)`. Decryption happens only inside `services/identify.ts`'s key provider in main. `settings:get` returns `{ hasApiKey, apiKeyHint, model }`. On Linux, when `safeStorage.getSelectedStorageBackend()` is `basic_text` (no keyring), or `isEncryptionAvailable()` is false, saving is refused with a Spanish error.
- Why: keeps secrets out of SQLite (which is exported/backed up) and out of the renderer; the file approach is trivial to test with an injectable cipher.
- Alternatives: keytar/OS keychain native module (extra native dependency, maintenance status); storing in SQLite (ends up in backups); env var (not user-friendly).

### D8. Renderer structure and navigation
Plain React with state-based page switching (five pages, no deep links), a small `useApi` helper that unwraps `Result`, and no global state library. Pages live in `src/renderer/src/pages/{Coleccion,Escanear,Carpetas,Respaldo,Ajustes}`. An ESLint `no-restricted-imports` rule forbids importing `electron`, `node:*` and `src/main` from the renderer.
- Alternatives: React Router (unneeded dependency now; can be added when navigation grows); Redux/Zustand (premature).

### D9. Testing
Vitest in Node environment for `src/main` and `src/shared`: DB tests open `:memory:` databases and run the real migrations; handlers are tested through the registration helper without Electron by injecting the `Database`. Renderer is not unit-tested in the scaffold; page behavior is verified manually per tasks.

## Risks / Trade-offs

- [Native module ABI mismatch between Electron and Node tests] → `pre*` scripts rebuild for the right runtime; document in README; CI later runs the sequence explicitly.
- [Custom `app://` protocol and strict CSP break in dev or prod differently] → CSP is applied via response headers for the custom protocol and via `<meta>` in `index.html` for dev; a task verifies both with a blocked-resource check.
- [macOS camera permission can only be fully tested in a packaged, signed-ish build] → dev behavior is documented; verification of the packaged prompt is deferred to `packaging-and-signing`, while the plist/entitlement declarations are asserted in this change by inspecting generated config.
- [Linux without keyring cannot store the API key] → explicit refusal with guidance instead of plaintext fallback.
- [FTS external-content tables can drift if written outside triggers] → all writes go through the data layer; a test asserts index consistency after insert/update/delete and a maintenance `rebuild` is available.
- [Seed script accidentally shipped] → lives outside `src/` build inputs (`scripts/seed.ts`), excluded from electron-builder `files`; a task verifies it is absent from the package list.

## Migration Plan

Not applicable to existing data (greenfield). The migration runner is the mechanism for all future schema changes: add a new numbered migration, never edit applied ones. Rollback of a released schema is not supported; users restore from backup (future `backup-import-export`).

## Open Questions

- Default Claude model identifier shown in Ajustes: pick the current recommended vision-capable model when implementing `identify.ts` stubs; configurable so it can change without code edits.
- Spanish copy for camera/permission messages will be refined during implementation review.
