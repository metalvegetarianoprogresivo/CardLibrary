# folders Specification

## Purpose
Defines hierarchical folders that mirror physical storage places (binder and page, box and divider, deck), each with a free-text note on where it physically is.

## Requirements

### Requirement: Create folders
The system SHALL allow creating a folder with a required non-empty name, an optional free-text `place`, and an optional parent folder, and SHALL record its creation time.

#### Scenario: Create root folder
- **WHEN** a folder is created with name "Binder Magic" and place "Estante 2" and no parent
- **THEN** it is stored as a root folder with a generated id and creation time

#### Scenario: Create child folder
- **WHEN** a folder is created with an existing folder as parent
- **THEN** it is stored as a child of that folder

#### Scenario: Empty name
- **WHEN** a folder is created with an empty or whitespace-only name
- **THEN** the request is rejected with a validation error

#### Scenario: Missing parent
- **WHEN** a folder is created with a parent id that does not exist
- **THEN** the request is rejected

### Requirement: List and read folders
The system SHALL return all folders with their parent relationships so that the full hierarchy can be rebuilt, and SHALL return a single folder by id.

#### Scenario: List hierarchy
- **WHEN** folders are listed
- **THEN** each folder includes `id`, `name`, `place`, `parent_id` and `created_at`

#### Scenario: Unknown id
- **WHEN** a folder is requested by an id that does not exist
- **THEN** a not-found failure result is returned

### Requirement: Update and reparent folders
The system SHALL allow changing a folder's name, place and parent, and MUST reject any change that would make a folder its own ancestor.

#### Scenario: Rename and note
- **WHEN** a folder's name and place are updated
- **THEN** the new values are persisted and returned

#### Scenario: Cycle prevention (self)
- **WHEN** a folder is set as its own parent
- **THEN** the update is rejected

#### Scenario: Cycle prevention (descendant)
- **WHEN** a folder is moved under one of its own descendants
- **THEN** the update is rejected and the hierarchy is unchanged

### Requirement: Delete folders safely
The system SHALL refuse to delete a folder that has child folders or cards, and SHALL delete an empty folder.

#### Scenario: Non-empty folder
- **WHEN** deletion is requested for a folder that contains cards or subfolders
- **THEN** the request is rejected with a "not empty" failure and nothing is deleted

#### Scenario: Empty folder
- **WHEN** deletion is requested for a folder with no cards and no subfolders
- **THEN** the folder is removed

### Requirement: Folder access through typed IPC
The system SHALL expose folder create, list, get, update and delete operations to the renderer only through validated, named IPC channels via `window.api.folders`.

#### Scenario: Invalid payload
- **WHEN** `folders:create` is invoked with a payload that fails schema validation
- **THEN** a validation failure is returned and no folder is created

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
