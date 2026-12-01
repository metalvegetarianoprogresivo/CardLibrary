# Tasks

## 1. Shared contract

- [x] 1.1 Add `CardBulkMoveInputSchema` (`card_ids` non-empty unique positive ints capped at 500, `folder_id` null|id, optional `position`) and `CardBulkMoveResultSchema` (`moved`, `merged`); verify schema tests for valid payloads, empty list, over-cap, duplicate normalization and extra-field rejection
- [x] 1.2 Add channel `cards:bulk-move` on the shared contract and typed `window.api.cards.bulkMove`; verify `npm run typecheck` and preload API test lists the new method
- [x] 1.3 Add `FolderStatsEntrySchema` / list result and channel `folders:stats` under `window.api.folders.stats` without changing existing folder schemas; verify typecheck and a schema test for the stats shape

## 2. Main-process data layer

- [x] 2.1 Implement `folderStats(db)` returning per-folder `direct_card_count` and `child_folder_count` (zero for empty); verify in-memory SQLite tests for empty DB, nested folders, cards only in leaves, and after delete
- [x] 2.2 Implement transactional `bulkMoveCards(db, input)` with destination validation, missing-id abort, position keep/set/clear semantics from design D2, `updated_at` refresh, and identical-card merge (lowest id survivor, qty sum, existing image/catalog merge rules); verify table-driven tests for move-to-folder, clear-folder, position override, keep-position, unknown card, missing folder, duplicates in payload, and merge-on-move pairs
- [x] 2.3 Register `folders:stats` and `cards:bulk-move` handlers with zod validation and Spanish `AppError` mapping; verify handler tests for invalid payloads (no side effects), happy path, and atomic failure

## 3. Shared folder UI helpers

- [x] 3.1 Extract a reusable `FolderPicker` (path labels via `buildFolderPaths`, "Sin carpeta", disabled ids for cycle-safe parent picks) used by Escanear, Carpetas and Colección; verify unit tests for label order, exclusion of self/descendants, and empty-folder list
- [x] 3.2 Add a pure `buildFolderTree` helper from the flat folder list; verify tests for roots, nesting, and orphan parent_id resilience

## 4. Carpetas page

- [x] 4.1 Replace the Carpetas placeholder with an expandable tree fed by `folders.list` + `folders.stats`, Spanish empty state, and create root/child dialogs calling `folders.create`; verify manually that creating root and child updates the tree and counts
- [x] 4.2 Add rename/place edit and reparent (parent picker) via `folders.update`, mapping cycle and validation errors to Spanish notices; verify cycle attempt shows an error and leaves the tree unchanged (DB test already covers server guard)
- [x] 4.3 Add delete with confirm for empty folders and a clear Spanish error when not empty; verify deleting empty succeeds and deleting a folder with cards or children is refused with counts still correct
- [x] 4.4 Document Carpetas usage briefly in the README (Spanish UI terms, English prose OK for structure) and verify the documented navigation matches the page

## 5. Colección folder UX and bulk move

- [x] 5.1 Add folder filter control (Todas + paths, include-descendants) wired to `cards.list` / `cards.search`; verify filtering a seeded tree returns only the expected rows with and without descendants, alone and combined with search
- [x] 5.2 Add per-card "Ubicación" dialog to edit `folder_id` and `position` through `cards.update`; verify a card moves in the UI and clearing folder shows "—"
- [x] 5.3 Add multi-select with explicit Spanish "modo selección" on small/narrow viewports (checkboxes and select-all hidden until entered; leaving mode clears selection); wide layouts may show checkboxes always; disable bulk action when none selected; verify selection clears after a successful move, after leaving selection mode, and after filter/search changes
- [x] 5.4 Add bulk-move dialog (destination, optional shared position left blank = preserve each card's position, Spanish confirmation with count, max 500) calling `cards.bulkMove`, then refresh list and show success including merge count when `merged > 0`; verify moving several seeded cards (positions kept), an override path, and a cancel path that writes nothing

## 6. Integration check

- [x] 6.1 Walk Carpetas create/rename/reparent/delete and Colección filter, single edit, bulk move (keep position and override) against seed data; record pass/fail against the delta scenarios
- [x] 6.2 Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `openspec validate bulk-move-and-folders-ui --strict`; verify all pass



## Workflow follow-up

- Position-preserve, 500-card cap, and modo selección decisions were approved by Irving (2026-12-01).
- Apply / implement only when explicitly requested.
- Archive the change after implementation and verification are complete.
