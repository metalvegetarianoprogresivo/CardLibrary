# Verification — bulk-move-and-folders-ui

Automated coverage (Vitest) exercises folder stats, bulk-move (keep/set/clear position, missing ids, merge-on-move), schemas, IPC validation, FolderPicker options / subtree exclusion, and folder tree building. Manual UI walk remaining for Electron window:

| Scenario | Result |
| --- | --- |
| Carpetas empty state → create root + child | Covered by UI code + folder CRUD tests; **manual leftover**: visual tree |
| Rename / place / reparent / cycle refused | Server cycle + not-empty covered by DB tests; **manual leftover**: Spanish notices in UI |
| Delete empty / refuse non-empty | DB + IPC tests |
| Colección folder filter ± descendants + search | `listCards` / search tests |
| Ubicación dialog | `cards:update` tests; **manual leftover**: dialog UX |
| Modo selección on narrow viewport | Implemented (`max-width: 900px`); **manual leftover**: resize check |
| Bulk move keep position / override / cancel | `bulkMoveCards` tests; cancel is UI no-op until confirm |
| `npm run lint` / `typecheck` / `test` / `build` / `openspec validate --strict` | Pass |

Manual leftovers: open `npm run dev`, exercise Carpetas dialogs and Colección selection mode / bulk-move dialog visually once on a desktop session.
