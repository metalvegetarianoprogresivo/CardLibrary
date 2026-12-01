# backup-import-export Specification

## Purpose
Defines backup and restore of the local card inventory: CSV and versioned JSON export, native JSON import, conflict handling, and the Respaldo page — all with main-only file dialogs and IO, without ever including API keys, secure-storage secrets, or local card photo files.
## ADDED Requirements

### Requirement: Respaldo page actions
The system SHALL present the Respaldo page in Spanish with actions to export the inventory as CSV, export the inventory as JSON, and import a native JSON backup, and SHALL show the outcome of each operation (counts created, merged, skipped, and failures) without exposing filesystem paths outside the chosen file name.

#### Scenario: Page is usable
- **WHEN** the user opens Respaldo
- **THEN** the export CSV, export JSON and import JSON actions are available and labelled in Spanish

#### Scenario: Success summary
- **WHEN** an export or import finishes successfully
- **THEN** Respaldo shows a Spanish summary that includes how many folders and cards were written or exported and, for import, how many were merged or skipped

#### Scenario: Cancelled dialog
- **WHEN** the user dismisses the save or open dialog without choosing a file
- **THEN** no file is written or read and Respaldo shows that the operation was cancelled

### Requirement: Main-only file dialogs and IO
The system SHALL open all save and open file dialogs from the main process, SHALL read and write backup files only in the main process, and MUST NOT give the renderer Node filesystem access or absolute paths beyond the selected file's base name for display.

#### Scenario: Export dialog
- **WHEN** the user starts an export
- **THEN** main shows a native save dialog filtered to the chosen format and writes the file only after the user confirms a path

#### Scenario: Import dialog
- **WHEN** the user starts an import
- **THEN** main shows a native open dialog filtered to JSON files and reads the file only after the user confirms a path

#### Scenario: Renderer isolation
- **WHEN** the renderer inspects `window.api`
- **THEN** it can invoke backup export and import helpers but has no generic file-read, file-write or dialog API

### Requirement: CSV export
The system SHALL export every card as a CSV row that includes game, names, set fields, number, rarity, type, language, finish, condition, quantity, folder path (slash-separated from root), position, notes, catalog identifier, official image URL, reference price fields and timestamps needed for a spreadsheet review, SHALL use a header row, and SHALL omit local image file paths and all settings secrets.

#### Scenario: Empty inventory
- **WHEN** the user exports CSV and there are no cards
- **THEN** the file contains only the header row

#### Scenario: Folder path
- **WHEN** a card lives in folder "Página 1" under "Binder Magic"
- **THEN** its CSV row's folder path is `Binder Magic/Página 1`

#### Scenario: No secrets or local images
- **WHEN** a CSV export is written
- **THEN** the file contains neither API keys nor local `image_path` values

### Requirement: Native JSON export
The system SHALL export a versioned JSON document that includes a format identifier, a format version, an export timestamp, the full folder hierarchy (stable ids from the database are allowed inside the document), and every card's inventory fields except local image paths, and MUST NOT include the catalog response cache, `settings.json` contents, or any value obtained from secure storage.

#### Scenario: Round-trip shape
- **WHEN** the inventory has folders and cards and the user exports JSON
- **THEN** the document declares the native format and version and lists those folders and cards

#### Scenario: Secrets excluded
- **WHEN** API keys are configured in Ajustes and the user exports JSON
- **THEN** the file contains no API key material and no encrypted key blobs

#### Scenario: Cache excluded
- **WHEN** the catalog response cache has entries and the user exports JSON
- **THEN** those cache entries are absent from the file

#### Scenario: Local images excluded
- **WHEN** cards have local image files
- **THEN** exported card objects omit local image paths (or set them null) so the file does not reference `userData/images`

### Requirement: Native JSON import
The system SHALL import a native JSON backup after validating it against the shared schema, SHALL recreate missing folders by hierarchy, SHALL create or merge cards according to the conflict mode, and SHALL reject the whole file without writes when the document fails schema or format-version checks. The system MUST NOT accept a previous-app or other non-native export format in this change.

#### Scenario: Valid native backup
- **WHEN** the user imports a valid native JSON backup into an empty inventory
- **THEN** the folders and cards from the file appear in the inventory with the same hierarchy and field values (aside from new database ids and omitted local images)

#### Scenario: Invalid or unknown document
- **WHEN** the user selects a file that is not valid native backup JSON for this app (including an unrecognized previous-app shape)
- **THEN** main returns a validation failure, no folder or card is created, and Respaldo shows a Spanish error

#### Scenario: Unsupported newer version
- **WHEN** the file declares a native format version greater than the app supports
- **THEN** the import is rejected without writes and a Spanish message explains that the file is too new

### Requirement: Conflict mode merge
When importing with merge mode (the default), the system SHALL match folders by slash-separated name path from the root (creating any missing folder), SHALL place imported cards into the matched folders, and SHALL apply the same identical-card rule as card creation (game, name, set, number, language, finish, condition, folder and position) so that matching cards add quantities instead of duplicating rows.

#### Scenario: Identical card merges quantity
- **WHEN** merge import brings a card identical to an existing card that has quantity 2 and the file has quantity 3
- **THEN** no new card row is created and the existing card's quantity becomes 5

#### Scenario: New folder path
- **WHEN** merge import references a folder path that does not exist
- **THEN** the missing folders on that path are created and the card is stored under the leaf folder

#### Scenario: Different position stays separate
- **WHEN** merge import brings a card that matches an existing card except for position
- **THEN** a separate card row is created

### Requirement: Conflict mode replace
The system SHALL offer a replace import mode that, only after an explicit Spanish confirmation naming that existing folders and cards will be deleted, removes all cards and folders and then imports the file into the empty inventory. Canceling the confirmation MUST leave the inventory unchanged.

#### Scenario: Confirmed replace
- **WHEN** the user confirms replace and imports a valid file
- **THEN** previous folders and cards are gone and only the imported inventory remains

#### Scenario: Cancelled replace
- **WHEN** the user declines the replace confirmation
- **THEN** no deletion and no import occur

### Requirement: Shared schema validation at the IPC boundary
The system SHALL expose backup export and import operations to the renderer only through named IPC channels under a `backup` domain on `window.api`, and the main process MUST validate every request payload with shared schemas before opening a dialog or touching the database.

#### Scenario: Invalid import options
- **WHEN** `backup:import` is invoked with a conflict mode outside the allowed values
- **THEN** a validation failure is returned and no dialog is shown

#### Scenario: Typed results
- **WHEN** an import completes
- **THEN** the renderer receives a success result with structured counts (or a failure with a stable error code and Spanish message) and never a thrown exception across IPC

### Requirement: Import is transactional per file for destructive work
The system SHALL apply a replace import inside a single database transaction so that a mid-import failure leaves either the previous inventory or the fully imported one, not a partial wipe. Merge import SHALL not leave half-updated identical cards: each card create-or-merge is atomic, and a failure on one record MUST NOT roll back earlier successful merge records but MUST stop further writes and report progress so far.

#### Scenario: Replace failure rolls back
- **WHEN** replace import deletes the existing inventory and then fails while inserting the file
- **THEN** the database is restored to the inventory that existed before the replace started

#### Scenario: Merge stops on hard failure
- **WHEN** merge import has already created some cards and then hits an unexpected storage error
- **THEN** already-imported records remain, subsequent records are not written, and the summary reports the partial outcome
