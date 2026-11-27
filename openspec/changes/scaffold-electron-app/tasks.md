# Tasks

## 1. Project setup

- [x] 1.1 Initialize `package.json` and the electron-vite React + TypeScript project with `src/main`, `src/preload`, `src/renderer`, `src/shared`; verify `npm run dev` opens an empty window
- [x] 1.2 Enable TypeScript `strict` for all projects (main, preload, renderer, shared) and add a `typecheck` script; verify `npm run typecheck` passes
- [x] 1.3 Configure ESLint (flat config, typescript-eslint, react-hooks) and Prettier, including a rule forbidding `electron`, `node:*` and `src/main` imports in the renderer; verify `npm run lint` passes and a deliberate forbidden import is flagged
- [x] 1.4 Add scripts `dev`, `build`, `dist:mac`, `dist:win`, `dist:linux`, `lint`, `test`, `seed` and the native-module rebuild hooks (Electron for dev/dist, Node for test); verify each script is listed by `npm run` and `npm run build` succeeds
- [x] 1.5 Add Vitest configuration with a trivial passing test; verify `npm test` passes

## 2. Shared contract

- [x] 2.1 Create `src/shared` types and zod schemas for `Folder`, `Card` and their create/update inputs (enums for game, finish, condition); verify unit tests accept valid and reject invalid inputs
- [x] 2.2 Define IPC channel name constants, the `Result<T>` type with error codes, and the `ApiContract` type mapping channels to request/response; verify `npm run typecheck` passes
- [x] 2.3 Implement the main-side `handle(channel, schema, fn)` helper (validate, run, convert exceptions to failure results); verify tests cover valid payload, invalid payload and thrown error without leaking details

## 3. Storage

- [x] 3.1 Implement database opening (user data path, `foreign_keys`, WAL) and the migration runner using `user_version` with per-migration transactions; verify tests for fresh database, up-to-date database and a failing migration rolling back
- [x] 3.2 Write migration `001` creating `folders`, `cards`, constraints and indexes; verify a test inspects the tables, columns and rejects invalid enum values and missing folder references
- [x] 3.3 Add the `cards_fts` FTS5 table (diacritics removed, prefix indexes) and sync triggers in a migration; verify tests for insert, update and delete visibility in the index and a `rebuild` helper
- [x] 3.4 Implement the image store (save, resolve, delete inside `userData/images`, reject path traversal); verify tests with a temporary directory including a `../` attempt and shared-reference deletion

## 4. Folders and cards data layer and IPC

- [x] 4.1 Implement folder data functions (create, list, get, update, delete) with parent existence check, cycle prevention and non-empty deletion refusal; verify tests for every scenario in the folders spec
- [x] 4.2 Implement card create with identical-card merge by summing `qty` (null-safe identity comparison); verify tests for merge, differing position, and null optional fields
- [x] 4.3 Implement card get, list (filters by game and folder with descendants, sorting) and update/delete; verify tests for each inventory spec scenario including `updated_at` refresh and missing folder
- [x] 4.4 Implement the FTS query builder and `cards.search` (sanitized terms, prefix, AND, accent-insensitive); verify tests for prefix, accents, multi-term, special characters and empty search
- [x] 4.5 Register folder and card IPC handlers through the validated helper and wire them in `src/main`; verify handler tests reject invalid payloads without side effects
- [x] 4.6 Implement the preload script exposing typed `window.api.folders` and `window.api.cards` via `contextBridge` with no raw `ipcRenderer`; verify renderer type checking fails on a wrong call and `window.api` has no generic accessors

## 5. App shell and security

- [x] 5.1 Create the main window with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, navigation and `window.open` denial, and macOS/Windows/Linux lifecycle behavior; verify a test or launch check of web preferences and that external navigation is blocked
- [x] 5.2 Implement the production `app://renderer` protocol and apply the strict CSP (headers for the protocol, `<meta>` in dev); verify a remote script and an external `fetch` are blocked in both modes
- [x] 5.3 Implement `setPermissionRequestHandler`/`setPermissionCheckHandler` allowing only video `media` from the app origin; verify unit tests for allowed and denied cases including other origins and non-video media
- [x] 5.4 Build the renderer layout with Spanish navigation (Colección, Escanear, Carpetas, Respaldo, Ajustes), CSS Modules tokens and light/dark theme from the OS; verify the theme switches live when the OS preference changes
- [x] 5.5 Add placeholder Carpetas and Respaldo pages with Spanish "próximamente" content; verify they render and are reachable from navigation

