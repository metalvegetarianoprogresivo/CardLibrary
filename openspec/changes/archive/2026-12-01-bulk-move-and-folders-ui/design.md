# Design

## Context

See `proposal.md` for motivation. Folder CRUD (`src/main/db/folders.ts`), card list/search with `folder_id` + `include_descendants`, and single-card `updateCard` already work. Carpetas is a placeholder; Colección shows folder paths via `buildFolderPaths` but has no filter, selection or edit. Escanear already picks folders with path labels and "Sin carpeta". Security constraints from `openspec/config.yaml` are unchanged: main-only DB, zod at IPC, no secrets in the renderer.

## Goals / Non-Goals

**Goals:**
- Ship Carpetas as a real tree over the existing folder IPC.
- Make Colección the place to filter by folder, assign folder/position, and bulk-move cards.
- Keep writes atomic, validated and merge-aware when a move creates identical cards.

**Non-Goals:**
- Schema migrations, FTS changes, network, backup, or cascading hard-deletes.
- Drag-and-drop across pages; creating folders from the Escanear form.

## Decisions

### D1. Reuse folder IPC; add read-only `folders:stats`
Carpetas calls existing `folders:create|list|get|update|delete`. A new `folders:stats` channel returns `{ id, direct_card_count, child_folder_count }[]` from one SQL pass (group counts on `cards.folder_id` and `folders.parent_id`), so the tree can show occupancy without N+1 list calls and without widening `FolderSchema`.

Alternatives: embed counts on every `folders:list` row (breaks the stable `Folder` shape used by Escanear/Colección); compute counts in the renderer via repeated `cards.list` (slow, races); omit counts (worse delete UX).

### D2. New `cards:bulk-move` instead of N× `cards:update`
Payload: `{ card_ids: number[]` (min 1, max 500, unique after normalize), `folder_id: number | null`, `position?: string | null` }. Semantics (**approved**): `position` omitted or `undefined` means **keep** each card's current position; explicit `null` or empty-after-trim clears position; a non-empty string sets the same position on all. One SQLite transaction: validate destination folder, load each id (fail all on missing), apply folder/position, then for each updated card run the same identical-card merge path used on create (sum `qty`, image/catalog rules). Response: `{ moved: number, merged: number }` plus enough for the UI to refresh.

Alternatives: renderer loop of `cards:update` (partial failure, no atomic merge); a generic `cards:bulk-update` (too broad a write surface).

### D3. Merge-on-move inside the transaction
Moving can make two rows identical under the existing identity key (game, name, set, number, lang, finish, condition, folder, position). After each card's field update, if another row matches, merge into the survivor (prefer the non-moved or lower id consistently — choose: keep the lowest id, delete the other, sum qty) using the same helpers as `createOrMergeCard` where practical. Document the survivor rule in tasks and tests.

Alternatives: refuse moves that would collide (surprising); leave duplicates (breaks the inventory invariant).

### D4. Carpetas UI: expandable tree, dialogs, no DnD in v1
Pure React + CSS Modules. Flat `folders:list` rebuilt into a tree in the renderer (reuse/extend `buildFolderPaths`). Actions: Nueva carpeta (root or under selected), Editar (name + place), Mover (parent picker that excludes self/descendants client-side; server still enforces cycles), Eliminar (confirm). No drag-and-drop in this change — dialogs are enough and easier to test.

Alternatives: full DnD (more a11y and edge cases); a separate "move contents then delete" wizard (deferred; delete stays refuse-if-non-empty).

### D5. Colección: filter + selection mode + dialogs
Folder filter control (path labels + "Todas" + include-descendants checkbox) feeds `cards.list` / `cards.search` with `folder_id` / `include_descendants`. **Approved UX:** on small / narrow viewports, multi-select uses an explicit Spanish **modo selección** toggle — checkboxes and select-all are hidden until the user enters that mode, and leaving the mode clears the selection. On wide layouts, checkboxes may stay visible; the same selection state machine applies. Toolbar "Mover…" opens a dialog (destination + optional shared position) that calls `cards:bulk-move`. Per-row "Ubicación" opens a small dialog for one card via `cards:update`. Shared `FolderPicker` extracted from Escanear's select.

Alternatives: always-visible checkboxes on every viewport (rejected for small screens — clutter); long-press-only selection (less discoverable); sidebar tree always visible (heavier layout change); inline editable cells (harder validation messaging).

### D6. Caps and validation
`card_ids` max **500** per call (**approved**). Zod in main: positive ints, unique after dedupe, folder id null or existing. Spanish `AppError` messages for not_found / invalid_reference / validation. No change to CSP, sandbox, or settings.

### D7. No FTS / storage change
Folder navigation is the filter control. Indexing folder names into FTS stays out of scope (scaffold called this out as a later revisit). No migration.

## Risks / Trade-offs

- [Merge-on-move surprises the user when two near-identical cards collapse] → Confirmation copy mentions that identical cards in the same place will combine quantities; tests cover the merge.
- [500-card cap for a rare bulk tidy] → Approved cap; document that the user can run multiple batches.
- [Tree performance with huge hierarchies] → Unlikely for physical binders; keep expand/collapse; virtualize only if measured pain.
- [Stats briefly stale after moves] → Colección and Carpetas refresh stats/list after successful mutations.

## Migration Plan

- No database migration. Deploy is a normal app update.
- Rollback: revert the change; existing folder/card rows remain valid.
- Seed data already creates sample folders; extend seed only if Carpetas empty-state demos need richer trees (optional task).

## Resolved decisions (Irving, 2026-12-01)

- Bulk move **preserves** existing positions when the optional shared position is left blank (D2).
- Batch cap of **500** cards is OK (D6).
- On small screens use explicit **modo selección**, not always-visible checkboxes (D5).
