# Verification record

Environment: macOS 27 (arm64), Node 22.21, Electron 45.5, better-sqlite3 13.2 (SQLite 3.54 with FTS5).

Evidence legend:

- **Test**: automated Vitest test (`npm test`, 174 tests).
- **Run**: observed in a real Electron process (dev server, `electron .` on the built output, or the packaged `.app`), driven through the Chrome DevTools Protocol against a seeded temporary data directory.
- **Static**: confirmed by code inspection / type checking / lint.
- **MANUAL**: could not be verified on this machine; the user must test it by hand.

## Commands

| Check                                    | Result                                                                                |
| ---------------------------------------- | ------------------------------------------------------------------------------------- |
| `npm ci` from a clean `node_modules`     | pass                                                                                  |
| `npm run lint`                           | pass                                                                                  |
| `npm run typecheck`                      | pass                                                                                  |
| `npm test`                               | pass (19 files, 174 tests)                                                            |
| `npm run build`                          | pass                                                                                  |
| `npm run dev` (seeded)                   | pass: window opens, 11 seeded cards listed, hot reload server on `localhost:5173`     |
| `electron .` on `out/` (production mode) | pass: `app://renderer/index.html`, same data                                          |
| `electron-builder --mac --dir --arm64`   | pass: app launches, reads the database through the unpacked `better-sqlite3` binary   |
| `openspec validate ... --strict`         | pass                                                                                  |

## app-shell

| Scenario                                            | Result | Evidence                                                                                              |
| --------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------- |
| App starts                                          | pass   | Run (dev, production, packaged)                                                                       |
| Window closed on Windows or Linux                   | pass\* | Static: `window-all-closed` quits unless `darwin`. \*Not exercised on Windows/Linux hosts.            |
| Window closed on macOS                              | pass\* | Static: app stays alive and `activate` recreates the window. \*Not exercised interactively.           |
| Window web preferences                              | pass   | Test (`webPreferences.test.ts`)                                                                       |
| Renderer probes for Node                            | pass   | Run: `typeof require/process/Buffer/ipcRenderer` are all `undefined` in the page                      |
| Remote script blocked                               | pass   | Run (dev and production): injected `<script src=https://example.com/x.js>` blocked by CSP             |
| Renderer cannot reach the network directly          | pass   | Run (dev and production): `fetch('https://example.com')` blocked by `connect-src`                     |
| Navigation to external URL                          | pass   | Run: `location.href = 'https://example.com'` leaves the app on `app://renderer/index.html`            |
| `window.open`                                       | pass   | Run: returns `null`, no window created                                                                |
| API surface                                         | pass   | Run: `window.api` keys are `folders, cards, settings, camera` with only the declared methods          |
| Type checking                                       | pass   | Static: `api.typecheck.ts` holds `@ts-expect-error` lines that fail the build if they stop failing    |
| Valid payload                                       | pass   | Test (`register.test.ts`) and Run                                                                     |
| Invalid payload                                     | pass   | Test and Run (`cards.create({name:''})` returns `validation` failure without side effects)            |
| Unknown channel                                     | pass   | Static/Test: no generic `invoke` is exposed, so the renderer cannot name an unknown channel           |
| Handler failure                                     | pass   | Test (`handle.test.ts`): thrown error becomes an `internal` result with no details leaked             |
| Unrelated permission requested                      | pass   | Test (`permissions.test.ts`); Run: `geolocation` is `denied`                                          |
| Camera from app origin                              | pass   | Test; Run: with Chromium's fake device the page obtains a stream through the real permission handlers |
| Camera from other origin                            | pass   | Test                                                                                                  |
| System switches to dark mode                        | pass   | Run: emulating `prefers-color-scheme` changes the live page background (light `#f6f7f9`, dark `#14161b`) without reload |
| Navigation labels                                   | pass   | Run: Colección, Escanear, Carpetas, Respaldo, Ajustes                                                 |

## camera-capture

