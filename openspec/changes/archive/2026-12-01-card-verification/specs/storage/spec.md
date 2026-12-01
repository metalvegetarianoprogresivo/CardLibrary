## ADDED Requirements

### Requirement: Catalog response cache
The system SHALL keep a local cache of catalog responses in the main-process database through a numbered migration, separate from inventory tables, holding for each entry its key, body, kind and fetch time, SHALL delete entries older than 30 days at startup, and SHALL be able to clear it without affecting inventory data. The cache MUST NOT hold API keys, images or user notes.

#### Scenario: Migration applied
- **WHEN** the app starts on a database created before this change
- **THEN** the cache table is created by the next migration and existing cards, folders and images are unchanged

#### Scenario: Stale entries pruned
- **WHEN** the app starts and entries older than 30 days exist
- **THEN** they are deleted and newer entries are kept

#### Scenario: Cache cleared
- **WHEN** the cache is emptied
- **THEN** cards and folders are untouched and the next verification fetches from the network

#### Scenario: Not part of inventory
- **WHEN** inventory data is exported or backed up
- **THEN** the cache is not included
