# Spec Delta

## ADDED Requirements

### Requirement: Carpetas page
The system SHALL provide a Carpetas page that shows the full folder hierarchy and lets the user create, rename, edit place, reparent and delete folders through the existing folder operations, with all labels and messages in Spanish.

#### Scenario: Empty state
- **WHEN** the user opens Carpetas and no folders exist
- **THEN** a Spanish empty-state explains how to create the first root folder

#### Scenario: Create root and child
- **WHEN** the user creates a root folder and then a child under it
- **THEN** both appear in the tree with the child nested under the parent

#### Scenario: Rename and place
- **WHEN** the user renames a folder and edits its place note
- **THEN** the tree shows the new name and place without a page reload

#### Scenario: Reparent without cycle
- **WHEN** the user moves a folder under another allowed parent
- **THEN** the tree updates to the new parent and the change is persisted

#### Scenario: Cycle blocked in UI
- **WHEN** the user tries to move a folder under itself or under one of its descendants
- **THEN** the action is refused with a Spanish error and the hierarchy is unchanged

#### Scenario: Delete empty folder
- **WHEN** the user deletes a folder that has no cards and no subfolders
- **THEN** the folder disappears from the tree

#### Scenario: Delete non-empty blocked
- **WHEN** the user tries to delete a folder that still has cards or subfolders
- **THEN** a Spanish "not empty" error is shown and nothing is deleted

### Requirement: Folder occupancy in Carpetas
The system SHALL show, for each folder on the Carpetas page, how many cards are stored directly in that folder and how many child folders it has, using counts obtained through validated main-process reads (not by guessing from the renderer alone).

#### Scenario: Counts after create
- **WHEN** a folder has two cards and one child folder
- **THEN** Carpetas shows a direct card count of 2 and a child-folder count of 1 for that folder

#### Scenario: Counts after move
- **WHEN** all cards leave a folder and its only child is deleted
- **THEN** Carpetas shows zero cards and zero children for that folder

### Requirement: Folder stats through typed IPC
The system SHALL expose a read of per-folder direct card counts and child-folder counts to the renderer only through a validated, named IPC channel under `window.api.folders`, and MUST NOT change the existing folder create, list, get, update or delete contracts.

#### Scenario: Stats for known folders
- **WHEN** folder stats are requested and folders exist
- **THEN** each returned entry includes the folder id, its direct card count and its child-folder count

#### Scenario: Invalid stats payload
- **WHEN** the folder-stats channel is invoked with a payload that fails schema validation
- **THEN** a validation failure is returned and no data is changed
