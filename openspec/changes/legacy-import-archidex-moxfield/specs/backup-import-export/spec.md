# backup-import-export Specification

## MODIFIED Requirements

### Requirement: Respaldo page actions
The system SHALL present the Respaldo page in Spanish with actions to export the inventory as CSV, export the inventory as JSON, import a native JSON backup, and import a legacy Moxfield or Archidekt collection CSV, and SHALL show the outcome of each operation (counts created, merged, skipped, and failures, plus the detected legacy source when applicable) without exposing filesystem paths outside the chosen file name.

#### Scenario: Page is usable
- **WHEN** the user opens Respaldo
- **THEN** the export CSV, export JSON, import JSON and import legacy CSV actions are available and labelled in Spanish

#### Scenario: Success summary
- **WHEN** an export or import finishes successfully
- **THEN** Respaldo shows a Spanish summary that includes how many folders and cards were written or exported and, for import, how many were merged or skipped

#### Scenario: Legacy success names source
- **WHEN** a legacy CSV import finishes successfully
- **THEN** the summary includes whether the file was treated as Moxfield or Archidekt

#### Scenario: Cancelled dialog
- **WHEN** the user dismisses the save or open dialog without choosing a file
- **THEN** no file is written or read and Respaldo shows that the operation was cancelled

### Requirement: Main-only file dialogs and IO
The system SHALL open all save and open file dialogs from the main process, SHALL read and write backup and legacy-import files only in the main process, and MUST NOT give the renderer Node filesystem access or absolute paths beyond the selected file's base name for display.

#### Scenario: Export dialog
- **WHEN** the user starts an export
- **THEN** main shows a native save dialog filtered to the chosen format and writes the file only after the user confirms a path

#### Scenario: Import dialog
- **WHEN** the user starts a native JSON import
- **THEN** main shows a native open dialog filtered to JSON files and reads the file only after the user confirms a path

#### Scenario: Legacy CSV import dialog
- **WHEN** the user starts a legacy CSV import
- **THEN** main shows a native open dialog filtered to CSV files and reads the file only after the user confirms a path

#### Scenario: Renderer isolation
- **WHEN** the renderer inspects `window.api`
- **THEN** it can invoke backup export and import helpers but has no generic file-read, file-write or dialog API

### Requirement: Native JSON import
The system SHALL import a native JSON backup after validating it against the shared schema, SHALL recreate missing folders by hierarchy, SHALL create or merge cards according to the conflict mode, and SHALL reject the whole file without writes when the document fails schema or format-version checks.

#### Scenario: Valid native backup
- **WHEN** the user imports a valid native JSON backup into an empty inventory
- **THEN** the folders and cards from the file appear in the inventory with the same hierarchy and field values (aside from new database ids and omitted local images)

#### Scenario: Invalid or unknown document
- **WHEN** the user selects a file that is not valid native backup JSON for this app (including an unrecognized previous-app shape) via the native JSON import action
- **THEN** main returns a validation failure, no folder or card is created, and Respaldo shows a Spanish error

#### Scenario: Unsupported newer version
- **WHEN** the file declares a native format version greater than the app supports
- **THEN** the import is rejected without writes and a Spanish message explains that the file is too new

### Requirement: Shared schema validation at the IPC boundary
The system SHALL expose backup export and import operations to the renderer only through named IPC channels under a `backup` domain on `window.api`, and the main process MUST validate every request payload with shared schemas before opening a dialog or touching the database.

#### Scenario: Invalid import options
- **WHEN** `backup:import-json` or `backup:import-legacy` is invoked with a conflict mode outside the allowed values
- **THEN** a validation failure is returned and no dialog is shown

#### Scenario: Typed results
- **WHEN** an import completes
- **THEN** the renderer receives a success result with structured counts (or a failure with a stable error code and Spanish message) and never a thrown exception across IPC

## ADDED Requirements

### Requirement: Legacy Moxfield and Archidekt CSV import
The system SHALL import Moxfield and Archidekt collection CSV exports by detecting the source from the header row, mapping rows into Magic (`mtg`) inventory cards without local images or secrets, applying the same merge or replace conflict mode as native JSON import, and rejecting unrecognized CSV headers without writes. The system SHALL treat the publicly documented Archidekt collection CSV as the implementation for the requested “Archidex” legacy path, because no public TCG Archidex export format was found.

#### Scenario: Moxfield CSV merge
- **WHEN** the user imports a Moxfield collection CSV whose header includes Tradelist Count, Edition and Collector Number, in merge mode
- **THEN** each usable row becomes an `mtg` card with quantity from Count, set code from Edition, number from Collector Number, and finish/condition/language mapped into the inventory enums, and identical existing cards merge quantities

#### Scenario: Archidekt CSV merge
- **WHEN** the user imports an Archidekt collection CSV whose header includes Edition Code (and typically Scryfall ID or Finish), in merge mode
- **THEN** each usable row becomes an `mtg` card with quantity from Quantity, set fields from Edition Code/Name, number from Collector Number, optional `external_id` from Scryfall ID, and finish/condition mapped into the inventory enums

#### Scenario: Unknown CSV rejected
- **WHEN** the user selects a CSV whose headers match neither Moxfield nor Archidekt detection rules
- **THEN** main returns a validation failure, no folder or card is created, and Respaldo shows a Spanish error

#### Scenario: Proxies skipped
- **WHEN** a Moxfield row marks Proxy as true
- **THEN** that row is counted as skipped and no card is created for it

#### Scenario: Replace uses same confirmation path
- **WHEN** the user confirms replace and imports a valid legacy CSV
- **THEN** previous folders and cards are removed inside the same transactional rules as native replace, then the CSV cards are imported

#### Scenario: No secrets or photos
- **WHEN** a legacy CSV is imported
- **THEN** imported cards have no local image paths and the operation never reads or writes settings secrets
