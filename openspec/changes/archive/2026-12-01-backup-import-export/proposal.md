# Proposal

## Why

The Respaldo page is still a placeholder, so there is no way to take a portable copy of the collection or restore it after a wipe. Identification and verification already write durable inventory data; without export and import, that work is locked to one machine and one database file.

## What Changes

- **Respaldo page.** Replace the "próximamente" notice with Spanish actions to export the inventory to CSV or JSON, import a native JSON backup, and show a clear summary of what was written or skipped.
- **Export from main.** CSV and JSON writers run only in the main process. Native file save dialogs are opened from main; the renderer never sees absolute paths outside the chosen file name, never reads or writes the filesystem, and never receives API keys.
- **Import from main.** Native open dialogs and all parsing happen in main. Payloads and file contents are validated with shared zod schemas before any database write. Only the native backup format is accepted.
- **Native JSON backup format.** Versioned document that carries folders (hierarchy) and cards (inventory fields aligned with the existing schema). Catalog response cache, `settings.json`, and anything from `safeStorage` are never included.
- **CSV export.** Flat, spreadsheet-friendly dump of cards with a folder path column for hierarchy; intended for external tools, not as the primary restore format.
- **Conflict / merge behavior.** Import into a non-empty inventory uses the existing identical-card identity (game, name, set, number, language, finish, condition, folder, position) and quantity merge. Folders are matched by hierarchical name path. A separate, confirmed replace mode wipes cards and folders first, then imports.
- **Images (settled).** Local photo files under `userData/images` are intentionally excluded from backup and import. Exported rows omit `image_path`; imported cards start without a local image (catalog URLs may still be present when the format carries them). This is not a blocker for shipping this change.
- **Secrets stay out.** Exports never read encrypted keys or settings secrets; imports never write into `settings.json` or invoke `safeStorage`.

### Out of scope (later changes)

- **Legacy previous-app import.** No sample or schema of a prior-app export exists. Do not ship a guessed adapter in this change; a future change may add it only when a real sample appears.
- Folder-management UI and bulk move of many cards: change `bulk-move-and-folders-ui`.
- Code signing, notarization, auto-update: change `packaging-and-signing`.
- Full archive that copies local card photos (zip / directory sidecar): optional later change `backup-with-images` if round-tripping photos becomes a requirement; not required to complete this change.
- Cloud sync, scheduled backups, differential backups, and sharing collections between users.
- CSV as a restore/import format (export only in this change).
- Importing settings, themes, or API keys from any file.

### Future changes (already proposed, not created)

- `bulk-move-and-folders-ui`, `packaging-and-signing`.
- Optional: legacy-app import (only with a real sample), `backup-with-images` if photos must round-trip.

## Capabilities

### New Capabilities

- `backup-import-export`: export inventory to CSV and versioned JSON; import native JSON only; conflict/merge and replace modes; Respaldo UI; main-only dialogs and IO; zod validation; explicit exclusion of API keys, `safeStorage`, settings secrets, catalog cache and local image binaries.

### Modified Capabilities

- `storage`: clarify that inventory backup/export covers folders and cards only, excludes the catalog response cache, and does not include local image binaries.
- `app-shell`: typed `window.api` gains a `backup` domain group for export/import operations (still no raw `ipcRenderer`).

## Impact

- Code: new main-process backup service (serializers, native import orchestrator, merge/replace); new IPC channels under `backup:*`; shared zod schemas in `src/shared`; preload `window.api.backup`; Respaldo page implementation; Vitest coverage with fixtures (no real dialogs). No legacy adapter.
- Data: no new SQLite migration expected; uses existing `folders` and `cards` tables and the existing create-or-merge path.
- Dependencies: none required beyond the stack already present (`zod`, Electron `dialog`, Node `fs` in main). Prefer no new CSV library unless a tested minimal parser proves insufficient.
- Security: file dialogs and all filesystem access stay in main; CSP and renderer isolation unchanged; secrets never enter backup files.
- Docs: README section for Respaldo (formats, merge vs replace, what is and is not included).
