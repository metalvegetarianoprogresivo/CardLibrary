# Proposal

## Why

Folder CRUD and card `folder_id` / `position` already exist in main, but Carpetas is still a "Próximamente" placeholder and Colección cannot filter by folder or move many cards at once. After scan-save and verification, the missing piece is organizing the physical collection: building the binder/box tree and relocating cards when pages or boxes change.

## What Changes

- **Carpetas page.** Replace the placeholder with a hierarchical folder tree UI: create (root or child), rename, edit `place`, reparent (move folder), and delete empty folders, with Spanish copy and the existing cycle / not-empty guards surfaced clearly.
- **Folder inventory UX.** Show each folder's path, place note, and how many cards sit directly in it; empty-state guidance when there are no folders yet.
- **Assign folder and position.** From Colección, edit a single card's folder and free-text position (same picker semantics as Escanear: full path labels, "Sin carpeta").
- **Bulk select and bulk move.** On small screens, Colección uses an explicit Spanish "modo selección" (checkboxes appear only in that mode); move the selection to a target folder (or no folder) in one atomic main-process operation (max 500 cards), with an optional shared position; keep existing positions when that field is left blank (approved).
- **Folder filter in Colección.** Filter the list/search by a chosen folder, with an option to include descendant folders (reusing the existing list/search filters).
- **Typed IPC.** Add a validated `cards:bulk-move` channel (and a small folder-stats read if needed for counts). Reuse existing `folders:*` and `cards:update` channels. No secrets, no network, CSP and sandbox unchanged.
- **MODIFIED** `folders`: add Carpetas UI requirements and folder occupancy / stats for the tree.
- **MODIFIED** `inventory`: extend Colección with folder filter, single-card folder/position edit, multi-select, and bulk move; extend card IPC with bulk move.

### Out of scope (later changes)

- CSV/JSON backup import/export and legacy format: change `backup-import-export`.
- Code signing, notarization, auto-update: change `packaging-and-signing`.
- Bulk price refresh, collection value totals, or catalog network work (verification already shipped).
- Cascading delete that removes cards or subfolders with the folder; drag-and-drop between windows; nested virtualized trees for tens of thousands of folders.
- Indexing folder names into FTS (folder filter covers navigation; name-in-search can wait).
- Changing the Escanear folder picker beyond picking folders created on Carpetas (creating folders from the scan form stays out of that form).

### Future changes (already proposed, not created)

- `backup-import-export`, `packaging-and-signing`.

## Capabilities

### New Capabilities

<!-- None: behavior extends existing folders and inventory capabilities. -->

### Modified Capabilities

- `folders`: Carpetas page for hierarchical create / rename / place / reparent / delete; show occupancy (direct card count and child count) so the user can manage the tree safely.
- `inventory`: Colección gains folder filter (with descendants), selection mode / multi-select, bulk move to folder/position (preserve positions unless overridden; 500-card cap), and single-card folder/position assignment; card IPC gains an atomic bulk-move operation.

## Impact

- Code: `src/renderer/src/pages/Carpetas/*` becomes a real tree UI; `Coleccion.tsx` gains filter, selection and move/edit dialogs; shared components for folder path picker reused with Escanear; `src/shared` gains bulk-move (and optional folder-stats) schemas/channels; `src/main/db/cards.ts` (or adjacent) implements transactional bulk move; preload `window.api.cards.bulkMove` (and maybe `window.api.folders.stats`).
- Data: no migration expected — `folders` and `cards.folder_id` / `position` already match the schema. Bulk move must refresh `updated_at` and respect FK / merge-identity rules (moving can make two cards identical; see design).
- Dependencies: none new.
- Security: all writes stay in main with zod validation; renderer still only uses `window.api`; no API keys or outbound calls.
- Docs: README section for Carpetas and bulk move in Spanish UI terms.
