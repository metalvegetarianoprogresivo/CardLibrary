# Proposal

## Why

There is no application yet. Every later feature (Claude-based identification, verification against card APIs, bulk moves, backup) depends on a shared foundation: a secure Electron shell, a local database with migrations, a typed IPC boundary, and the first working screens. Building that foundation once, with the security model enforced from the first commit, avoids retrofitting it later.

## What Changes

- New Electron + electron-vite + React + TypeScript (strict) project that runs with `npm run dev`; scripts `dev`, `build`, `dist:mac`, `dist:win`, `dist:linux`, `lint`, `test`, plus a separate `seed` script (never part of production builds).
- Source layout: `src/main` (db, ipc, services), `src/preload`, `src/renderer` (pages Colección, Escanear, Carpetas, Respaldo, Ajustes), `src/shared` (types and zod schemas).
- Hardened app shell: `contextIsolation`, `sandbox`, no `nodeIntegration`, strict CSP, navigation lockdown, typed `window.api` via preload, named IPC channels with zod-validated payloads.
- SQLite storage in main with versioned migrations, initial schema (`folders`, `cards`, FTS5 index kept in sync by triggers) and images stored as files under `userData/images`.
- IPC CRUD for folders (hierarchical, cycle-free) and cards (merge into an identical card by summing `qty`), covered by Vitest tests.
- Colección page with FTS5 search (accent-insensitive, prefix) over sample data loaded by the `seed` script.
- Escanear page with live camera preview, camera selector (remembers last choice, reacts to device changes), per-OS permission handling, and a Capturar button that only displays the captured image.
- Settings page storing the Anthropic API key encrypted with `safeStorage`; the key never reaches the renderer.
- Typed stubs in `src/main/services/` (`identify.ts` using `@anthropic-ai/sdk` with a configurable model, `scryfall.ts`, `pokemontcg.ts`) that throw "not implemented".
- Placeholder pages for Carpetas, Respaldo; README covering how to run, package, and where data lives.
- ESLint + Prettier configuration and light/dark theme following the OS.

### Out of scope (later changes)

- Calling Claude, Scryfall or Pokemon TCG API for real; saving a scanned card from the Escanear page.
- Folder management UI and bulk move of cards.
- CSV/JSON export, JSON import, and the legacy-app import format.
- Code signing, notarization and release automation (scaffold only defines `dist:*` scripts).

### Future changes (proposed, not created)

- `card-identification`: send captured images to Claude vision, return JSON, and let the user review/correct before saving.
- `card-verification`: confirm set and number, official image and reference price via Scryfall and Pokemon TCG API.
- `bulk-move-and-folders-ui`: full folder tree management UI and moving many cards at once.
- `backup-import-export`: CSV and JSON export, JSON import, including the legacy-app format.
- `packaging-and-signing`: code signing, macOS notarization, auto-update and release pipeline.

## Capabilities

### New Capabilities

- `app-shell`: windows, Electron security hardening, CSP, preload `window.api`, IPC channel conventions and validation, theme.
- `storage`: SQLite database, versioned migrations, initial schema, FTS index, image files on disk, seed data separation.
- `folders`: hierarchical folders representing physical locations, with a free-text place note and cycle prevention.
- `inventory`: card CRUD, duplicate merge by quantity, and fast accent-insensitive prefix search.
- `camera-capture`: live preview, camera selection and persistence, device change handling, OS permissions, full-resolution capture.
- `settings`: encrypted storage and write-only handling of the Anthropic API key and the configurable model.

### Modified Capabilities

<!-- None: this is the first change; no specs exist yet. -->

## Impact

- Creates the whole code base (no existing code is affected).
- Production dependencies: `electron`, `react`, `react-dom`, `better-sqlite3`, `zod`, `@anthropic-ai/sdk`. Dev tooling: `electron-vite`, `electron-builder`, `typescript`, `vitest`, `eslint`, `prettier`.
- `better-sqlite3` is a native module: the build must rebuild it for Electron's ABI on each target platform.
- No network calls are made by the scaffold; no remote push or release is performed.
