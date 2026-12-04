# Proposal

## Why

Native JSON backup already restores Card Inventory inventories, but collectors who previously tracked cards in
**Moxfield** or **Archidekt** still have to re-enter everything by hand. Public collection CSV formats for both
platforms are documented by third-party importers and sample headers; shipping adapters removes that migration
blocker without waiting on a private previous-app dump.

## What Changes

- **Legacy CSV import** on Respaldo for Moxfield and Archidekt collection exports (UTF-8 CSV, header-detected).
- **Field mapping** into the existing cards model (`game: mtg`), reusing merge/replace rules from native import
  (`createOrMergeCard`, folder wipe on replace). No photos, no secrets, no catalog cache.
- **Main-only dialogs and IO** for the new import path, with shared zod validation of the IPC payload.
- **Spanish Respaldo UI** action(s) and outcome summary that name the detected source when import succeeds.
- **Docs** that state how to export from each platform and what is skipped (proxies, empty qty, unknown columns).

### Research summary (public sources)

| Platform | Game | Export | Notes |
| -------- | ---- | ------ | ----- |
| **Moxfield** | MTG | Collection → Export CSV | Columns include Count, Tradelist Count, Name, Edition (set code), Condition, Language, Foil, Tags, Collector Number, Alter, Proxy, Purchase Price. No Scryfall ID in the CSV. |
| **Archidekt** | MTG | Collection → Export CSV (column picker) | Typical full export: Quantity, Name, Finish, Condition, Language, Purchase Price, Tags, Edition Name, Edition Code, Scryfall ID, Collector Number, … |
| **Archidex** (Play Store `my.app.archidex`) | *Not TCG* | N/A | Architecture sightseeing / “Pokédex of buildings”. **No public TCG collection export.** This change treats the requested name as **Archidekt** (common misspelling) and documents that assumption. |

### Out of scope

- Pokémon-specific Archidex or any non-CSV Archidex format (none found publicly).
- Moxfield deck text / API JSON collection pages (CSV only).
- Writing native Card Inventory CSV back into Moxfield/Archidekt.
- Importing local photos, API keys, settings, or catalog cache.
- Changing the identical-card merge identity rule.
- Cloud sync or scheduled import.

## Capabilities

### New Capabilities

- None (extends existing backup capability).

### Modified Capabilities

- `backup-import-export`: allow header-detected Moxfield and Archidekt CSV import with the same merge/replace
  semantics as native JSON; keep secrets and local photos out; Respaldo gains a Spanish legacy-CSV action.

## Impact

- Code: CSV parse + source detectors/mappers under `src/main/services/backup/`; new `backup:import-legacy`
  channel; shared zod input; Respaldo UI; Vitest fixtures with sample headers (no real dialogs).
- Data: no SQLite migration; cards land with `game: mtg`, `image_path: null`.
- Docs: README Respaldo section + OpenSpec design assumptions about Archidex vs Archidekt.
