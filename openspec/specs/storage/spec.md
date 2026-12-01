# storage Specification

## Purpose
Defines how the app persists data locally: the SQLite database, versioned migrations, the initial schema with full-text index, and card images stored as files on disk.
## Requirements
### Requirement: Local database location and ownership
The system SHALL store all inventory data in a single SQLite database file inside the application's per-user data directory, and only the main process SHALL open or query it.

#### Scenario: First launch
- **WHEN** the app starts and no database file exists
- **THEN** the database file is created in the user data directory and the full schema is applied

#### Scenario: Renderer access
- **WHEN** the renderer needs inventory data
- **THEN** it obtains it only through `window.api` calls handled by main

### Requirement: Versioned migrations
The system SHALL apply numbered, append-only migrations in order at startup, record the applied version, apply each migration atomically, and skip migrations already applied.

#### Scenario: Fresh database
- **WHEN** the app starts against an empty database
- **THEN** all migrations run in ascending order and the recorded schema version equals the latest migration number

#### Scenario: Up-to-date database
- **WHEN** the app starts and all migrations are already recorded
- **THEN** no migration is executed and data is unchanged

#### Scenario: Failing migration
- **WHEN** a migration fails midway
- **THEN** its changes are rolled back, the recorded version is unchanged, and the app reports a startup error instead of running on a partial schema

### Requirement: Initial schema
The system SHALL create a `folders` table (`id`, `name`, `place`, `parent_id` nullable, `created_at`) and a `cards` table (`id`, `game`, `name`, `name_en`, `set_name`, `set_code`, `number`, `rarity`, `type`, `lang`, `finish`, `condition`, `qty`, `folder_id`, `position`, `image_path`, `official_image_url`, `external_id`, `price_ref`, `price_currency`, `price_updated_at`, `notes`, `created_at`, `updated_at`).

#### Scenario: Schema present after migration
- **WHEN** the initial migration has been applied
- **THEN** both tables exist with the listed columns

#### Scenario: Enumerated values enforced
- **WHEN** a card is written with a `game` outside `mtg`, `pokemon`, `otro`, a `condition` outside NM/LP/MP/HP/DMG, or a `finish` outside Normal/Foil/Reverse holo/Holo/Otro
- **THEN** the write is rejected

#### Scenario: Referential integrity
- **WHEN** a card references a folder id that does not exist
- **THEN** the write is rejected

### Requirement: Full-text search index
The system SHALL maintain an FTS5 index over searchable card fields that is kept in sync by database triggers on insert, update and delete, and that matches without regard to accents or case and by word prefix.

#### Scenario: Insert is indexed
- **WHEN** a card is inserted
- **THEN** it is immediately findable through the search index

#### Scenario: Update is reindexed
- **WHEN** a card's name is updated
- **THEN** searching for the old name no longer finds it and searching for the new name does

#### Scenario: Delete is removed
- **WHEN** a card is deleted
- **THEN** it no longer appears in search results

### Requirement: Images stored as files
The system SHALL store card images as files under an `images` directory in the user data directory and persist only a relative path in the database. Paths read from the database MUST be resolved inside that directory and rejected if they escape it.

#### Scenario: Save image
- **WHEN** an image is stored for a card
- **THEN** the file is written under `images/`, and `cards.image_path` holds only the relative path

#### Scenario: Path traversal attempt
- **WHEN** an image path such as `../outside.jpg` is requested
- **THEN** the request is rejected and no file outside `images/` is read

#### Scenario: Card deleted
- **WHEN** a card with an image file is deleted
- **THEN** its image file is removed unless another card still references it

### Requirement: Seed data separate from production
The system SHALL provide sample inventory data only through a standalone `seed` script that is not part of the packaged application and MUST NOT run automatically at startup.

#### Scenario: Normal launch
- **WHEN** the packaged app starts
- **THEN** no sample data is inserted

#### Scenario: Seed script
- **WHEN** a developer runs the `seed` script
- **THEN** sample folders and cards covering both games are inserted into the development database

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

### Requirement: Inventory backup excludes local image binaries
The system SHALL NOT copy or embed files from the images directory into CSV or JSON inventory backups. Exported card records MUST omit local image paths so a backup file never points into `userData/images`.

#### Scenario: Image binaries not packaged
- **WHEN** a JSON or CSV backup is written while cards have local image files
- **THEN** no file from the images directory is copied into or embedded in the backup, and card records in the backup have no local image path

#### Scenario: Import without local photos
- **WHEN** a backup is imported
- **THEN** newly created cards have no local image file until the user captures or attaches one later