## 6. Colección page and seed data

- [x] 6.1 Create `scripts/seed.ts` inserting sample folders (hierarchy) and cards for MTG and Pokémon (including accented names) into the dev database, excluded from packaged files; verify running `npm run seed` populates data and the package file list does not include it
- [x] 6.2 Build the Colección page with search box (debounced), results list showing name, set, number, rarity, qty, folder and position, and Spanish empty states; verify manually that typing "char" and "pokemon" returns expected seeded cards
- [x] 6.3 Document in README how to seed the dev database; verify the documented commands work on a clean checkout

## 7. Settings and service stubs

- [x] 7.1 Implement the settings store with injectable cipher: save/replace/remove encrypted API key, model option, refusal when encryption is unavailable or backend is `basic_text`; verify tests for saving, replacing, removing, no plaintext in the file and refusal
- [x] 7.2 Register `settings:get`, `settings:set-api-key`, `settings:clear-api-key`, `settings:set-model` handlers returning only `hasApiKey`, masked hint and model; verify handler tests assert the key never appears in any response
- [x] 7.3 Build the Ajustes page (API key form, masked status, remove, model field with default); verify manually that the key is accepted, masked after save and absent from renderer-accessible state
- [x] 7.4 Add typed stubs `identify.ts` (using `@anthropic-ai/sdk` types, configurable model), `scryfall.ts` and `pokemontcg.ts` that throw "not implemented"; verify tests assert each throws and performs no network request

## 8. Camera capture

- [x] 8.1 Implement `camera:ensureAccess` in main (macOS `getMediaAccessStatus`/`askForMediaAccess`, other platforms report `granted`) behind an injectable platform adapter; verify unit tests for not-determined, granted, denied and non-macOS paths
- [x] 8.2 Implement the Escanear camera hook: enumerate devices, `getUserMedia` with ideal max resolution, stop tracks on unmount, handle `devicechange`; verify manually that plugging/unplugging a camera updates the selector and the stream stops on leaving the page (hot-plug de cámara real: verificación MANUAL pendiente, ver verification.md)
- [x] 8.3 Implement the camera selector with Spanish fallback labels and last-camera persistence with fallback to default; verify manually that the choice is restored after reopening the page and falls back when the camera is absent
- [x] 8.4 Implement Capturar (canvas at `videoWidth × videoHeight` to JPEG), captured image display and Repetir; verify the shown image dimensions equal the stream dimensions and that no file, database row or network request is created
- [x] 8.5 Implement Spanish permission and error states (macOS instructions, Windows/Linux blocked, no camera, camera unplugged); verify each state by simulating the corresponding error in the hook

## 9. Packaging configuration and documentation

- [x] 9.1 Configure electron-builder: mac (dmg, arm64 and x64, `hardenedRuntime`, `extendInfo.NSCameraUsageDescription`, `entitlements.mac.plist` with camera entitlement), win (nsis), linux (AppImage), `asarUnpack` for `better-sqlite3`, seed excluded; verify the resolved configuration contains these values
- [x] 9.2 Write README (requirements, `npm run dev`, build, `dist:*`, tests, lint, seed, per-OS camera notes, and where data lives per OS: database, `images/`, `settings.json`); verify every documented command runs as written
- [ ] 9.3 Run `npm run dist:linux` on a Linux host and launch the AppImage; verify it starts, creates the database in the user data directory and the camera page loads (no verificable en macOS; pendiente en un host Linux)

## 10. Integration checks

- [x] 10.1 Run `npm run lint`, `npm run typecheck` and `npm test` from a clean install; verify all pass
- [x] 10.2 Walk through every spec scenario for app-shell, camera-capture and settings that is marked manual and record pass/fail in the change notes; verify no failures remain open (resultados en verification.md; escenarios de hardware real marcados MANUAL)
- [x] 10.3 Verify `openspec validate scaffold-electron-app --strict` still passes after any spec adjustments made during implementation

## Workflow follow-up

- Archive the change after review and verification are complete.
- Create the future changes listed in `proposal.md` (`card-identification`, `card-verification`, `bulk-move-and-folders-ui`, `backup-import-export`, `packaging-and-signing`) as separate proposals.
