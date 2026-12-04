# Tasks

## 1. Shared contract
- [x] 1.1 Add legacy source enum, `BackupLegacyImportInputSchema`, and extend import result with optional/required `source` for legacy — verified by shared schema unit tests
- [x] 1.2 Add `backup:import-legacy` to channels, `REQUEST_SCHEMAS`, `ApiContract`, and `WindowApi` — verified by preload api surface test

## 2. Main parsers and mappers
- [x] 2.1 Add RFC 4180-style CSV parse helper (quoted fields, CRLF, optional `sep=,`) — verified by unit tests
- [x] 2.2 Implement Moxfield and Archidekt header detection + row → `CardCreateRequest` mapping (skips, finish/condition/lang) — verified by fixture tests
- [x] 2.3 Implement `importLegacyCsv` using existing merge/replace wipe + `createOrMergeCard` — verified by DB tests

## 3. Service, IPC, UI, docs
- [x] 3.1 Wire `importLegacy` on backup service (CSV open dialog) and register IPC handler — verified by service test with fake dialogs
- [x] 3.2 Add Respaldo Spanish action and summary for legacy import (reuse replace confirm) — verified by typecheck
- [x] 3.3 Update README Respaldo section (export steps, Archidex→Archidekt assumption, exclusions) — verified by reading the section
- [x] 3.4 Copy OpenSpec change artifacts to the Project store `docs/card-inventory-openspec/openspec/changes/legacy-import-archidex-moxfield/`

## 4. Verification
- [x] 4.1 Run `npm test` and `npm run typecheck`; fix failures before opening a PR