| Scenario                         | Result  | Evidence                                                                                                                         |
| -------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Preview starts                   | pass    | Run with Chromium fake camera (`getUserMedia` requested ideal 4096×2160, stream 3840×2160)                                       |
| Leaving the page                 | pass    | Run: after navigating to Colección every track is `ended`                                                                        |
| Several cameras                  | pass\*  | Static: selector lists every `videoinput`. \*Only one fake camera was available.                                                 |
| Unlabeled devices                | pass    | Test (`toCameraDevices` fallback labels in Spanish)                                                                              |
| Restore selection                | pass    | Test (remembered camera by id, then label)                                                                                       |
| Camera missing                   | pass    | Test (returns `null` so the default camera is used)                                                                              |
| Camera plugged in                | MANUAL  | Implemented with a `devicechange` listener; needs a real USB camera                                                              |
| Active camera unplugged          | MANUAL  | Implemented with track `ended` handling and the Spanish "desconectada" state; needs a real USB camera                            |
| macOS first use                  | MANUAL  | Unit-tested adapter (`not-determined` → `askForMediaAccess`); the real macOS prompt needs a hand test                            |
| macOS denied                     | MANUAL  | Spanish steps unit-tested; the real denied state needs a hand test                                                               |
| Windows or Linux blocked         | MANUAL  | Spanish copy per OS unit-tested; needs Windows/Linux hosts                                                                       |
| No camera available              | pass    | Test (`NotFoundError` classified as `no-camera`)                                                                                 |
| Packaged macOS app               | pass    | Run: packaged `Info.plist` contains `NSCameraUsageDescription`; config test covers hardened runtime and the camera entitlement   |
| Capture                          | pass    | Run: captured image is 3840×2160, equal to the stream size, JPEG                                                                 |
| No persistence or upload         | pass    | Run: no request, file or database row is created (card count unchanged); Static: capture only creates an object URL              |
| Retake                           | pass    | Run: **Repetir** discards the image and shows the preview again                                                                  |

## folders, inventory, storage

Every scenario is covered by automated tests in `src/main/db/*.test.ts` and `src/main/ipc/*.test.ts` (folders: create, hierarchy, reparent, cycle prevention, non-empty delete; inventory: create, defaults, merge by identity with null-safe comparison, filters with descendants, sorting, update, delete, IPC validation; search: prefix, accents, multi-term, special characters, empty; storage: fresh / up-to-date / failing migrations, schema constraints, FTS triggers, image store with `../` rejection and shared-reference deletion).

Run-level confirmations:

| Scenario                  | Result | Evidence                                                                                                  |
| ------------------------- | ------ | --------------------------------------------------------------------------------------------------------- |
| First launch              | pass   | Run: an empty data directory gets `card-inventory.db` created and migrated                                |
| Renderer access           | pass   | Run/Static: data reaches the page only through `window.api`                                               |
| Normal launch             | pass   | Run: fresh data directory shows 0 cards and the Spanish empty state                                       |
| Seed script               | pass   | Run: `npm run seed` inserts 7 folders and 11 cards; packaged `app.asar` contains no `scripts/` or seed    |
| Search while typing       | pass   | Run: `char` returns Charizard and Charmander; `pokemon` returns Entrenador Pokémon (accent-insensitive)   |
| No results / empty        | pass   | Run (empty collection state) and Static (no-results copy)                                                 |

## settings

| Scenario                                  | Result | Evidence                                                                                                  |
| ----------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------- |
| Save key / replace / remove / empty key   | pass   | Test (`store.test.ts`) and Run (packaged app: save returns `hasApiKey` and `••••WXYZ`, clear resets it)   |
| Plaintext never on disk                   | pass   | Test: file content never contains the key                                                                 |
| Reading settings / renderer cannot read   | pass   | Test: no response contains the key; Run: key absent from DOM and `localStorage`                           |
| Encryption unavailable                    | pass   | Test: refusal when unavailable or backend is `basic_text`                                                 |
| Default / custom model                    | pass   | Test and Run (`claude-sonnet-4-5` default)                                                                |
| Stub invoked / typed signatures           | pass   | Test: each stub throws "not implemented" and performs no network request                                  |

## Deviations and open items

1. **Real hardware and OS prompts (MANUAL):** hot-plugging a camera, the macOS first-use prompt and denied state, and Windows/Linux blocked states were not exercised. Only Chromium's fake camera was available.
2. **Task 9.3 (AppImage on Linux):** not verifiable on macOS; left unchecked.
3. **Native module hooks:** the task asked for rebuild hooks per runtime. `better-sqlite3` 13 ships N-API prebuilds that load unchanged in Electron and Node, so no rebuild hook is needed; `scripts/ensure-native.mjs` guards against a missing or FTS5-less binary instead. `npmRebuild` is disabled in electron-builder.
4. **`safeStorage` deprecation warning:** Electron 45 logs that the synchronous `safeStorage.encryptString` / `isEncryptionAvailable` are deprecated in favour of the async variants. They work today; moving the `Cipher` interface to async is a follow-up.
5. **CSP in development** allows `'unsafe-inline'` and `ws://localhost:*` (required by the Vite dev server); production uses the strict policy.
6. **Unsigned builds:** `dist:*` produces unsigned artifacts; signing and notarization belong to `packaging-and-signing`. The mac entitlements also include `allow-jit`, `allow-unsigned-executable-memory` and `disable-library-validation`, which Electron and the native SQLite module need under the hardened runtime.
7. **Electron binary:** Electron 45 no longer downloads its binary in a postinstall hook, and `electron-vite` 6 expects it to exist, so `predev`/`prepreview` run `scripts/ensure-electron.mjs`. Verified from a clean `npm ci` that `npm run dev` downloads it and opens the app.
8. **Minimum Node version** is 22.12 (not 20.19): `better-sqlite3` 13 and `electron-vite` 6 require it.
