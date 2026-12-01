# Spec Delta

## ADDED Requirements

### Requirement: Inventory backup excludes local image binaries
The system SHALL NOT copy or embed files from the images directory into CSV or JSON inventory backups. Exported card records MUST omit local image paths so a backup file never points into `userData/images`.

#### Scenario: Image binaries not packaged
- **WHEN** a JSON or CSV backup is written while cards have local image files
- **THEN** no file from the images directory is copied into or embedded in the backup, and card records in the backup have no local image path

#### Scenario: Import without local photos
- **WHEN** a backup is imported
- **THEN** newly created cards have no local image file until the user captures or attaches one later
