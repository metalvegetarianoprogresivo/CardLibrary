# Tasks

## 1. Shared schemas and IPC contract

- [x] 1.1 Add backup request/response zod schemas in `src/shared` (export options, import `mode`, result summary counts, native backup document schema for `format`/`version`/folders/cards) and verify new schema unit tests accept a minimal valid document and reject a bad version, a missing `name` on a card, and a document without the native `format`
- [x] 1.2 Add `backup:*` channel constants, wire them into `REQUEST_SCHEMAS` / `window.api` typing in contract and preload, and verify TypeScript check passes and an invalid `mode` fails schema parse in a unit test without opening a dialog

## 2. Export (CSV and native JSON)

- [x] 2.1 Implement folder-path encoding and the CSV writer in `src/main/services/backup/`, covering quoting of commas/quotes/newlines, and verify CSV unit tests round-trip those cases and omit `image_path` and any settings secrets
- [x] 2.2 Implement native JSON export (`format`, `version: 1`, folders, cards with `image_path` null/omitted) reading only from the DB layer, and verify an export fixture test asserts cache rows and a planted settings ciphertext never appear in the bytes
- [x] 2.3 Wire `backup:export-csv` and `backup:export-json` handlers that call Electron save dialogs from main, write the chosen file, return only the base name plus counts, and verify IPC tests with mocked `dialog.showSaveDialog` cover confirm, cancel, and write failure

## 3. Import (native JSON, merge and replace)

- [x] 3.1 Implement native document parse + folder recreate (file-local id remap, parent-before-child) and card create-or-merge through existing DB helpers, and verify in-memory DB tests: empty import, merge quantity on identical cards, separate row when position differs, missing folder path created
- [x] 3.2 Implement replace mode inside one transaction (confirm already done in UI before IPC), rolling back on insert failure, and verify tests: successful replace empties prior data; forced failure after wipe restores the previous inventory
- [x] 3.3 Wire `backup:import-json` with open dialog, recognition of native `format` only, zod validation before writes, structured summary counts, and verify IPC tests with mocked `dialog.showOpenDialog` for cancel, invalid JSON, unknown non-native JSON, unsupported newer version, and successful merge

## 4. Respaldo UI and docs

- [x] 4.1 Replace the Respaldo placeholder with Spanish export/import controls, merge vs replace (replace behind confirm), cancel and result summaries, calling only `window.api.backup`, and verify the page renders in `npm run dev` and that cancel shows a non-alarming cancelled state
- [x] 4.2 Document Respaldo formats, merge vs replace, and exclusions (keys, cache, local photos; native JSON only — no legacy previous-app import) in the README, and verify the documented suggested file names match what the save dialog proposes

## 5. Integration check

- [x] 5.1 Run `npm test`, `npm run typecheck` and `npm run lint`, and verify all pass with the new backup tests included
