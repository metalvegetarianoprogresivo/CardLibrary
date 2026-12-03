# Design

## Context

Native backup import (`backup-import-export`, archived 2026-12-01) already merges/replaces inventory from a
versioned JSON document and deliberately rejected legacy formats until real samples existed. Public Moxfield and
Archidekt collection CSVs are now well-attested (independent importer docs + sample headers). The task name says
**Archidex**; public research found no TCG product by that name with a collection export—only the architecture
app Archidex and the MTG site **Archidekt**.

Constraints unchanged: main-only dialogs/IO, zod at IPC boundaries, no photos/secrets, Spanish UI.

## Goals / Non-Goals

**Goals:**
- Detect Moxfield vs Archidekt CSV from headers and map rows into `CardCreateRequest`.
- Import with existing merge/replace semantics (reuse wipe + `createOrMergeCard`).
- Keep renderer free of filesystem access; dialogs in main.

**Non-Goals:**
- Supporting the architecture Archidex app.
- Pokémon CSV formats, deck-list text, or Moxfield API JSON.
- Perfect printing resolution via live Scryfall (store IDs/codes only; verification stays separate).

## Decisions

### D1. Interpret “Archidex” as Archidekt
**Decision:** Implement Archidekt CSV under change id `legacy-import-archidex-moxfield`. Document the naming
assumption in proposal/design/README. Source id in code: `archidekt` (not `archidex`).

**Alternatives:** Block until a real Archidex TCG sample appears (blocks the paired Moxfield work); invent a
Pokémon schema (unsupported by public docs).

### D2. Auto-detect by CSV headers
**Decision:** One IPC `backup:import-legacy` with `{ mode }`. After the open dialog, parse the header row and
select a detector. Ambiguous or unknown headers → `validation` with a Spanish message; no writes.

Detection cues (aligned with public importer docs):
- **Moxfield:** `Tradelist Count` + `Edition` + `Collector Number` (modern). Fallback: `Count` + `Edition` +
  `Collector Number` without Archidekt-only columns.
- **Archidekt:** `Edition Code` present, typically with `Scryfall ID` and/or `Finish` + `Quantity`.

### D3. Field mapping

Shared defaults: `game = mtg`, `folder_id = null`, `position = null`, `image_path = null`,
`official_image_url = null`, `name_en/rarity/type = null` unless a column exists.

| CardLibrary | Moxfield | Archidekt |
| ----------- | -------- | --------- |
| `name` | Name | Name |
| `qty` | Count (ignore Tradelist Count) | Quantity |
| `set_code` | Edition | Edition Code |
| `set_name` | — | Edition Name |
| `number` | Collector Number | Collector Number |
| `finish` | Foil blank→Normal, `foil`→Foil, `etched`→Otro | Finish Normal/Foil/Etched→Normal/Foil/Otro |
| `condition` | Mint/NM/… → NM/LP/MP/HP/DMG | NM/LP/MP/HP/D → NM/LP/MP/HP/DMG |
| `lang` | Language name or code → short code when known | same |
| `external_id` | — | `scryfall:{Scryfall ID}` when present |
| `price_ref` | Purchase Price (number) | Purchase Price |
| `price_currency` | null (no currency in export) | null |
| `notes` | Tags (+ alter/proxy markers when kept) | Tags |

**Skips:** qty ≤ 0; blank Name; Moxfield `Proxy` true (playtest/proxy copies). Alter may be noted in `notes`
but still imported. Unparseable condition/finish → defaults NM / Normal and continue (do not skip the row).

**Folders:** Neither export carries CardLibrary-style hierarchy. Do not invent binders from Tags. Replace mode
still wipes existing folders/cards first.

### D4. Reuse native merge/replace pipeline
Convert CSV → list of `CardCreateRequest`, then:
- **merge:** `createOrMergeCard` per row; count created/merged/skipped like native import.
- **replace:** same transaction wipe as `importNativeBackup`, then merge body with `foldersCreated = 0`.

No intermediate native JSON document required.

### D5. CSV parsing
Minimal RFC 4180-style parser in main (quoted fields, commas, CRLF). No new dependency unless tests force one.
Strip a leading `sep=,` line if present (Dragon Shield habit; harmless if absent).

### D6. IPC and UI
- Channel `backup:import-legacy`; payload `{ mode: merge|replace }` validated with zod.
- Result extends import summary with `source: 'moxfield' | 'archidekt'`.
- Respaldo: Spanish button “Importar CSV (Moxfield / Archidekt)”; open dialog filtered to `csv`; replace still
  uses the existing confirm dialog.
- Native JSON import path unchanged.

### D7. Testing
Fixtures with real header lines and 1–2 sample rows per source; unit tests for detect/map/skip; service test with
fake dialogs; assert unknown CSV does not write.

## Risks / Trade-offs

- [Archidekt column picker] Users may omit columns → require Name + Quantity (or Count) + enough identity
  (Edition Code / Edition + Collector Number, or Scryfall ID); otherwise skip or reject file if zero usable rows
  after header recognition.
- [Etched finish] Mapped to `Otro` because CardLibrary has no etched enum value.
- [No folders] Tags stay in notes only; users re-organise in Carpetas after import.
- [Name confusion Archidex] README states Archidekt explicitly so support queries are unambiguous.

## Migration Plan

Additive only. Older app builds ignore the new channel. No DB migration.

## Open Questions

None blocking. If a real Archidex TCG export appears later, add a separate detector without renaming this change.
