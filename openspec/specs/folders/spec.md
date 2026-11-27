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

