# Design

## Context

See `proposal.md` for motivation. The scaffold already has SQLite folders/cards, create-or-merge identity, encrypted settings via `safeStorage`, typed IPC (`Result`, zod, `domain:action`), and a Respaldo placeholder. Storage specs already require that the catalog cache is not part of inventory export. No backup channels, schemas or file IO helpers exist yet.

Irving confirmed (2026-12-01): there is **no** previous-app export sample, so legacy import is out of scope for this change; local photos stay excluded from backup/import by design and that is not a shipping blocker.

Constraints: Electron main/preload/renderer split, CSP unchanged, renderer has no Node/Electron APIs beyond `window.api`, Node 22, Vitest without real native dialogs.

## Goals / Non-Goals

**Goals:**
- Portable inventory copy (CSV + versioned JSON) and restore (native JSON) with merge or replace.
- Keep secrets and secure storage completely out of backup files.
- Keep all dialogs and filesystem work in main; validate at every trust boundary.
- Ship an implementable change with no blocked legacy work.

**Non-Goals:**
- Legacy previous-app import (deferred until a real sample exists).
- Packaging or restoring local photos in this change (settled exclusion).
- CSV import, cloud sync, scheduled backups.
- Changing the card identity rule or inventing a second merge algorithm.

## Decisions

### D1. Capability and module layout
New capability `backup-import-export` owns Respaldo behavior. Implementation lives under `src/main/services/backup/` (export writers, native import orchestrator) plus shared schemas/channels and a thin IPC registration. Folder and card persistence stay in `src/main/db/*`; backup calls `createFolder` / `createOrMergeCard` (or equivalent existing helpers) instead of duplicating SQL.

Alternatives: put serializers inside `db/` (mixes persistence with file formats); do CSV/JSON in the renderer with a file path from a dialog (violates isolation and CSP intent).

### D2. Native JSON document
Versioned envelope:

```json
{
  "format": "card-inventory-backup",
  "version": 1,
  "exported_at": "ISO-8601",
  "folders": [{ "id", "name", "place", "parent_id", "created_at" }],
  "cards": [{ /* inventory fields, image_path always null/omitted */ }]
}
```

`format` + `version` gate parsing. Ids inside the file are **file-local**: on import, build a map from file folder id → new database id while creating folders in parent-before-child order. Card `folder_id` values are rewritten through that map. Do not attempt to preserve database ids across machines.

Alternatives: SQLite file copy (includes cache, WAL complexity, harder to merge, couples restore to schema version); unversioned array dump (fragile).

### D3. CSV shape
UTF-8 with header row, comma-separated, RFC 4180-style quoting for fields that contain commas or quotes. One row per card. Folder hierarchy is a single `folder_path` column (`Parent/Child`). No folder-only rows (empty folders are JSON-only). Omit `image_path`. Prefer a small hand-rolled or existing minimal writer/parser in main rather than a heavy dependency unless quoting edge cases force one.

Alternatives: TSV (worse Excel defaults on some locales); one CSV per table (harder for spreadsheet users).

### D4. Import accepts native format only
1. Parse JSON.
2. If `format === "card-inventory-backup"`, run native schema for the declared `version`.
3. Otherwise fail with `validation` and a Spanish message (unknown or unsupported document).

Never sniff by file extension alone. Do not add a legacy detector or mapper in this change.

Alternatives considered earlier: provisional legacy adapter — rejected because no sample exists and a guessed map would be wrong and block implementation.

### D5. Local photos excluded (settled)
Exports omit `image_path`; imports create cards without local image files; no zip/sidecar of `userData/images`. Catalog `official_image_url` may still travel in the native JSON when present. A later `backup-with-images` change can add photo round-trip if needed; it is not required to finish or accept this change.

Alternatives: zip with images (extra complexity, licensing/size concerns; deferred); fail import when photos are missing (unnecessary — inventory text is still useful).

### D6. Conflict modes
- **`merge` (default):** resolve folder by path string built from names; create missing folders; `createOrMergeCard` for each card. Catalog merge rules already on identical cards apply unchanged.
- **`replace`:** Spanish confirm in the renderer → main runs `DELETE` cards then folders (or equivalent safe wipe respecting FK order) inside one transaction, then inserts from the draft in the same transaction. On any failure, roll back to the pre-replace snapshot.

Merge partial failure: per-record try/catch around create-or-merge; accumulate skips; abort further records on unexpected `internal` errors after reporting counts. Replace never commits a wiped-but-empty mid-state.

Alternatives: always replace (destructive default); UUID-based sync (ids are not stable across export today).

### D7. IPC surface
Channels (names illustrative, live in `src/shared/channels.ts`):

- `backup:export-csv` — payload `{ }` or `{ suggestedName? }` → dialog + write → `{ fileName, cardCount }`
- `backup:export-json` — same pattern → `{ fileName, folderCount, cardCount }`
- `backup:import-json` — payload `{ mode: "merge" | "replace" }` → dialog + read + import → summary counts

Dialogs are invoked inside the handlers (main owns `BrowserWindow` parent). Return only the base name for UI. Errors use existing `Result` / `AppError` codes (`validation`, `cancelled` if added, or map cancel to a dedicated stable code already used elsewhere — prefer extending `ERROR_CODES` with `cancelled` only if not already overloaded; scan cancel already exists as a domain concept; for dialogs use an explicit `cancelled` failure the UI treats as non-alarming).

### D8. Secrets exclusion
Exporters read only from the DB layer. They must not import the settings store or cipher. A unit test opens a settings file with a fake encrypted key on disk and asserts the export bytes contain neither the plaintext nor the ciphertext blob. Imports never call settings writers.

### D9. Testing strategy
- Pure tests: CSV quoting, native schema accept/reject, folder path encode/decode, merge count math with in-memory DB.
- Import orchestration tests inject a fake `readFile` / skip real dialogs by testing the service functions that accept a buffer/path, with IPC tests mocking `dialog.showSaveDialog` / `showOpenDialog`.
- Assert unknown JSON (missing native `format`) is rejected without writes.

### D10. Respaldo UI
Replace the Notice with three primary actions, a merge/replace control (replace behind confirm), and a results panel. Reuse existing `Notice`, `PageHeader`, and confirm dialog patterns. All copy in Spanish.

## Risks / Trade-offs

- [Replace wipe without restore] → Single transaction; confirmation copy names the destructiveness; consider exporting automatically before replace later (out of scope).
- [Empty folders lost in CSV] → Document that JSON is the restore format; CSV is for spreadsheets.
- [Large inventories block UI] → Work runs in main; show in-progress Spanish state; if needed later, stream or chunk (not in this change unless tests show multi-second stalls on seed-scale data).
- [Pathological CSV injection in spreadsheet apps] → Prefix risky cells if needed; stay with plain UTF-8 CSV for interoperability.
- [Users expecting old-app import] → README and Respaldo copy state that only native backups are supported; legacy waits on a real sample.

## Migration Plan

No SQLite migration. Rolling forward is additive (new IPC + UI). Rolling back the app version leaves backup files valid for re-import when the feature returns; older app builds simply lack the Respaldo actions. Native `version: 1` is the first supported version; future versions must keep a reader for v1.

## Open Questions

None that block this change. Suggested save basenames (e.g. `card-inventory-YYYYMMDD.json` / `.csv`) can be chosen at implementation time; English technical basename is fine if the dialog filters and README explain the formats in Spanish.
